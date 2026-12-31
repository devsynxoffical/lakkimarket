import 'dart:async';
import 'dart:io';

import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'l10n/app_localizations.dart';
import 'screens/splash_screen.dart';
import 'services/api_client.dart';
import 'state/app_state.dart';
import 'theme/app_colors.dart';
import 'theme/app_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setEnabledSystemUIMode(
    SystemUiMode.manual,
    overlays: SystemUiOverlay.values,
  );
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: AppColors.primaryGreen,
      statusBarIconBrightness: Brightness.light,
      statusBarBrightness: Brightness.dark,
      systemNavigationBarColor: AppColors.primaryGreen,
      systemNavigationBarDividerColor: AppColors.primaryGreen,
      systemNavigationBarIconBrightness: Brightness.light,
    ),
  );
  try {
    await Firebase.initializeApp();
  } catch (_) {
    // Allow graceful fallback if Firebase native config is unavailable in tests.
  }
  runApp(const MyApp());
}

class MyApp extends StatefulWidget {
  const MyApp({super.key, this.autoNavigateSplash = true, this.initialState});

  final bool autoNavigateSplash;
  final AppState? initialState;

  @override
  State<MyApp> createState() => _MyAppState();
}

class _MyAppState extends State<MyApp> with WidgetsBindingObserver {
  late final AppState _appState = widget.initialState ?? AppState();
  bool _showNoInternet = false;
  bool _checkingInternet = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    ApiClient.hasNetworkError.addListener(_onNetworkErrorChanged);
    if (widget.initialState == null && !kIsWeb) {
      unawaited(_checkInternet());
    }
  }

  void _onNetworkErrorChanged() {
    if (!mounted) return;
    if (ApiClient.hasNetworkError.value) {
      if (!_showNoInternet) {
        setState(() => _showNoInternet = true);
      }
    } else if (_showNoInternet) {
      setState(() => _showNoInternet = false);
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        widget.initialState == null &&
        !kIsWeb) {
      unawaited(_checkInternet());
    }
  }

  Future<void> _checkInternet() async {
    if (_checkingInternet || kIsWeb) return;
    _checkingInternet = true;
    var online = true;
    try {
      final result = await InternetAddress.lookup('google.com')
          .timeout(const Duration(seconds: 4));
      online = result.isNotEmpty && result.first.rawAddress.isNotEmpty;
    } catch (_) {
      online = false;
    } finally {
      _checkingInternet = false;
    }
    if (!mounted) return;
    ApiClient.hasNetworkError.value = !online;
    if (online && _showNoInternet) {
      setState(() => _showNoInternet = false);
      unawaited(_appState.syncRemoteConfigAndData());
    } else if (!online && !_showNoInternet) {
      setState(() => _showNoInternet = true);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    ApiClient.hasNetworkError.removeListener(_onNetworkErrorChanged);
    if (widget.initialState == null) {
      _appState.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppScope(
      state: _appState,
      child: AnimatedBuilder(
        animation: _appState,
        builder: (context, _) {
          return MaterialApp(
            title: 'Lakki Market',
            debugShowCheckedModeBanner: false,
            theme: AppTheme.lightTheme,
            darkTheme: AppTheme.darkTheme,
            themeMode: _appState.themeMode,
            locale: Locale(_appState.isUrdu ? 'ur' : 'en'),
            supportedLocales: AppLocalizations.supportedLocales,
            localizationsDelegates: const [
              AppLocalizations.delegate,
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            builder: (context, child) {
              return AnnotatedRegion<SystemUiOverlayStyle>(
                value: AppTheme.systemUiOverlayStyleFor(context),
                child: GestureDetector(
                  behavior: HitTestBehavior.translucent,
                  onTap: () => FocusManager.instance.primaryFocus?.unfocus(),
                  child: Directionality(
                    textDirection:
                        _appState.isUrdu ? TextDirection.rtl : TextDirection.ltr,
                    child: Stack(
                      children: [
                        child ?? const SizedBox.shrink(),
                        if (_showNoInternet)
                          _NoInternetPopup(
                            isUrdu: _appState.isUrdu,
                            onRetry: () => unawaited(_checkInternet()),
                            onDismiss: () =>
                                setState(() => _showNoInternet = false),
                          ),
                      ],
                    ),
                  ),
                ),
              );
            },
            home: _appState.maintenanceMode
                ? _MaintenanceLockScreen(
                    message: _appState.maintenanceMessage,
                    onRetry: () => _appState.syncRemoteConfigAndData(),
                  )
                : SplashScreen(autoNavigate: widget.autoNavigateSplash),
          );
        },
      ),
    );
  }
}

class _NoInternetPopup extends StatelessWidget {
  const _NoInternetPopup({
    required this.isUrdu,
    required this.onRetry,
    required this.onDismiss,
  });

  final bool isUrdu;
  final VoidCallback onRetry;
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Positioned.fill(
      child: Material(
        color: Colors.black54,
        child: Center(
          child: Container(
            margin: const EdgeInsets.symmetric(horizontal: 28),
            constraints: const BoxConstraints(maxWidth: 330),
            padding: const EdgeInsets.fromLTRB(20, 22, 20, 16),
            decoration: BoxDecoration(
              color: theme.cardColor,
              borderRadius: BorderRadius.circular(16),
              boxShadow: const [
                BoxShadow(
                  color: Colors.black26,
                  blurRadius: 18,
                  offset: Offset(0, 8),
                ),
              ],
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 54,
                  height: 54,
                  decoration: BoxDecoration(
                    color: AppColors.accentRed.withValues(alpha: 0.12),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.wifi_off_rounded,
                    size: 28,
                    color: AppColors.accentRed,
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  isUrdu
                      ? 'انٹرنیٹ کنکشن دستیاب نہیں'
                      : 'Internet Connection Error',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 16.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  isUrdu
                      ? 'براہ کرم اپنا وائی فائی یا موبائل ڈیٹا چیک کریں اور دوبارہ کوشش کریں۔'
                      : 'Please check your Wi-Fi or mobile data and try again.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 13,
                    color: theme.colorScheme.onSurfaceVariant,
                    height: 1.4,
                  ),
                ),
                const SizedBox(height: 18),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: onDismiss,
                        child: Text(isUrdu ? 'بند کریں' : 'Close'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: onRetry,
                        icon: const Icon(Icons.refresh_rounded, size: 18),
                        label: Text(isUrdu ? 'دوبارہ کوشش' : 'Retry'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _MaintenanceLockScreen extends StatelessWidget {
  const _MaintenanceLockScreen({
    required this.message,
    required this.onRetry,
  });

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.construction_rounded,
                  size: 64,
                  color: Color(0xFF176B45),
                ),
                const SizedBox(height: 16),
                const Text(
                  'Scheduled Maintenance',
                  style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 10),
                Text(
                  message,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 14, color: Colors.black54),
                ),
                const SizedBox(height: 22),
                FilledButton.icon(
                  onPressed: onRetry,
                  icon: const Icon(Icons.refresh_rounded),
                  label: const Text('Check Again'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
