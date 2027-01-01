import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:video_compress/video_compress.dart';

/// Automatic image and video compression before upload with safe fallbacks
/// on unsupported platforms (e.g., unit tests / desktop).
abstract final class MediaCompressionService {
  static Future<String> compressImage(String path) async {
    if (kIsWeb || path.isEmpty || path.startsWith('assets/')) return path;
    try {
      final file = File(path);
      if (!await file.exists()) return path;
      final outPath =
          '${Directory.systemTemp.path}${Platform.pathSeparator}lm_img_${DateTime.now().microsecondsSinceEpoch}.jpg';
      final result = await FlutterImageCompress.compressAndGetFile(
        file.absolute.path,
        outPath,
        quality: 78,
        minWidth: 1280,
        minHeight: 1280,
        keepExif: false,
        autoCorrectionAngle: true,
      );
      if (result != null && await File(result.path).exists()) {
        return result.path;
      }
      return path;
    } catch (_) {
      return path;
    }
  }

  static const int _directLowThresholdBytes = 25 * 1024 * 1024;
  static const int _maxMediumBytes = 30 * 1024 * 1024;

  static Future<String> compressVideo(
    String path, {
    void Function(double progress)? onProgress,
  }) async {
    if (kIsWeb || path.isEmpty || path.startsWith('assets/')) return path;
    dynamic subscription;
    try {
      final file = File(path);
      if (!await file.exists()) return path;
      if (onProgress != null) {
        subscription = VideoCompress.compressProgress$.subscribe((p) {
          onProgress((p / 100.0).clamp(0.0, 1.0));
        });
      }
      final origSize = await file.length();
      if (origSize > _directLowThresholdBytes) {
        final lowInfo = await VideoCompress.compressVideo(
          path,
          quality: VideoQuality.LowQuality,
          deleteOrigin: false,
          includeAudio: true,
        );
        final lowPath = lowInfo?.file?.path;
        if (lowPath != null && await File(lowPath).exists()) {
          return lowPath;
        }
        return path;
      }

      final info = await VideoCompress.compressVideo(
        path,
        quality: VideoQuality.MediumQuality,
        deleteOrigin: false,
        includeAudio: true,
      );
      final compressedPath = info?.file?.path;
      if (compressedPath != null && await File(compressedPath).exists()) {
        final compressedSize = await File(compressedPath).length();
        if (compressedSize <= _maxMediumBytes) {
          return compressedPath;
        }
        final lowInfo = await VideoCompress.compressVideo(
          path,
          quality: VideoQuality.LowQuality,
          deleteOrigin: false,
          includeAudio: true,
        );
        final lowPath = lowInfo?.file?.path;
        if (lowPath != null && await File(lowPath).exists()) {
          return lowPath;
        }
        return compressedPath;
      }
      return path;
    } catch (_) {
      return path;
    } finally {
      try {
        subscription?.unsubscribe();
      } catch (_) {}
    }
  }
}
