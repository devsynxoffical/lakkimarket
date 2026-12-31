import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

import '../config/backend_config.dart';

class ApiResponse {
  const ApiResponse({
    required this.ok,
    required this.statusCode,
    this.data,
    this.message,
  });

  final bool ok;
  final int statusCode;
  final dynamic data;
  final String? message;
}

/// Real REST + multipart HTTP client connecting Flutter to `marketplace-backend`
/// using Firebase ID tokens when [BackendConfig.isApiEnabled] is true.
class ApiClient {
  const ApiClient();

  static final ValueNotifier<bool> hasNetworkError = ValueNotifier<bool>(false);

  Future<String?> _getIdToken() async {
    try {
      if (Firebase.apps.isEmpty) return null;
      return await FirebaseAuth.instance.currentUser?.getIdToken();
    } catch (_) {
      return null;
    }
  }

  Uri _buildUri(String path, [Map<String, String>? query]) {
    final base = BackendConfig.apiBaseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    final normalizedPath = path.startsWith('/') ? path : '/$path';
    final uri = Uri.parse('$base$normalizedPath');
    if (query == null || query.isEmpty) return uri;
    return uri.replace(queryParameters: {...uri.queryParameters, ...query});
  }

  Future<ApiResponse> request(
    String method,
    String path, {
    Map<String, dynamic>? body,
    Map<String, String>? query,
  }) async {
    if (!BackendConfig.isApiEnabled) {
      return const ApiResponse(
        ok: false,
        statusCode: 0,
        message: 'Backend API is not configured.',
      );
    }
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 12);
    try {
      final uri = _buildUri(path, query);
      final req = await client.openUrl(method, uri);
      req.headers.set(HttpHeaders.contentTypeHeader, 'application/json');
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      final token = await _getIdToken();
      if (token != null && token.isNotEmpty) {
        req.headers.set(HttpHeaders.authorizationHeader, 'Bearer $token');
      }
      if (body != null) {
        // `write` fails on Urdu, so send the text as UTF-8 bytes.
        req.add(utf8.encode(jsonEncode(body)));
      }
      final resp = await req.close();
      final raw = await resp.transform(utf8.decoder).join();
      final decoded = raw.isNotEmpty ? jsonDecode(raw) : null;
      final ok = resp.statusCode >= 200 && resp.statusCode < 300;
      hasNetworkError.value = false;
      if (decoded is Map<String, dynamic>) {
        return ApiResponse(
          ok: ok,
          statusCode: resp.statusCode,
          data: decoded['data'] ?? decoded,
          message: decoded['message'] as String?,
        );
      }
      return ApiResponse(ok: ok, statusCode: resp.statusCode, data: decoded);
    } on SocketException catch (e) {
      hasNetworkError.value = true;
      return ApiResponse(ok: false, statusCode: 0, message: e.message);
    } on TimeoutException catch (e) {
      hasNetworkError.value = true;
      return ApiResponse(
        ok: false,
        statusCode: 0,
        message: e.message ?? 'Connection timed out',
      );
    } catch (e) {
      return ApiResponse(ok: false, statusCode: 0, message: e.toString());
    } finally {
      client.close(force: true);
    }
  }

  Future<ApiResponse> get(String path, {Map<String, String>? query}) =>
      request('GET', path, query: query);

  Future<ApiResponse> post(String path, {Map<String, dynamic>? body}) =>
      request('POST', path, body: body);

  Future<ApiResponse> put(String path, {Map<String, dynamic>? body}) =>
      request('PUT', path, body: body);

  Future<ApiResponse> patch(String path, {Map<String, dynamic>? body}) =>
      request('PATCH', path, body: body);

  Future<ApiResponse> delete(String path, {Map<String, dynamic>? body}) =>
      request('DELETE', path, body: body);

  /// The backend validates uploads by MIME type, so label each file correctly.
  static String _contentTypeFor(String filename) {
    return switch (filename.split('.').last.toLowerCase()) {
      'jpg' || 'jpeg' => 'image/jpeg',
      'png' => 'image/png',
      'webp' => 'image/webp',
      'mp4' => 'video/mp4',
      'mov' => 'video/quicktime',
      'webm' => 'video/webm',
      'm4v' => 'video/x-m4v',
      '3gp' => 'video/3gpp',
      _ => 'application/octet-stream',
    };
  }

  /// Uploads a local watermarked image/video or private verification file via
  /// multipart/form-data to the backend upload route.
  Future<ApiResponse> uploadFiles(
    String path, {
    required String fieldName,
    required List<String> filePaths,
    Map<String, String>? fields,
  }) async {
    if (!BackendConfig.isApiEnabled) {
      return const ApiResponse(
        ok: false,
        statusCode: 0,
        message: 'Backend API is not configured.',
      );
    }
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 60);
    try {
      final boundary = '----LakkiMarket${DateTime.now().microsecondsSinceEpoch}';
      final req = await client.postUrl(_buildUri(path));
      req.headers.set(
        HttpHeaders.contentTypeHeader,
        'multipart/form-data; boundary=$boundary',
      );
      final token = await _getIdToken();
      if (token != null && token.isNotEmpty) {
        req.headers.set(HttpHeaders.authorizationHeader, 'Bearer $token');
      }

      // `req.write` fails on Urdu, so send the text as UTF-8 bytes.
      void write(String text) => req.add(utf8.encode(text));

      if (fields != null) {
        for (final entry in fields.entries) {
          write('--$boundary\r\n');
          write(
            'Content-Disposition: form-data; name="${entry.key}"\r\n\r\n${entry.value}\r\n',
          );
        }
      }

      for (final filePath in filePaths) {
        final file = File(filePath);
        if (!await file.exists()) continue;
        final filename = file.uri.pathSegments.last;
        write('--$boundary\r\n');
        write(
          'Content-Disposition: form-data; name="$fieldName"; filename="$filename"\r\n',
        );
        write('Content-Type: ${_contentTypeFor(filename)}\r\n\r\n');
        await req.addStream(file.openRead());
        write('\r\n');
      }
      write('--$boundary--\r\n');

      final resp = await req.close().timeout(const Duration(minutes: 5));
      final raw = await resp.transform(utf8.decoder).join();
      final decoded = raw.isNotEmpty ? jsonDecode(raw) : null;
      final ok = resp.statusCode >= 200 && resp.statusCode < 300;
      hasNetworkError.value = false;
      if (decoded is Map<String, dynamic>) {
        return ApiResponse(
          ok: ok,
          statusCode: resp.statusCode,
          data: decoded['data'] ?? decoded,
          message: decoded['message'] as String?,
        );
      }
      return ApiResponse(ok: ok, statusCode: resp.statusCode, data: decoded);
    } on SocketException catch (e) {
      hasNetworkError.value = true;
      return ApiResponse(ok: false, statusCode: 0, message: e.message);
    } on TimeoutException catch (e) {
      hasNetworkError.value = true;
      return ApiResponse(
        ok: false,
        statusCode: 0,
        message: e.message ?? 'Upload timed out',
      );
    } catch (e) {
      return ApiResponse(ok: false, statusCode: 0, message: e.toString());
    } finally {
      client.close(force: true);
    }
  }
}
