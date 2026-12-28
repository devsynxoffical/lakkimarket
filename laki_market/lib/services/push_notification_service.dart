// The server's Firebase Admin SDK sends to FCM tokens. The replacement for
// these deprecated calls returns installation IDs, which it cannot send to.
// ignore_for_file: deprecated_member_use

import 'dart:io';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

/// A push notification received from the server.
class PushMessage {
  const PushMessage({this.title = '', this.body = '', this.data = const {}});

  final String title;
  final String body;
  final Map<String, dynamic> data;

  /// Set only on chat message notifications.
  String? get conversationId =>
      data['type'] == 'MESSAGE' ? data['conversationId'] as String? : null;
}

/// Firebase Cloud Messaging. Does nothing where Firebase is not set up.
class PushNotificationService {
  bool get _isAvailable =>
      (Platform.isAndroid || Platform.isIOS) && Firebase.apps.isNotEmpty;

  String get platform => Platform.isIOS ? 'ios' : 'android';

  /// Asks for permission when needed and returns this phone's push token.
  Future<String?> requestToken() async {
    if (!_isAvailable) return null;
    try {
      final messaging = FirebaseMessaging.instance;
      final settings = await messaging.requestPermission();
      if (settings.authorizationStatus == AuthorizationStatus.denied) {
        return null;
      }
      return await messaging.getToken();
    } catch (_) {
      return null;
    }
  }

  /// Invalidates this phone's token, so it stops receiving notifications.
  Future<void> deleteToken() async {
    if (!_isAvailable) return;
    try {
      await FirebaseMessaging.instance.deleteToken();
    } catch (_) {}
  }

  Stream<String> get tokenRefreshes => _isAvailable
      ? FirebaseMessaging.instance.onTokenRefresh
      : const Stream.empty();

  /// Notifications that arrive while the app is open.
  Stream<PushMessage> get foregroundMessages => _isAvailable
      ? FirebaseMessaging.onMessage.map(_fromRemote)
      : const Stream.empty();

  /// Notifications tapped while the app was in the background.
  Stream<PushMessage> get openedMessages => _isAvailable
      ? FirebaseMessaging.onMessageOpenedApp.map(_fromRemote)
      : const Stream.empty();

  /// The notification whose tap started the app, returned only once.
  Future<PushMessage?> takeLaunchMessage() async {
    if (!_isAvailable) return null;
    try {
      final message = await FirebaseMessaging.instance.getInitialMessage();
      return message == null ? null : _fromRemote(message);
    } catch (_) {
      return null;
    }
  }

  static PushMessage _fromRemote(RemoteMessage message) => PushMessage(
        title: message.notification?.title ?? '',
        body: message.notification?.body ?? '',
        data: message.data,
      );
}
