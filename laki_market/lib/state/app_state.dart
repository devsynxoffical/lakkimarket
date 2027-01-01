import 'dart:async';
import 'dart:convert';
import 'dart:math' show max;
import 'package:flutter/material.dart';

import '../config/backend_config.dart';
import '../config/owner_config.dart';
import '../data/marketplace_categories.dart';
import '../data/pakistan_locations.dart';
import '../data/promotional_banners_data.dart';
import '../models/banner_models.dart';
import '../models/marketplace_models.dart';
import '../models/shop_models.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../services/backend_service.dart';
import '../services/contact_service.dart';
import '../services/location_service.dart';
import '../services/push_notification_service.dart';
import '../services/share_service.dart';
import '../theme/app_theme.dart';

/// Central persistent state for Lakki Market navigation, auth, listings, location,
/// localization, search, moderation, and settings.
class AppState extends ChangeNotifier {
  AppState({
    BackendService? backendService,
    LocationService? locationService,
    ContactService? contactService,
    ShareService? shareService,
    AuthService? authService,
    PushNotificationService? pushService,
    OwnerConfig? ownerConfig,
  })  : _backend = backendService ?? BackendService(),
        _locationService = locationService ?? LocationService(),
        _contactService = contactService ?? ContactService(),
        _shareService = shareService ?? ShareService(),
        _authService = authService ?? AuthService(),
        push = pushService ?? PushNotificationService(),
        _ownerConfig = ownerConfig ?? OwnerConfig.defaultConfig;

  final BackendService _backend;
  final PushNotificationService push;
  final LocationService _locationService;
  LocationService get locationService => _locationService;
  final ContactService _contactService;
  final ShareService _shareService;
  final AuthService _authService;
  OwnerConfig _ownerConfig;
  final ApiClient _api = const ApiClient();

  // Remote Admin Portal Controls (hydrated via GET /api/v1/settings/public)
  bool _maintenanceMode = false;
  String _maintenanceMessage =
      'Lakki Market is upgrading servers. Please check back shortly.';
  String _minAppVersion = '1.0.0';
  bool _enableGuestBrowsing = true;
  bool _enableGoogleSignIn = true;
  bool _enableVideoUploads = true;
  bool _enableAnnouncements = true;
  bool _enableShopCreation = true;
  bool _enableTranslation = true;
  int _remoteFreeAdsLimit = freeAdsLimit;
  int _remotePaidAdFeePkr = paidAdFeePkr;
  int _remoteShopSubscriptionFeePkr = shopSubscriptionFeePkr;
  int _remoteShopSubscriptionDurationDays = shopSubscriptionDurationDays;
  int _remoteFreeShopProductsLimit = 5;
  int _remoteShopDailyPostLimit = shopDailyPostLimit;
  int _remoteReferralBonusAds = 1;
  bool _remoteReferralEnabled = true;
  bool _remoteRequireShopPaymentOnApply = false;
  int _remoteMaxImagesPerPost = 15;
  int _remoteMaxVideoDurationSeconds = 300;
  bool _remoteWatermarkEnabled = true;
  Map<String, String> _legalContent = const {};
  List<Map<String, dynamic>> _tutorialsContent = const [];

  bool get maintenanceMode => _maintenanceMode;
  String get maintenanceMessage => _maintenanceMessage;
  String get minAppVersion => _minAppVersion;
  bool get enableGuestBrowsing => _enableGuestBrowsing;
  bool get enableGoogleSignIn => _enableGoogleSignIn;
  bool get enableVideoUploads => _enableVideoUploads;
  bool get enableAnnouncements => _enableAnnouncements;
  bool get enableShopCreation => _enableShopCreation;
  bool get enableTranslation => _enableTranslation;
  int get effectiveFreeAdsLimit => _remoteFreeAdsLimit;
  int get effectivePaidAdFeePkr => _remotePaidAdFeePkr;
  int get effectiveShopSubscriptionFeePkr => _remoteShopSubscriptionFeePkr;
  int get effectiveShopSubscriptionDurationDays =>
      _remoteShopSubscriptionDurationDays;
  int get effectiveFreeShopProductsLimit => _remoteFreeShopProductsLimit;
  int get effectiveShopDailyPostLimit => _remoteShopDailyPostLimit;
  int get effectiveReferralBonusAds => _remoteReferralBonusAds;
  bool get effectiveReferralEnabled => _remoteReferralEnabled;
  bool get effectiveRequireShopPaymentOnApply => _remoteRequireShopPaymentOnApply;
  int get effectiveMaxImagesPerPost => _remoteMaxImagesPerPost;
  int get effectiveMaxVideoDurationSeconds => _remoteMaxVideoDurationSeconds;
  bool get effectiveWatermarkEnabled => _remoteWatermarkEnabled;
  Map<String, String> get legalContent => _legalContent;
  List<Map<String, dynamic>> get tutorialsContent => _tutorialsContent;

  bool _initialized = false;
  bool _isLoggedIn = false;
  bool _sessionExpired = false;
  bool _hasSeenOnboarding = false;
  ThemeMode _themeMode = ThemeMode.light;
  bool _isUrdu = false;
  bool _notificationsEnabled = true;
  bool _showCallNumber = true;
  bool _showWhatsappNumber = true;
  bool _showEmail = false;
  bool _showPersonalInfo = true;

  String _userId = 'tariq_mahmood';
  String? _backendUserId;
  String _userName = 'Tariq Mahmood';
  String _userPhone = '';
  String _userEmail = 'tariq.mahmood@gmail.com';
  String? _userPhotoPath;
  SelectedLocation _currentLocation = const SelectedLocation(
    province: 'KPK',
    district: 'Lakki Marwat',
    area: 'Lakki City',
  );
  LocationFetchResult? _lastLocationResult;
  bool _isDetectingLocation = false;

  int _freePostsUsed = 2;
  static const int shopSubscriptionFeePkr = 300;
  static const int shopSubscriptionDurationDays = 30;
  static const int shopDailyPostLimit = 10;

  static const int freeAdsLimit = 5;
  static const int paidAdFeePkr = 50;
  List<PaymentTransactionRecord> _payments = [];
  final Set<String> _savedIds = {'cg125'};
  final List<String> _recentlyViewedIds = ['a54', 'alto'];
  List<String> _searchHistory = [];
  Map<String, String> _blockedUsers = {};
  List<UserReport> _reports = [];
  bool _isSearching = false;
  bool _guestScrollPromptShown = false;
  String? _searchErrorKey;
  ShopVerificationStatus _userVerificationStatus =
      ShopVerificationStatus.notSubmitted;
  String? _userVerificationRejectionReason;
  String? _verificationLoadedFor;

  late List<ListingItem> _listings = _initialListings();
  late List<ChatThread> _chats = _initialChats();
  late List<AppNotification> _notifications = _initialNotifications();
  late List<ShopModel> _shops = _initialShops();
  late List<ShopReview> _shopReviews = _initialShopReviews();
  final Map<String, ({double average, int count})> _shopRatings = {};
  List<PromotionalBanner> _banners = List<PromotionalBanner>.from(
    PromotionalBannersData.defaultBanners,
  );

  bool get isInitialized => _initialized;
  bool get isLoggedIn => _isLoggedIn;
  bool get sessionExpired => _sessionExpired;
  bool get hasSeenOnboarding => _hasSeenOnboarding;
  ThemeMode get themeMode => _themeMode;
  bool get isUrdu => _isUrdu;

  String get userId => _userId;
  String get numericUserId => numericUserIdFor(_userId);

  /// Deterministic 7-digit numeric User ID (1000000–9999999) for display.
  static String numericUserIdFor(String rawId) {
    final trimmed = rawId.trim();
    if (RegExp(r'^\d{7}$').hasMatch(trimmed)) return trimmed;
    var hash = 2166136261;
    for (final unit in trimmed.codeUnits) {
      hash ^= unit;
      hash = (hash * 16777619) & 0x7fffffff;
    }
    final sevenDigit = 1000000 + (hash % 9000000);
    return sevenDigit.toString();
  }
  String get userName => _userName;
  String get userPhone => _userPhone;
  String get userEmail => _userEmail;
  String? get userPhotoPath => _userPhotoPath;
  SelectedLocation get currentLocation => _currentLocation;
  String get selectedDistrict =>
      _currentLocation.isAllPakistan ? 'All' : _currentLocation.district;
  String get userArea =>
      _currentLocation.isAllPakistan ? 'All' : _currentLocation.area;
  LocationFetchResult? get lastLocationResult => _lastLocationResult;
  bool get isDetectingLocation => _isDetectingLocation;

  ContactService get contactService => _contactService;
  ShareService get shareService => _shareService;
  OwnerConfig get ownerConfig => _ownerConfig;
  bool get notificationsEnabled => _notificationsEnabled;
  bool get showCallNumber => _showCallNumber;
  bool get showWhatsappNumber => _showWhatsappNumber;
  bool get showEmail => _showEmail;
  bool get showPersonalInfo => _showPersonalInfo;

  int get freePostsRemaining => hasActiveShopSubscription
      ? freeAdsLimit
      : (freeAdsLimit - _freePostsUsed).clamp(0, freeAdsLimit);
  int get freePostsUsed => _freePostsUsed;
  bool get hasActiveShopSubscription => myShop?.hasPaidSubscription ?? false;
  bool get hasUnlimitedAds => hasActiveShopSubscription;
  int _freeAdsBonus = 0;
  int get freeAdsBonus => _freeAdsBonus;
  bool get requiresPaymentForNextAd =>
      !hasActiveShopSubscription &&
      _freePostsUsed >= (freeAdsLimit + _freeAdsBonus);
  List<PaymentTransactionRecord> get myPaymentHistory => List.unmodifiable(
        _payments
            .where((p) => p.userId == _userId)
            .toList()
          ..sort((a, b) => b.createdAtMs.compareTo(a.createdAtMs)),
      );

  List<String> get searchHistory => List.unmodifiable(_searchHistory);
  Map<String, String> get blockedUsers => Map.unmodifiable(_blockedUsers);
  List<UserReport> get reports => List.unmodifiable(_reports);
  bool get isSearching => _isSearching;
  bool get guestScrollPromptShown => _guestScrollPromptShown;
  ShopVerificationStatus get userVerificationStatus => _userVerificationStatus;
  String? get userVerificationRejectionReason =>
      _userVerificationRejectionReason;
  bool get isUserIdentityVerified =>
      _userVerificationStatus == ShopVerificationStatus.verified;
  void markGuestScrollPromptShown() => _guestScrollPromptShown = true;
  String? get searchErrorKey => _searchErrorKey;

  bool isUserBlocked(String userId) => _blockedUsers.containsKey(userId);

  static List<ListingItem> _featuredFirst(Iterable<ListingItem> items) => [
        ...items.where((e) => e.isPromoted),
        ...items.where((e) => !e.isPromoted),
      ];

  List<ListingItem> get activeListings {
    final visible = _listings
        .where(
          (e) =>
              e.status == PostStatus.active &&
              e.visibility == ListingVisibility.marketplace &&
              !_blockedUsers.containsKey(e.effectiveOwnerId),
        )
        .toList();
    visible.sort((a, b) {
      if (a.isPromoted != b.isPromoted) return a.isPromoted ? -1 : 1;
      final rankA = PakistanLocations.priorityRank(
        userLocation: _currentLocation,
        itemProvince: a.province,
        itemDistrict: a.district,
        itemArea: a.area,
      );
      final rankB = PakistanLocations.priorityRank(
        userLocation: _currentLocation,
        itemProvince: b.province,
        itemDistrict: b.district,
        itemArea: b.area,
      );
      if (rankA != rankB) return rankA.compareTo(rankB);
      return b.createdAtMs.compareTo(a.createdAtMs);
    });
    return visible;
  }

  List<ListingItem> get mySoldListings =>
      myPosts.where((e) => e.status == PostStatus.sold).toList();

  ListingItem? listingById(String id) =>
      _listings.where((e) => e.id == id).firstOrNull;

  List<ListingItem> get myPosts => _listings
      .where(
        (e) =>
            e.effectiveOwnerId == _userId &&
            e.visibility == ListingVisibility.marketplace,
      )
      .toList();

  List<ListingItem> get savedListings => _listings
      .where(
        (e) =>
            _savedIds.contains(e.id) &&
            !_blockedUsers.containsKey(e.effectiveOwnerId),
      )
      .toList();

  List<ListingItem> get recentlyViewedListings => _recentlyViewedIds
      .map((id) => _listings.where((e) => e.id == id).firstOrNull)
      .whereType<ListingItem>()
      .where(
        (e) =>
            e.status == PostStatus.active &&
            !_blockedUsers.containsKey(e.effectiveOwnerId),
      )
      .toList();

  void clearRecentlyViewed() {
    _recentlyViewedIds.clear();
    notifyListeners();
  }

  List<ChatThread> get chats => List.unmodifiable(
        _chats.where((c) => !_blockedUsers.containsKey(c.effectivePeerId)),
      );
  List<AppNotification> get notifications => List.unmodifiable(_notifications);

  List<ShopModel> get publicShops => List.unmodifiable(
        _shops.where(
          (s) =>
              s.isSubscriptionActive &&
              !_blockedUsers.containsKey(s.ownerId),
        ),
      );

  ShopModel? get myShop {
    if (!_isLoggedIn) return null;
    return _shops.where((s) => s.ownerId == _userId).firstOrNull;
  }

  int get unreadNotificationCount =>
      _notifications.where((n) => n.isUnread).length;

  bool isSaved(String id) => _savedIds.contains(id);

  /// Loads persisted configuration, session, language, theme, location,
  /// search history, blocked users, and reports on startup.
  Future<void> initialize() async {
    if (_initialized) return;
    _isUrdu = await _backend.loadIsUrdu();
    _themeMode = await _backend.loadThemeMode();
    _hasSeenOnboarding = await _backend.loadHasSeenOnboarding();

    final savedLoc = await _backend.loadSelectedLocation();
    if (savedLoc != null) {
      _currentLocation = savedLoc;
    }

    _searchHistory = await _backend.loadSearchHistory();
    _blockedUsers = await _backend.loadBlockedUsers();
    _reports = await _backend.loadReports();
    _notificationsEnabled = await _backend.loadNotificationsEnabled();
    final privacy = await _backend.loadPrivacySettings();
    _showCallNumber = privacy['showCallNumber'] ?? true;
    _showWhatsappNumber = privacy['showWhatsappNumber'] ?? true;
    _showEmail = privacy['showEmail'] ?? false;
    _showPersonalInfo = privacy['showPersonalInfo'] ?? true;
    _userPhotoPath = await _backend.loadUserPhotoPath();

    final customListings = (await _backend.loadCustomListings())
        .where((c) => !c.id.startsWith('shop_demo_'))
        .toList();
    if (customListings.isNotEmpty) {
      final customIds = customListings.map((c) => c.id).toSet();
      final merged = [
        ...customListings,
        ..._listings.where((e) => !customIds.contains(e.id)),
      ];
      _listings = merged;
    }

    final savedShops = (await _backend.loadShops())
        .where((s) => !s.id.startsWith('shop_demo_'))
        .toList();
    if (savedShops.isNotEmpty) {
      final existingShopIds = savedShops.map((s) => s.id).toSet();
      _shops = [
        ...savedShops,
        ..._shops.where((s) => !existingShopIds.contains(s.id)),
      ];
    }

    final loadedBanners = await _backend.loadBanners();
    if (loadedBanners.isNotEmpty) {
      _banners = loadedBanners;
    }

    _payments = await _backend.loadPayments();
    // With a server, reviews are loaded when a shop is opened.
    final savedReviews = BackendConfig.isApiEnabled
        ? const <ShopReview>[]
        : (await _backend.loadShopReviews())
            .where((r) => !r.id.startsWith('rev_demo_'))
            .toList();
    if (savedReviews.isNotEmpty) {
      final existingRevIds = savedReviews.map((r) => r.id).toSet();
      _shopReviews = [
        ...savedReviews,
        ..._shopReviews.where((r) => !existingRevIds.contains(r.id)),
      ];
    }
    _checkShopSubscriptionExpiryInternal();

    final fbUser = _authService.currentUser;
    if (fbUser != null) {
      final refusal = await _applyAuthenticatedUser(fbUser);
      if (refusal != null) {
        _alerts.add((title: 'You are signed out', body: refusal));
      }
    } else {
      final session = await _backend.loadSession();
      if (session != null) {
        if (session.isValid) {
          _isLoggedIn = true;
          _sessionExpired = false;
          _userId = session.userId;
          _userName = session.userName;
          _userPhone = _realPhone(session.userPhone);
          _userEmail = session.userEmail;
          final savedQuota = await _backend.loadUserFreeAdsUsed(_userId);
          if (savedQuota != null) {
            _freePostsUsed = savedQuota;
          }
          final savedFavs = await _backend.loadUserSavedIds(_userId);
          if (savedFavs != null) {
            _savedIds
              ..clear()
              ..addAll(savedFavs);
          }
        } else {
          _isLoggedIn = false;
          _sessionExpired = true;
          await _backend.clearSession();
        }
      }
    }

    _initialized = true;
    notifyListeners();
    if (BackendConfig.isApiEnabled) {
      unawaited(syncRemoteConfigAndData());
    }
  }

  /// Fetches live Admin Portal settings, banners, and locations from
  /// `marketplace-backend` so every Admin Panel change takes effect immediately.
  Future<void> syncRemoteConfigAndData() async {
    if (!BackendConfig.isApiEnabled) return;
    try {
      _lastConfigLoad = DateTime.now();
      await Future.wait([
        _loadConfig(),
        _loadLocations(),
        _loadBackendUserId(),
        refreshListings(),
      ]);
      unawaited(_loadPromotionPackages());
      unawaited(loadReferrals());
      notifyListeners();
    } catch (_) {
      // Keep local fallback seamlessly if offline.
    }
  }

  static const Duration _configInterval = Duration(minutes: 1);
  DateTime _lastConfigLoad = DateTime.fromMillisecondsSinceEpoch(0);
  String _configSignature = '';

  String _bannersSignature = '';

  /// The Home slides, shown as soon as they arrive so that nothing else in a
  /// refresh can hold them back.
  Future<void> _loadBanners() async {
    final res = await _api.get('/api/v1/banners');
    final data = res.data;
    if (!res.ok || data is! Map<String, dynamic>) return;
    final signature = jsonEncode(data);
    if (signature == _bannersSignature) return;
    // The admin panel holds the built-in slides too, so an empty list means
    // that the admin wants none.
    _banners = (data['banners'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(PromotionalBanner.fromJson)
        .toList();
    _bannersSignature = signature;
    notifyListeners();
  }

  /// Settings and categories from the admin panel. Returns whether anything
  /// changed.
  Future<bool> _loadConfig() async {
    final results = await Future.wait([
      _api.get('/api/v1/settings/public'),
      _api.get('/api/v1/categories'),
    ]);
    if (results.any((r) => !r.ok)) {
      // Try again with the next refresh.
      _lastConfigLoad = DateTime.fromMillisecondsSinceEpoch(0);
    }
    final [settings, categories] = [for (final r in results) r.data];
    final signature = jsonEncode(settings);
    var changed = signature != _configSignature;
    _configSignature = signature;
    if (results[0].ok && settings is Map<String, dynamic>) {
      _applyRemoteSettings(settings);
    }
    if (results[1].ok && categories is List<dynamic>) {
      changed =
          MarketplaceCategories.applyServerCategories(categories) || changed;
    }
    return changed;
  }

  Future<void> _loadLocations() async {
    final res = await _api.get('/api/v1/locations/provinces');
    if (res.ok && res.data is List<dynamic>) {
      PakistanLocations.mergeRemoteLocations(res.data as List<dynamic>);
    }
  }

  Future<void> _loadBackendUserId() async {
    if (!_isLoggedIn || _backendUserId != null) return;
    final userId = _userId;
    final res = await _api.get('/api/v1/users/me');
    if (!_isLoggedIn || _userId != userId) return;
    if (!res.ok || res.data is! Map<String, dynamic>) return;
    final me = res.data as Map<String, dynamic>;
    _setBackendUserId(
      (me['id'] as String?) ??
          ((me['user'] as Map<String, dynamic>?)?['id'] as String?) ??
          '',
    );
  }

  Future<void>? _listingsRefresh;
  bool _refreshAgain = false;

  /// Counts changes made on this phone. What was requested before such a
  /// change is out of date, so it must not undo the change.
  int _localChanges = 0;

  /// Brings ads, shops, notifications and admin settings up to date without
  /// restarting the app. The screens only rebuild when something changed.
  /// Settings and categories follow once a minute, or at once with [all].
  Future<void> refreshListings({bool all = false}) {
    if (!BackendConfig.isApiEnabled) return Future.value();
    if (all) _lastConfigLoad = DateTime.fromMillisecondsSinceEpoch(0);
    final running = _listingsRefresh;
    if (running != null) {
      _refreshAgain = true;
      return running;
    }
    return _listingsRefresh = _refreshUntilCurrent().whenComplete(
      () => _listingsRefresh = null,
    );
  }

  Future<void> _refreshUntilCurrent() async {
    // Once more at most: the next regular refresh follows soon anyway.
    for (var round = 0; round < 2; round++) {
      _refreshAgain = false;
      try {
        await _refreshOnce();
      } catch (_) {
        // Keep the current feed if offline.
        return;
      }
      if (!_refreshAgain) return;
    }
  }

  /// Everything a refresh can change, to see whether it did.
  String _feedSignature() => jsonEncode([
        for (final e in _listings) e.toJson(),
        for (final s in _shops) s.toJson(),
        _shopRatings.toString(),
        _savedIds.toList(),
        _userVerificationStatus.name,
        _userVerificationRejectionReason,
        for (final n in _notifications) [n.id, n.isUnread],
      ]);

  Future<void> _refreshOnce() async {
    final before = _feedSignature();
    final changesAtStart = _localChanges;
    final userId = _isLoggedIn ? _userId : null;
    final loadConfig =
        DateTime.now().difference(_lastConfigLoad) >= _configInterval;
    if (loadConfig) _lastConfigLoad = DateTime.now();
    final config = loadConfig ? _loadConfig() : Future.value(false);
    unawaited(_loadBanners());
    final results = await Future.wait([
      // Featured ads are always in the feed, however old they are.
      _api.get('/api/v1/listings?sort=featured&limit=50'),
      _api.get('/api/v1/listings?showSold=true&limit=50'),
      _api.get('/api/v1/shops'),
      if (userId != null) ...[
        _api.get('/api/v1/listings/my?limit=50'),
        _api.get('/api/v1/favorites'),
        _api.get('/api/v1/notifications'),
      ],
    ]);
    final configChanged = await config;
    if ((_isLoggedIn ? _userId : null) != userId) {
      _refreshAgain = true;
      return;
    }
    if (userId != null && await _leaveIfAccountRestricted(results[3])) return;
    if (_localChanges == changesAtStart) {
      _mergeRemoteListings(results[0]);
      _mergeSoldListings(results[1]);
      _mergePublicShops(results[2]);
      if (userId != null) {
        _mergeMyListings(results[3]);
        _mergeFavoriteListings(
          results[4],
          liveIds: {..._idsIn(results[0]), ..._idsIn(results[2])},
        );
      }
    } else {
      _refreshAgain = true;
    }
    if (userId != null) {
      _mergeNotifications(results[5]);
      await _loadMyShop();
      await _loadUserVerification();
    }
    if (configChanged || _feedSignature() != before) notifyListeners();
  }

  /// The admin suspended, blocked or deleted this account.
  static bool _isAccountRestricted(ApiResponse res) =>
      res.statusCode == 403 &&
      (res.message ?? '').startsWith('This account ');

  Future<bool> _leaveIfAccountRestricted(ApiResponse res) async {
    if (!_isLoggedIn || !_isAccountRestricted(res)) return false;
    await logout();
    _alerts.add((title: 'You are signed out', body: res.message!));
    notifyListeners();
    return true;
  }

  final List<({String title, String body})> _alerts = [];
  String? _notificationsLoadedFor;

  /// What arrived since the last call and should pop up in the open app.
  List<({String title, String body})> takeAlerts() {
    final alerts = List.of(_alerts);
    _alerts.clear();
    return alerts;
  }

  void _mergeNotifications(ApiResponse res) {
    if (!res.ok || res.data is! Map<String, dynamic>) return;
    final items = ((res.data as Map<String, dynamic>)['items']
                as List<dynamic>? ??
            const [])
        .whereType<Map<String, dynamic>>();
    final known = {for (final n in _notifications) n.id: n};
    final remote = [
      for (final n in items)
        if (n['id'] is String) _notificationFromBackendJson(n, known[n['id']]),
    ];
    // The ones from before the app was opened are only listed.
    if (_notificationsLoadedFor == _userId) {
      for (final n in remote.reversed) {
        // New messages have their own popup.
        if (n.isUnread &&
            !known.containsKey(n.id) &&
            n.kind != NotificationKind.message) {
          _alerts.add((title: n.title, body: n.body));
        }
      }
    }
    _notificationsLoadedFor = _userId;
    final remoteIds = remote.map((e) => e.id).toSet();
    _notifications = [
      ...remote,
      ..._notifications.where((e) => !remoteIds.contains(e.id)),
    ];
  }

  static AppNotification _notificationFromBackendJson(
    Map<String, dynamic> n,
    AppNotification? known,
  ) {
    final type = ((n['type'] as String?) ?? '').toUpperCase();
    final createdAt = (n['createdAt'] as String?) ?? '';
    return AppNotification(
      id: n['id'] as String,
      title: (n['title'] as String?) ?? 'Notification',
      body: (n['body'] as String?) ?? '',
      time: createdAt.length >= 10 ? createdAt.substring(0, 10) : 'Recent',
      kind: type.contains('PAYMENT')
          ? NotificationKind.payment
          : type.contains('APPROVED')
              ? NotificationKind.approved
              : type.contains('REJECTED')
                  ? NotificationKind.rejected
                  : type.contains('MESSAGE')
                      ? NotificationKind.message
                      : NotificationKind.account,
      isUnread: n['isRead'] != true && (known?.isUnread ?? true),
    );
  }

  /// The feed holds only the newest ads, so a category loads its own.
  Future<void> loadCategoryListings(String category) async {
    if (!BackendConfig.isApiEnabled) return;
    final before = _feedSignature();
    final changesAtStart = _localChanges;
    final results = await Future.wait([
      for (final slug in MarketplaceCategories.serverSlugsFor(category))
        _api.get('/api/v1/listings', query: {
          'categorySlug': slug,
          'limit': '50',
          'sort': 'featured',
        }),
    ]);
    if (_localChanges != changesAtStart) return;
    for (final res in results) {
      _mergeListingItems(res);
    }
    if (_feedSignature() != before) notifyListeners();
  }

  /// Updates the ads in [res] and adds the ones this phone did not have.
  void _mergeListingItems(ApiResponse res) {
    if (!res.ok || res.data is! Map<String, dynamic>) return;
    final items = ((res.data as Map<String, dynamic>)['items']
                as List<dynamic>? ??
            const [])
        .whereType<Map<String, dynamic>>()
        .map(_listingFromBackendJson)
        .where((e) => e.id.isNotEmpty);
    final byId = {for (final item in items) item.id: item};
    final existingIds = _listings.map((e) => e.id).toSet();
    _listings = [
      for (final existing in _listings) byId[existing.id] ?? existing,
      ...byId.values.where((e) => !existingIds.contains(e.id)),
    ];
  }

  bool _mergeRemoteListings(ApiResponse res) {
    if (!res.ok || res.data is! Map<String, dynamic>) return false;
    final data = res.data as Map<String, dynamic>;
    final remoteListings = (data['items'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(_listingFromBackendJson)
        .toList();
    final total =
        ((data['pagination'] as Map<String, dynamic>?)?['total'] as num?)
            ?.toInt();
    // When the response holds the whole feed, server ads missing from it were
    // sold, removed, or unapproved, so drop them here too — except the user's
    // own non-active listings (pending/paused/sold/rejected) which live in My Ads.
    final isWholeFeed = total != null && total <= remoteListings.length;
    final remoteIds = remoteListings.map((e) => e.id).toSet();
    // Otherwise it holds the featured ads and then the newest ones, so newer
    // ads missing from it are not live anymore either.
    final oldestPlainMs = remoteListings
        .where((e) => !e.isFeatured)
        .fold<int?>(
          null,
          (oldest, e) =>
              oldest == null || e.createdAtMs < oldest ? e.createdAtMs : oldest,
        );
    bool mayBeLive(ListingItem e) =>
        !isWholeFeed &&
        (e.status != PostStatus.active ||
            oldestPlainMs == null ||
            (!e.isFeatured && e.createdAtMs <= oldestPlainMs));
    _listings = [
      ...remoteListings,
      ..._listings.where(
        (e) =>
            !remoteIds.contains(e.id) &&
            (mayBeLive(e) ||
                e.isShopOnly ||
                e.id.startsWith('post_') ||
                e.status == PostStatus.sold ||
                // Checked with the saved ads.
                (_isLoggedIn && _savedIds.contains(e.id)) ||
                (_isLoggedIn &&
                    e.effectiveOwnerId == _userId &&
                    e.status != PostStatus.active)),
      ),
    ];
    return true;
  }

  void _setBackendUserId(String id) {
    if (id.isEmpty) return;
    _backendUserId = id;
    if (_userId.isEmpty || id == _userId) return;
    _listings = [
      for (final e in _listings)
        e.ownerId == id ? e.copyWith(ownerId: _userId) : e,
    ];
    _shops = [
      for (final s in _shops)
        s.ownerId == id ? s.copyWith(ownerId: _userId) : s,
    ];
  }

  // ---------------------------------------------------------------------------
  // Shops on the server
  // ---------------------------------------------------------------------------

  /// The server sends at most this many shop products with the shop list.
  static const int _maxListedShopProducts = 100;

  /// Shops and products saved only on this phone that the server refused.
  /// They are not sent again until the seller changes them or restarts.
  final Set<String> _refusedUnsentIds = <String>{};
  final Set<String> _sendingProductIds = <String>{};
  bool _isSendingShop = false;

  static bool _isOnServer(String id) => _serverIdPattern.hasMatch(id);

  bool _mergePublicShops(ApiResponse res) {
    if (!res.ok || res.data is! Map<String, dynamic>) return false;
    final data = res.data as Map<String, dynamic>;
    final shops = (data['shops'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(_shopFromBackendJson)
        .toList();
    final products = (data['products'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(_listingFromBackendJson)
        .toList();
    final shopIds = shops.map((e) => e.id).toSet();
    final mine = myShop;
    _shops = [
      ...shops,
      // Not public while it waits for approval or a renewal.
      if (mine != null && !shopIds.contains(mine.id)) mine,
    ];
    final productIds = products.map((e) => e.id).toSet();
    final isWholeList = products.length < _maxListedShopProducts;
    _listings = [
      ...products,
      ..._listings.where(
        (e) =>
            !productIds.contains(e.id) &&
            (!isWholeList ||
                !e.isShopOnly ||
                !_isOnServer(e.id) ||
                e.shopId == mine?.id),
      ),
    ];
    return true;
  }

  /// Loads one shop with all its products, linked ads and follower count.
  Future<void> loadShop(String shopId) async {
    if (!BackendConfig.isApiEnabled || !_isOnServer(shopId)) return;
    if (_mergeShopProfile(await _api.get('/api/v1/shops/$shopId'))) {
      notifyListeners();
      await _loadShopReviews(shopId);
    }
  }

  /// A person has one shop, so the server keeps its reviews under the owner.
  String? _reviewedUserId(ShopModel? shop) =>
      shop != null && shop.ownerId == _userId ? _backendUserId : shop?.ownerId;

  Future<void> _loadShopReviews(String shopId) async {
    final ownerId = _reviewedUserId(shopById(shopId));
    if (ownerId == null) return;
    final res = await _api.get('/api/v1/reviews/users/$ownerId?limit=50');
    if (!res.ok || res.data is! Map<String, dynamic>) return;
    final data = res.data as Map<String, dynamic>;
    final summary = data['summary'] as Map<String, dynamic>? ?? const {};
    _shopRatings[shopId] = (
      average: (summary['averageRating'] as num?)?.toDouble() ?? 0,
      count: (summary['totalReviews'] as num?)?.toInt() ?? 0,
    );
    _shopReviews = [
      for (final e in (data['items'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>())
        _reviewFromBackendJson(e, shopId),
      ..._shopReviews.where((r) => r.shopId != shopId),
    ];
    notifyListeners();
  }

  ShopReview _reviewFromBackendJson(Map<String, dynamic> j, String shopId) {
    final reviewerId = (j['reviewerId'] as String?) ?? '';
    return ShopReview(
      id: (j['id'] as String?) ?? '',
      shopId: shopId,
      reviewerId: reviewerId == _backendUserId ? _userId : reviewerId,
      reviewerName:
          ((j['reviewer'] as Map<String, dynamic>?)?['name'] as String?) ??
              'User',
      rating: ((j['rating'] as num?)?.toInt() ?? 5).clamp(1, 5),
      comment: (j['comment'] as String?) ?? '',
      listingId: j['listingId'] as String?,
      productTitle:
          (j['listing'] as Map<String, dynamic>?)?['title'] as String?,
      ownerReply: j['ownerReply'] as String?,
      ownerRepliedAtMs: _millisFrom(j['ownerRepliedAt']),
      createdAtMs: _millisFrom(j['createdAt']) ?? 0,
    );
  }

  bool _mergeShopProfile(ApiResponse res) {
    if (!res.ok || res.data is! Map<String, dynamic>) return false;
    final data = res.data as Map<String, dynamic>;
    final shopJson = data['shop'];
    if (shopJson is! Map<String, dynamic>) return false;
    final items = (data['products'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(_listingFromBackendJson)
        .toList();
    final shop = _shopFromBackendJson(shopJson).copyWith(
      linkedListingIds: [
        for (final e in items)
          if (!e.isShopOnly) e.id,
      ],
    );
    _putShop(shop);
    final ids = items.map((e) => e.id).toSet();
    _listings = [
      ...items,
      ..._listings.where(
        (e) =>
            !ids.contains(e.id) &&
            !(e.isShopOnly && e.shopId == shop.id && _isOnServer(e.id)),
      ),
    ];
    _shopFollowerCounts[shop.id] =
        (data['followersCount'] as num?)?.toInt() ?? 0;
    if (data['isFollowing'] == true) {
      _followedShopIds.add(shop.id);
    } else {
      _followedShopIds.remove(shop.id);
    }
    return true;
  }

  void _putShop(ShopModel shop) {
    _shops = _shops.any((s) => s.id == shop.id)
        ? [for (final s in _shops) s.id == shop.id ? shop : s]
        : [shop, ..._shops];
    unawaited(_backend.saveShops(_shops));
  }

  /// Loads the signed-in user's own shop, whatever its status.
  Future<bool> _loadMyShop() async {
    final userId = _userId;
    final res = await _api.get('/api/v1/shops/me');
    if (!_isLoggedIn || _userId != userId) return false;
    if (res.statusCode == 404) {
      final local = myShop;
      if (local == null) return false;
      if (_isOnServer(local.id)) {
        _shops = _shops.where((s) => s.id != local.id).toList();
        unawaited(_backend.saveShops(_shops));
        return true;
      }
      if (!_refusedUnsentIds.contains(local.id)) await _sendUnsentShop(local);
      return true;
    }
    if (!res.ok || res.data is! Map<String, dynamic>) return false;
    final data = res.data as Map<String, dynamic>;
    await _adoptMyShop(data['shop'] as Map<String, dynamic>? ?? data);
    return true;
  }

  /// Makes the server's copy the user's shop. It replaces a copy that was
  /// saved only on this phone and takes over that copy's products.
  Future<void> _adoptMyShop(Map<String, dynamic> json) async {
    final userId = _userId;
    _setBackendUserId((json['ownerId'] as String?) ?? '');
    final shop = _shopFromBackendJson(json);
    final oldIds = _shops
        .where((s) => s.ownerId == _userId && s.id != shop.id)
        .map((s) => s.id)
        .toSet();
    if (oldIds.isNotEmpty) {
      _shops = _shops.where((s) => !oldIds.contains(s.id)).toList();
      _listings = [
        for (final e in _listings)
          oldIds.contains(e.shopId) ? e.copyWith(shopId: shop.id) : e,
      ];
      _persistCustomListings();
    }
    _putShop(shop);
    final results = await Future.wait([
      _api.get('/api/v1/shops/${shop.id}'),
      _api.get('/api/v1/shops/me/subscription-history'),
    ]);
    if (!_isLoggedIn || _userId != userId) return;
    _mergeShopProfile(results[0]);
    final history = results[1].data;
    if (results[1].ok && history is Map<String, dynamic>) {
      _putShop(
        (shopById(shop.id) ?? shop).copyWith(
          subscriptionHistory: [
            for (final e in (history['subscriptions'] as List<dynamic>? ??
                    const [])
                .whereType<Map<String, dynamic>>())
              _subscriptionFromBackendJson(e),
          ],
        ),
      );
    }
    await _sendUnsentProducts(shop.id);
  }

  /// Sends a new shop with its receipt and photos to the server.
  Future<({Map<String, dynamic>? shop, bool photosFailed, ApiResponse res})>
      _sendShop(ShopModel draft) async {
    final reference = draft.paymentReferenceCode?.trim() ?? '';
    final receipt = draft.paymentReceiptPath?.trim() ?? '';
    final proofUrl = await _uploadPaymentProofIfLocal(receipt);
    if (receipt.isNotEmpty && proofUrl == null) {
      return (
        shop: null,
        photosFailed: false,
        res: const ApiResponse(
          ok: false,
          statusCode: 0,
          message: 'Could not upload your payment screenshot. Please try again.',
        ),
      );
    }
    final res = await _api.post(
      '/api/v1/shops',
      body: {
        ..._shopFields(draft),
        if (reference.isNotEmpty) 'referenceCode': reference,
        if (proofUrl != null) 'proofUrl': proofUrl,
      },
    );
    final data = res.data;
    if (!res.ok || data is! Map<String, dynamic>) {
      return (shop: null, photosFailed: false, res: res);
    }
    final photos = await _uploadShopPhotos(draft);
    return (
      shop: photos.shop ?? data['shop'] as Map<String, dynamic>? ?? data,
      photosFailed: photos.failed,
      res: res,
    );
  }

  static Map<String, dynamic> _shopFields(ShopModel shop) => {
        'name': shop.name,
        'category': shop.category,
        'city': shop.city,
        'address': shop.address ?? '',
        'description': shop.description,
        'contactPhone': shop.contactNumber,
      };

  /// Uploads the logo and cover if they are new files from this phone.
  Future<({Map<String, dynamic>? shop, bool failed})> _uploadShopPhotos(
    ShopModel shop,
  ) async {
    Map<String, dynamic>? latest;
    var failed = false;
    for (final (kind, path) in [
      ('logo', shop.logoImage),
      ('cover', shop.coverImage),
    ]) {
      if (!_isLocalFile(path)) continue;
      final res = await _api.uploadFiles(
        '/api/v1/shops/me/$kind',
        fieldName: 'photo',
        filePaths: [path],
      );
      final data = res.data;
      if (res.ok &&
          data is Map<String, dynamic> &&
          data['shop'] is Map<String, dynamic>) {
        latest = data['shop'] as Map<String, dynamic>;
      } else {
        failed = true;
      }
    }
    return (shop: latest, failed: failed);
  }

  /// Sends a shop that an older version of the app saved only on this phone.
  Future<BackendActionResult> _sendUnsentShop(ShopModel shop) async {
    if (_isSendingShop) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Your shop is still being sent. Please wait a moment.',
      );
    }
    _isSendingShop = true;
    try {
      final sent = await _sendShop(shop);
      if (sent.shop != null) {
        await _adoptMyShop(sent.shop!);
        return BackendActionResult(
          success: true,
          mediaUploadFailed: sent.photosFailed,
        );
      }
      final error = sent.res.message ?? 'Please check your shop details.';
      if (sent.res.statusCode != 0) {
        _refusedUnsentIds.add(shop.id);
        _addUnsentNotification(shop.id, shop.name, error);
      }
      return BackendActionResult(success: false, errorKey: error);
    } finally {
      _isSendingShop = false;
    }
  }

  Future<void> _sendUnsentProducts(String shopId) async {
    if (shopById(shopId)?.isSubscriptionActive != true) return;
    final unsent = _listings
        .where(
          (e) =>
              e.isShopOnly &&
              e.shopId == shopId &&
              !_isOnServer(e.id) &&
              !_refusedUnsentIds.contains(e.id),
        )
        .toList();
    for (final item in unsent) {
      if (!_sendingProductIds.add(item.id)) continue;
      try {
        final error =
            await _syncListingAndMediaToBackend(item, isShopProduct: true);
        if (error != null) {
          _refusedUnsentIds.add(item.id);
          _addUnsentNotification(item.id, item.title, error);
        }
      } finally {
        _sendingProductIds.remove(item.id);
      }
    }
  }

  void _addUnsentNotification(String id, String name, String reason) {
    _notifications = [
      AppNotification(
        id: 'n_unsent_$id',
        title: 'Not published yet',
        body: '"$name" is only on this phone, so buyers cannot see it. $reason',
        time: 'Just now',
        kind: NotificationKind.rejected,
        isUnread: true,
      ),
      ..._notifications.where((n) => n.id != 'n_unsent_$id'),
    ];
  }

  static ShopSubscriptionStatus _subscriptionStatusFrom(dynamic raw) =>
      switch (raw is String ? raw.toUpperCase() : null) {
        'PENDING' => ShopSubscriptionStatus.pending,
        'EXPIRED' => ShopSubscriptionStatus.expired,
        'SUSPENDED' => ShopSubscriptionStatus.suspended,
        'REJECTED' => ShopSubscriptionStatus.rejected,
        _ => ShopSubscriptionStatus.active,
      };

  static int? _millisFrom(dynamic raw) =>
      raw is String ? DateTime.tryParse(raw)?.millisecondsSinceEpoch : null;

  static ShopSubscriptionRecord _subscriptionFromBackendJson(
    Map<String, dynamic> j,
  ) {
    final payment = (j['payments'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .firstOrNull;
    return ShopSubscriptionRecord(
      id: (j['id'] as String?) ?? '',
      shopId: (j['shopId'] as String?) ?? '',
      amountPkr:
          num.tryParse('${j['amount']}')?.toInt() ?? shopSubscriptionFeePkr,
      durationDays: (j['durationDays'] as num?)?.toInt() ??
          shopSubscriptionDurationDays,
      status: _subscriptionStatusFrom(j['status']),
      isRenewal: j['isRenewal'] == true,
      startsAtMs: _millisFrom(j['startsAt']),
      expiresAtMs: _millisFrom(j['expiresAt']),
      referenceCode: (payment?['referenceCode'] as String?) ?? '',
      receiptPath: (payment?['proofUrl'] as String?) ?? '',
      createdAtMs: _millisFrom(j['createdAt']) ?? 0,
      rejectionReason: j['rejectedReason'] as String?,
    );
  }

  bool _mergeMyListings(ApiResponse res) {
    if (!res.ok || res.data is! Map<String, dynamic>) return false;
    final data = res.data as Map<String, dynamic>;
    final myRemote = (data['items'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map((j) {
          final sellerId = (j['sellerId'] as String?) ?? '';
          if (sellerId.isNotEmpty && _backendUserId == null) {
            _backendUserId = sellerId;
          }
          return _listingFromBackendJson(j).copyWith(ownerId: _userId);
        })
        .toList();
    final total =
        ((data['pagination'] as Map<String, dynamic>?)?['total'] as num?)
            ?.toInt();
    // Own ads missing from the whole list were deleted, for example by an admin.
    final isWholeList = total != null && total <= myRemote.length;
    final myById = {for (final item in myRemote) item.id: item};
    final existingIds = _listings.map((e) => e.id).toSet();
    _listings = [
      for (final existing in _listings)
        if (myById[existing.id] case final updated?)
          updated
        else if (!isWholeList ||
            existing.isShopOnly ||
            existing.effectiveOwnerId != _userId ||
            !_isOnServer(existing.id))
          existing,
      ...myRemote.where((e) => !existingIds.contains(e.id)),
    ];
    return true;
  }

  static Set<String> _idsIn(ApiResponse res) {
    if (!res.ok || res.data is! Map<String, dynamic>) return const {};
    final data = res.data as Map<String, dynamic>;
    return {
      for (final key in const ['items', 'products'])
        for (final e in (data[key] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>())
          if (e['id'] is String) e['id'] as String,
    };
  }

  /// [liveIds] are the ads the server just sent as live.
  bool _mergeFavoriteListings(
    ApiResponse res, {
    required Set<String> liveIds,
  }) {
    if (!res.ok || res.data == null) return false;
    final rawList = res.data is List
        ? res.data as List<dynamic>
        : (res.data is Map<String, dynamic>
            ? ((res.data as Map<String, dynamic>)['items'] as List<dynamic>? ??
                const [])
            : const []);
    final favItems = rawList
        .whereType<Map<String, dynamic>>()
        .map((entry) => (entry['listing'] as Map<String, dynamic>?) ?? entry)
        .map(_listingFromBackendJson)
        .where((e) => e.id.isNotEmpty)
        .toList();
    // The server sends saved ads that are live or sold. The other ones were
    // deactivated, paused or deleted by their seller.
    final favIds = favItems.map((e) => e.id).toSet();
    _listings = [
      for (final e in _listings)
        if (!_savedIds.contains(e.id) ||
            favIds.contains(e.id) ||
            liveIds.contains(e.id) ||
            !_isOnServer(e.id) ||
            e.effectiveOwnerId == _userId)
          e,
    ];
    if (favItems.isEmpty) return true;
    for (final item in favItems) {
      _savedIds.add(item.id);
    }
    unawaited(_backend.saveUserSavedIds(_userId, _savedIds.toList()));
    final favById = {for (final item in favItems) item.id: item};
    final existingIds = _listings.map((e) => e.id).toSet();
    _listings = [
      for (final existing in _listings) favById[existing.id] ?? existing,
      ...favItems.where((e) => !existingIds.contains(e.id)),
    ];
    return true;
  }

  void _mergeSoldListings(ApiResponse res) {
    if (!res.ok || res.data is! Map<String, dynamic>) return;
    final data = res.data as Map<String, dynamic>;
    final ids = (data['items'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map((e) => e['id'])
        .toSet();
    final total =
        ((data['pagination'] as Map<String, dynamic>?)?['total'] as num?)
            ?.toInt();
    if (total != null && total <= ids.length) {
      // Sold ads missing from the whole list were deleted.
      _listings = [
        for (final e in _listings)
          if (ids.contains(e.id) ||
              e.status != PostStatus.sold ||
              e.isShopOnly ||
              !_isOnServer(e.id) ||
              _savedIds.contains(e.id) ||
              (_isLoggedIn && e.effectiveOwnerId == _userId))
            e,
      ];
    }
    _mergeListingItems(res);
  }

  void _applyRemoteSettings(Map<String, dynamic> map) {
    final sup = map['owner_support'] as Map<String, dynamic>? ?? const {};
    final pay = map['payment_config'] as Map<String, dynamic>? ?? const {};
    if (sup.isNotEmpty || pay.isNotEmpty) {
      _ownerConfig = OwnerConfig(
        whatsappNumber: (sup['whatsappNumber'] as String?) ??
            (pay['adminWhatsapp'] as String?) ??
            _ownerConfig.whatsappNumber,
        callNumber: (sup['callNumber'] as String?) ?? _ownerConfig.callNumber,
        supportEmail:
            (sup['supportEmail'] as String?) ?? _ownerConfig.supportEmail,
        easyPaisaNumber:
            (pay['easyPaisaNumber'] as String?) ?? _ownerConfig.easyPaisaNumber,
        raastId: (pay['raastId'] as String?) ?? _ownerConfig.raastId,
        paymentAccountName: (pay['accountHolderName'] as String?) ??
            _ownerConfig.paymentAccountName,
        facebookUrl:
            (sup['facebookUrl'] as String?) ?? _ownerConfig.facebookUrl,
        whatsappChannelUrl: (sup['whatsappChannelUrl'] as String?) ??
            _ownerConfig.whatsappChannelUrl,
        youtubeUrl: (sup['youtubeUrl'] as String?) ?? _ownerConfig.youtubeUrl,
        tiktokUrl: (sup['tiktokUrl'] as String?) ?? _ownerConfig.tiktokUrl,
        instagramUrl:
            (sup['instagramUrl'] as String?) ?? _ownerConfig.instagramUrl,
      );
    }

    final mon = map['monetization_config'] as Map<String, dynamic>? ?? const {};
    if (mon.isNotEmpty) {
      _remoteFreeAdsLimit = (mon['freeAdsQuota'] as num?)?.toInt() ?? _remoteFreeAdsLimit;
      _remotePaidAdFeePkr = (mon['paidAdFeePkr'] as num?)?.toInt() ?? _remotePaidAdFeePkr;
      _remoteShopSubscriptionFeePkr =
          (mon['shopSubscriptionFeePkr'] as num?)?.toInt() ??
              _remoteShopSubscriptionFeePkr;
      _remoteShopSubscriptionDurationDays =
          (mon['shopSubscriptionDurationDays'] as num?)?.toInt() ??
              _remoteShopSubscriptionDurationDays;
      _remoteFreeShopProductsLimit =
          (mon['freeShopProductsLimit'] as num?)?.toInt() ??
              _remoteFreeShopProductsLimit;
      _remoteShopDailyPostLimit =
          (mon['shopDailyPostLimit'] as num?)?.toInt() ??
              _remoteShopDailyPostLimit;
      _remoteReferralBonusAds =
          (mon['referralBonusAds'] as num?)?.toInt() ?? _remoteReferralBonusAds;
      if (mon['referralEnabled'] is bool) {
        _remoteReferralEnabled = mon['referralEnabled'] as bool;
      }
      if (mon['requireShopPaymentOnApply'] is bool) {
        _remoteRequireShopPaymentOnApply =
            mon['requireShopPaymentOnApply'] as bool;
      }
    }

    final med = map['media_config'] as Map<String, dynamic>? ?? const {};
    if (med.isNotEmpty) {
      _remoteMaxImagesPerPost =
          (med['maxImagesPerPost'] as num?)?.toInt() ?? _remoteMaxImagesPerPost;
      _remoteMaxVideoDurationSeconds =
          (med['maxVideoDurationSeconds'] as num?)?.toInt() ??
              _remoteMaxVideoDurationSeconds;
      if (med['watermarkEnabled'] is bool) {
        _remoteWatermarkEnabled = med['watermarkEnabled'] as bool;
      }
    }

    final ctrl = map['app_control'] as Map<String, dynamic>? ?? const {};
    if (ctrl.isNotEmpty) {
      if (ctrl['maintenanceMode'] is bool) {
        _maintenanceMode = ctrl['maintenanceMode'] as bool;
      }
      if (ctrl['maintenanceMessage'] is String &&
          (ctrl['maintenanceMessage'] as String).trim().isNotEmpty) {
        _maintenanceMessage = (ctrl['maintenanceMessage'] as String).trim();
      }
      if (ctrl['minAppVersion'] is String) {
        _minAppVersion = ctrl['minAppVersion'] as String;
      }
      if (ctrl['enableGuestBrowsing'] is bool) {
        _enableGuestBrowsing = ctrl['enableGuestBrowsing'] as bool;
      }
      if (ctrl['enableGoogleSignIn'] is bool) {
        _enableGoogleSignIn = ctrl['enableGoogleSignIn'] as bool;
      }
      if (ctrl['enableVideoUploads'] is bool) {
        _enableVideoUploads = ctrl['enableVideoUploads'] as bool;
      }
      if (ctrl['enableAnnouncements'] is bool) {
        _enableAnnouncements = ctrl['enableAnnouncements'] as bool;
      }
      if (ctrl['enableShopCreation'] is bool) {
        _enableShopCreation = ctrl['enableShopCreation'] as bool;
      }
      if (ctrl['enableTranslation'] is bool) {
        _enableTranslation = ctrl['enableTranslation'] as bool;
      }
    }

    final legal = map['legal_content'] as Map<String, dynamic>? ?? const {};
    if (legal.isNotEmpty) {
      _legalContent = legal.map((k, v) => MapEntry(k, '${v ?? ''}'));
    }

    final tuts = map['tutorials_content'] as Map<String, dynamic>? ?? const {};
    if (tuts['items'] is List) {
      _tutorialsContent = (tuts['items'] as List)
          .whereType<Map<String, dynamic>>()
          .toList();
    }
  }

  void completeOnboarding() {
    _hasSeenOnboarding = true;
    unawaited(_backend.saveHasSeenOnboarding(true));
    notifyListeners();
  }

  /// Older app versions stored an example number as if it were the user's.
  static String _realPhone(String? phone) {
    final value = (phone ?? '').trim();
    return value.replaceAll(RegExp(r'[^0-9]'), '') == '03005551234'
        ? ''
        : value;
  }

  /// Returns why the account may not be used, if an admin restricted it.
  Future<String?> _applyAuthenticatedUser(
    AuthUserInfo user, {
    bool isNewAccount = false,
  }) async {
    _isLoggedIn = true;
    _sessionExpired = false;
    _hasSeenOnboarding = true;
    if (user.displayName != null && user.displayName!.trim().isNotEmpty) {
      _userName = user.displayName!.trim();
    } else if (user.email.isNotEmpty) {
      _userName = user.email.split('@').first;
    }
    if (user.email.trim().isNotEmpty) {
      _userEmail = user.email.trim();
    }
    _userId = user.uid.isNotEmpty
        ? user.uid
        : _userName.trim().toLowerCase().replaceAll(RegExp(r'\s+'), '_');
    // Only this account's own number, never one left by another account.
    final session = await _backend.loadSession();
    _userPhone = _realPhone(user.phoneNumber);
    if (_userPhone.isEmpty && session?.userId == _userId) {
      _userPhone = _realPhone(session?.userPhone);
    }
    final savedQuota = await _backend.loadUserFreeAdsUsed(_userId);
    _freePostsUsed = savedQuota ?? (_userId == 'tariq_mahmood' ? 2 : 0);
    final savedFavs = await _backend.loadUserSavedIds(_userId);
    _savedIds
      ..clear()
      ..addAll(savedFavs ?? (_userId == 'tariq_mahmood' ? ['cg125'] : const []));
    await _backend.createSession(
      userId: _userId,
      userName: _userName,
      userPhone: _userPhone,
      userEmail: _userEmail,
    );
    if (BackendConfig.isApiEnabled) {
      try {
        final syncRes = await _api.post(
          '/api/v1/auth/sync',
          body: {
            'name': _userName,
            // The number saved on the server wins on every later sign-in.
            if (isNewAccount && _userPhone.isNotEmpty) 'phone': _userPhone,
          },
        );
        if (_isAccountRestricted(syncRes)) {
          await logout();
          return syncRes.message;
        }
        if (syncRes.ok && syncRes.data is Map<String, dynamic>) {
          final dataMap = syncRes.data as Map<String, dynamic>;
          final userMap = dataMap['user'] as Map<String, dynamic>? ?? dataMap;
          final backendId = (userMap['id'] as String?) ?? '';
          if (backendId.isNotEmpty) {
            _setBackendUserId(backendId);
            await _adoptServerPhone(userMap['phone'] as String?);
          }
        }
      } catch (_) {}
      unawaited(_registerForPush());
    }
    return null;
  }

  Future<void> _adoptServerPhone(String? serverPhone) async {
    if (!_isLoggedIn) return;
    final saved = _realPhone(serverPhone);
    if (saved.isEmpty) {
      // For example when the phone was offline while signing up.
      if (_userPhone.isNotEmpty) {
        await _api.patch('/api/v1/users/me', body: {'phone': _userPhone});
      }
      return;
    }
    if (saved == _userPhone) return;
    _userPhone = saved;
    await _backend.createSession(
      userId: _userId,
      userName: _userName,
      userPhone: _userPhone,
      userEmail: _userEmail,
    );
  }

  Future<AuthActionResult> signInWithEmail({
    required String email,
    required String password,
  }) async {
    final res = await _authService.signInWithEmail(
      email: email,
      password: password,
    );
    if (res.success && res.user != null) {
      final refusal = await _applyAuthenticatedUser(res.user!);
      if (refusal != null) return AuthActionResult.fail(refusal);
      notifyListeners();
    }
    return res;
  }

  Future<AuthActionResult> registerWithEmail({
    required String name,
    required String phone,
    required String email,
    required String password,
  }) async {
    final res = await _authService.createAccountWithEmail(
      name: name,
      phone: phone,
      email: email,
      password: password,
    );
    if (res.success && res.user != null) {
      final refusal = await _applyAuthenticatedUser(res.user!, isNewAccount: true);
      if (refusal != null) return AuthActionResult.fail(refusal);
      notifyListeners();
    }
    return res;
  }

  Future<AuthActionResult> signInWithGoogle() async {
    final res = await _authService.signInWithGoogle();
    if (res.success && res.user != null) {
      final refusal = await _applyAuthenticatedUser(res.user!);
      if (refusal != null) return AuthActionResult.fail(refusal);
      notifyListeners();
    }
    return res;
  }

  Future<AuthActionResult> signInWithFacebook() {
    return _authService.signInWithFacebook();
  }

  Future<AuthActionResult> sendPasswordReset(String email) {
    return _authService.sendPasswordResetEmail(email);
  }

  Future<AuthActionResult> requestEmailUpdate({
    required String newEmail,
    String? currentPassword,
  }) async {
    final res = await _authService.updateEmailWithVerification(
      newEmail: newEmail,
      currentPassword: currentPassword,
    );
    if (res.success && res.user != null && res.user!.email.isNotEmpty) {
      _userEmail = res.user!.email.trim();
      if (_isLoggedIn) {
        unawaited(
          _backend.createSession(
            userId: _userId,
            userName: _userName,
            userPhone: _userPhone,
            userEmail: _userEmail,
          ),
        );
      }
      notifyListeners();
    }
    return res;
  }

  Future<AuthActionResult> changePassword({
    required String currentPassword,
    required String newPassword,
  }) {
    return _authService.changePassword(
      currentPassword: currentPassword,
      newPassword: newPassword,
    );
  }

  Future<bool> syncVerifiedEmail() async {
    final refreshed = await _authService.reloadCurrentUser();
    if (refreshed != null &&
        refreshed.email.isNotEmpty &&
        refreshed.email.trim() != _userEmail) {
      _userEmail = refreshed.email.trim();
      if (_isLoggedIn) {
        unawaited(
          _backend.createSession(
            userId: _userId,
            userName: _userName,
            userPhone: _userPhone,
            userEmail: _userEmail,
          ),
        );
      }
      notifyListeners();
      return true;
    }
    return false;
  }

  Future<void> signIn({String? name, String? phone, String? email}) async {
    _isLoggedIn = true;
    _sessionExpired = false;
    _hasSeenOnboarding = true;
    if (name != null && name.trim().isNotEmpty) _userName = name.trim();
    _userPhone = phone?.trim() ?? '';
    if (email != null && email.trim().isNotEmpty) _userEmail = email.trim();
    _userId = _userName.trim().toLowerCase().replaceAll(RegExp(r'\s+'), '_');
    final savedQuota = await _backend.loadUserFreeAdsUsed(_userId);
    _freePostsUsed = savedQuota ?? (_userId == 'tariq_mahmood' ? 2 : 0);
    final savedFavs = await _backend.loadUserSavedIds(_userId);
    _savedIds
      ..clear()
      ..addAll(savedFavs ?? (_userId == 'tariq_mahmood' ? ['cg125'] : const []));
    await _backend.createSession(
      userId: _userId,
      userName: _userName,
      userPhone: _userPhone,
      userEmail: _userEmail,
    );
    notifyListeners();
  }

  void continueAsGuest() {
    _isLoggedIn = false;
    _sessionExpired = false;
    _guestScrollPromptShown = false;
    _hasSeenOnboarding = true;
    unawaited(_backend.saveHasSeenOnboarding(true));
    notifyListeners();
  }

  Future<void> logout() async {
    _isLoggedIn = false;
    _sessionExpired = false;
    _guestScrollPromptShown = false;
    // The next account on this phone must not see this account's chats.
    _chats = [];
    _notifications =
        _notifications.where((n) => !_isOnServer(n.id)).toList();
    _notificationsLoadedFor = null;
    _localChanges++;
    _followedShopIds.clear();
    _userVerificationStatus = ShopVerificationStatus.notSubmitted;
    _userVerificationRejectionReason = null;
    _verificationLoadedFor = null;
    _backendUserId = null;
    _userPhone = '';
    // Needs the account's sign-in, so it has to run before signing out.
    await _unregisterFromPush();
    await _authService.signOut();
    await _backend.clearSession();
    notifyListeners();
  }

  Future<BackendActionResult> deleteAccount({String? currentPassword}) async {
    if (BackendConfig.isApiEnabled) {
      final resp = await const ApiClient().delete('/api/v1/users/me');
      if (!resp.ok && resp.statusCode != 404) {
        return BackendActionResult(
          success: false,
          errorKey: resp.message ?? 'Could not delete account.',
        );
      }
    }
    final authRes = await _authService.deleteAccount(
      currentPassword: currentPassword,
    );
    if (!authRes.success) {
      return BackendActionResult(
        success: false,
        errorKey: authRes.errorMessage ?? 'Could not delete account.',
      );
    }
    final uid = _userId;
    _listings.removeWhere((e) => e.effectiveOwnerId == uid);
    _shops.removeWhere((s) => s.ownerId == uid);
    _savedIds.clear();
    _recentlyViewedIds.clear();
    _persistCustomListings();
    await _backend.saveShops(_shops);
    await logout();
    return const BackendActionResult(success: true);
  }

  void setDistrict(String district) {
    if (district == 'All' || district == 'All Pakistan') {
      resetLocationToAllPakistan();
      return;
    }
    for (final p in PakistanLocations.provinces) {
      final districts = PakistanLocations.districtsFor(p);
      if (districts.contains(district)) {
        final areas = PakistanLocations.areasFor(p, district);
        setLocation(
          SelectedLocation(
            province: p,
            district: district,
            area: areas.isNotEmpty ? areas.first : district,
          ),
        );
        return;
      }
    }
  }

  void setLocation(SelectedLocation location) {
    _currentLocation = location;
    unawaited(_backend.saveSelectedLocation(location));
    notifyListeners();
  }

  void resetLocationToAllPakistan() {
    _currentLocation = const SelectedLocation.allPakistan();
    unawaited(_backend.saveSelectedLocation(_currentLocation));
    notifyListeners();
  }

  Future<bool> openLocationSettings() => _locationService.openLocationSettings();

  Future<bool> openAppSettings() => _locationService.openAppSettings();

  Future<LocationFetchResult> detectLocationViaGps() async {
    _isDetectingLocation = true;
    notifyListeners();
    final result = await _locationService.detectCurrentPakistanArea();
    _lastLocationResult = result;
    _isDetectingLocation = false;
    if (result.isSuccess && result.area != null) {
      final area = result.area!;
      _currentLocation = SelectedLocation(
        province: area.province,
        district: area.district,
        area: area.name,
      );
      await _backend.saveSelectedLocation(_currentLocation);
    }
    notifyListeners();
    return result;
  }

  void setThemeMode(ThemeMode mode) {
    _themeMode = mode;
    unawaited(_backend.saveThemeMode(mode));
    notifyListeners();
  }

  void setLanguage({required bool isUrdu}) {
    _isUrdu = isUrdu;
    unawaited(_backend.saveIsUrdu(isUrdu));
    notifyListeners();
  }

  void setNotificationsEnabled(bool enabled) {
    _notificationsEnabled = enabled;
    unawaited(_backend.saveNotificationsEnabled(enabled));
    if (BackendConfig.isApiEnabled && _isLoggedIn) {
      unawaited(
        _api.patch(
          '/api/v1/users/me',
          body: {
            'settings': {'notificationsEnabled': enabled},
          },
        ),
      );
      unawaited(enabled ? _registerForPush() : _unregisterFromPush());
    }
    notifyListeners();
  }

  StreamSubscription<String>? _pushTokenSubscription;
  String? _pushToken;

  /// Links this phone to the signed-in account for push notifications.
  Future<void> _registerForPush() async {
    if (!BackendConfig.isApiEnabled || !_isLoggedIn || !_notificationsEnabled) {
      return;
    }
    final requestedFor = _userId;
    _pushTokenSubscription ??= push.tokenRefreshes.listen(_sendPushToken);
    final token = await push.requestToken();
    if (token != null && _userId == requestedFor) await _sendPushToken(token);
  }

  Future<void> _sendPushToken(String token) async {
    if (!_isLoggedIn || !_notificationsEnabled) return;
    _pushToken = token;
    await _api.post(
      '/api/v1/notifications/device-token',
      body: {'token': token, 'platform': push.platform},
    );
  }

  Future<void> _unregisterFromPush() async {
    final token = _pushToken;
    _pushToken = null;
    if (token == null) return;
    // Do not hold up signing out when the phone is offline.
    await Future.wait([
      _api.delete(
        '/api/v1/notifications/device-token',
        body: {'token': token},
      ),
      push.deleteToken(),
    ]).timeout(const Duration(seconds: 5), onTimeout: () => const []);
  }

  void _saveAndSyncPrivacy() {
    final map = {
      'showCallNumber': _showCallNumber,
      'showWhatsappNumber': _showWhatsappNumber,
      'showEmail': _showEmail,
      'showPersonalInfo': _showPersonalInfo,
    };
    unawaited(_backend.savePrivacySettings(map));
    if (BackendConfig.isApiEnabled && _isLoggedIn) {
      unawaited(_api.patch('/api/v1/users/me/privacy', body: map));
    }
    notifyListeners();
  }

  void setShowCallNumber(bool value) {
    _showCallNumber = value;
    _saveAndSyncPrivacy();
  }

  void setShowWhatsappNumber(bool value) {
    _showWhatsappNumber = value;
    _saveAndSyncPrivacy();
  }

  void setShowEmail(bool value) {
    _showEmail = value;
    _saveAndSyncPrivacy();
  }

  void setShowPersonalInfo(bool value) {
    _showPersonalInfo = value;
    _saveAndSyncPrivacy();
  }

  Future<BackendActionResult> submitSupportFeedback({
    required String type,
    required String message,
    String contact = '',
  }) async {
    final trimmed = message.trim();
    if (trimmed.length < 5) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Please enter at least 5 characters.',
      );
    }
    if (BackendConfig.isApiEnabled) {
      final resp = await _api.post('/api/v1/reports', body: {
        'targetType': 'SUPPORT_${type.toUpperCase()}',
        'targetId': _isLoggedIn ? _userId : 'guest',
        'reason': type,
        'details': trimmed,
        if (contact.trim().isNotEmpty) 'contact': contact.trim(),
      });
      if (!resp.ok) {
        return BackendActionResult(
          success: false,
          errorKey: resp.statusCode == 0
              ? 'Your message could not be sent. Please check your internet and try again.'
              : resp.message ?? 'Your message could not be sent.',
        );
      }
    }
    return const BackendActionResult(success: true);
  }

  void setUserPhotoPath(String path) {
    _userPhotoPath = path;
    unawaited(_backend.saveUserPhotoPath(path));
    notifyListeners();
  }

  void updateProfile({
    required String name,
    required String phone,
    required String email,
    String? province,
    String? district,
    String? area,
  }) {
    _userName = name.trim();
    _userPhone = phone.trim();
    _userEmail = email.trim();
    if (district != null && district.isNotEmpty) {
      _currentLocation = SelectedLocation(
        province: province ?? _currentLocation.province,
        district: district,
        area: (area != null && area.trim().isNotEmpty)
            ? area.trim()
            : _currentLocation.area,
      );
      unawaited(_backend.saveSelectedLocation(_currentLocation));
    }
    if (_isLoggedIn) {
      unawaited(
        _backend.createSession(
          userId: _userId,
          userName: _userName,
          userPhone: _userPhone,
          userEmail: _userEmail,
        ),
      );
      if (BackendConfig.isApiEnabled) {
        unawaited(
          _api.patch(
            '/api/v1/users/me',
            body: {
              'name': _userName,
              'phone': _userPhone.isEmpty ? null : _userPhone,
              'settings': {
                'language': _isUrdu ? 'ur' : 'en',
                'themeMode': _themeMode == ThemeMode.dark
                    ? 'dark'
                    : _themeMode == ThemeMode.system
                        ? 'system'
                        : 'light',
                'notificationsEnabled': _notificationsEnabled,
              },
            },
          ),
        );
      }
    }
    notifyListeners();
  }

  void toggleSaved(String id) {
    _localChanges++;
    if (_savedIds.contains(id)) {
      _savedIds.remove(id);
    } else {
      _savedIds.add(id);
    }
    unawaited(_backend.saveUserSavedIds(_userId, _savedIds.toList()));
    if (BackendConfig.isApiEnabled && _isLoggedIn && !id.startsWith('post_')) {
      unawaited(_api.post('/api/v1/favorites/$id/toggle'));
    }
    notifyListeners();
  }

  int viewsFor(String id) {
    final idx = _listings.indexWhere((e) => e.id == id);
    if (idx >= 0) return _listings[idx].viewsCount;
    return 0;
  }

  void recordView(String id) {
    _recentlyViewedIds.remove(id);
    _recentlyViewedIds.insert(0, id);
    if (_recentlyViewedIds.length > 10) {
      _recentlyViewedIds.removeLast();
    }
    notifyListeners();
    unawaited(_reportViewToBackend(id));
  }

  static final _serverIdPattern = RegExp(
    r'^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$',
    caseSensitive: false,
  );

  /// Opening an ad on the server counts one view per signed-in account, and
  /// returns the shared total that every user sees.
  Future<void> _reportViewToBackend(String id) async {
    if (!BackendConfig.isApiEnabled || !_serverIdPattern.hasMatch(id)) return;
    // Identifies this phone, so people browsing without an account count too.
    final guestId = await _backend.loadGuestId();
    final res =
        await _api.get('/api/v1/listings/$id', query: {'guestId': guestId});
    if (res.statusCode == 404) {
      // Its seller removed it from sale since the last refresh.
      _listings = [
        for (final e in _listings)
          if (e.id != id || (_isLoggedIn && e.effectiveOwnerId == _userId)) e,
      ];
      notifyListeners();
      return;
    }
    if (!res.ok || res.data is! Map<String, dynamic>) return;
    final views =
        ((res.data as Map<String, dynamic>)['viewsCount'] as num?)?.toInt();
    if (views == null) return;
    _listings = [
      for (final e in _listings)
        e.id == id ? e.copyWith(viewsCount: views) : e,
    ];
    notifyListeners();
  }

  void addSearchHistory(String query) {
    final trimmed = query.trim();
    if (trimmed.isEmpty) return;
    _searchHistory = [
      trimmed,
      ..._searchHistory.where((q) => q.toLowerCase() != trimmed.toLowerCase()),
    ].take(10).toList();
    unawaited(_backend.saveSearchHistory(_searchHistory));
    notifyListeners();
  }

  void removeSearchHistoryItem(String query) {
    _searchHistory = _searchHistory.where((q) => q != query).toList();
    unawaited(_backend.saveSearchHistory(_searchHistory));
    notifyListeners();
  }

  void clearSearchHistory() {
    _searchHistory = [];
    unawaited(_backend.saveSearchHistory(_searchHistory));
    notifyListeners();
  }

  List<ListingItem> searchListings({
    required String query,
    String category = 'All',
    String? subcategory,
    DateTime? postedAfter,
    String? province,
    String? district,
    String? area,
    int? minPrice,
    int? maxPrice,
    String sortBy = 'newest',
  }) {
    final normalizedQuery = query.trim().toLowerCase();
    final terms = normalizedQuery.isEmpty
        ? const <String>[]
        : normalizedQuery.split(RegExp(r'\s+')).where((t) => t.isNotEmpty).toList();

    final results = _listings.where((item) {
      if (item.visibility != ListingVisibility.marketplace) return false;
      if (_blockedUsers.containsKey(item.effectiveOwnerId)) return false;
      if (item.status != PostStatus.active) return false;
      if (category != 'All' &&
          MarketplaceCategories.normalizeCategory(item.category) !=
              MarketplaceCategories.normalizeCategory(category)) {
        return false;
      }
      if (subcategory != null &&
          _subcategoryKey(item.subcategory) != _subcategoryKey(subcategory)) {
        return false;
      }
      if (postedAfter != null &&
          item.createdAtMs < postedAfter.millisecondsSinceEpoch) {
        return false;
      }
      if (province != null &&
          province != 'All' &&
          province != 'All Pakistan' &&
          item.province != province) {
        return false;
      }
      if (district != null &&
          district != 'All' &&
          district != 'All Districts' &&
          item.district != district) {
        return false;
      }
      if (area != null &&
          area != 'All' &&
          area != 'All Areas' &&
          item.area.trim().toLowerCase() != area.trim().toLowerCase()) {
        return false;
      }
      if (minPrice != null && item.pricePkr < minPrice) return false;
      if (maxPrice != null && item.pricePkr > maxPrice) return false;

      if (terms.isNotEmpty) {
        final haystack = [
          item.title,
          item.category,
          item.description,
          item.province,
          item.district,
          item.area,
          item.sellerName,
          ...item.keywords,
        ].join(' ').toLowerCase();
        for (final term in terms) {
          if (!haystack.contains(term)) return false;
        }
      }
      return true;
    }).toList();

    results.sort((a, b) {
      if (sortBy == 'price_asc') {
        return a.pricePkr.compareTo(b.pricePkr);
      }
      if (sortBy == 'price_desc') {
        return b.pricePkr.compareTo(a.pricePkr);
      }
      if (a.isPromoted != b.isPromoted) return a.isPromoted ? -1 : 1;
      final rankA = PakistanLocations.priorityRank(
        userLocation: _currentLocation,
        itemProvince: a.province,
        itemDistrict: a.district,
        itemArea: a.area,
      );
      final rankB = PakistanLocations.priorityRank(
        userLocation: _currentLocation,
        itemProvince: b.province,
        itemDistrict: b.district,
        itemArea: b.area,
      );
      if (rankA != rankB) return rankA.compareTo(rankB);
      return b.createdAtMs.compareTo(a.createdAtMs);
    });
    return results;
  }

  Future<BackendActionResult> createPost({
    required String title,
    required int pricePkr,
    required String category,
    String? subcategory,
    required String province,
    required String district,
    required String area,
    required String description,
    required String phone,
    String? whatsappPhone,
    bool sameAsContactWhatsapp = true,
    double? latitude,
    double? longitude,
    String listingLanguage = 'en',
    String? titleUr,
    String? descriptionUr,
    required bool isNegotiable,
    List<String>? images,
    String? videoUrl,
    String? videoThumbnailPath,
    int? videoDurationSeconds,
    int? announcementColor,
    bool chatOnly = false,
    bool hidePhone = false,
    Map<String, String> attributes = const {},
    List<({String url, String publicId})>? preuploadedImages,
    String? preuploadedVideoPublicId,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'login_required',
      );
    }
    if (videoDurationSeconds != null &&
        videoDurationSeconds > BackendService.maxVideoDuration.inSeconds) {
      return const BackendActionResult(
        success: false,
        errorKey: 'video_too_long',
      );
    }
    final isAnnouncement = category == 'Announcement';
    if (title.trim().isEmpty ||
        (!isAnnouncement && category != 'Jobs' && pricePkr <= 0) ||
        description.trim().isEmpty ||
        (!chatOnly && phone.trim().isEmpty)) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_post_fields',
      );
    }
    final hasValidVideo =
        videoUrl != null && BackendService.isSupportedVideoPath(videoUrl);
    final rawImages = images ??
        ((isAnnouncement || hasValidVideo)
            ? const <String>[]
            : const [AppTheme.onboardingBikeAsset]);
    final validImages = rawImages
        .where(BackendService.isSupportedImagePath)
        .take(BackendService.maxImagesPerPost)
        .toList();
    if (!isAnnouncement && validImages.isEmpty && !hasValidVideo) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_post_images',
      );
    }

    final requiresPayment =
        !isAnnouncement && requiresPaymentForNextAd;
    final status = requiresPayment
        ? PostStatus.pendingPayment
        : (BackendConfig.isApiEnabled
            ? PostStatus.pendingApproval
            : PostStatus.active);
    if (!isAnnouncement && !hasActiveShopSubscription && !requiresPayment) {
      _freePostsUsed++;
      unawaited(_backend.saveUserFreeAdsUsed(_userId, _freePostsUsed));
    }
    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final item = ListingItem(
      id: 'post_${nowMs}_${_listings.length}',
      title: title.trim(),
      pricePkr: pricePkr,
      category: category,
      subcategory: subcategory,
      province: province,
      district: district,
      area: area,
      timeAgo: 'Just now',
      postedLabel: 'Posted Just now',
      description: description.trim(),
      sellerName: _userName,
      sellerPhone: phone.trim(),
      whatsappPhone: sameAsContactWhatsapp
          ? phone.trim()
          : (whatsappPhone?.trim().isNotEmpty == true
              ? whatsappPhone!.trim()
              : phone.trim()),
      sameAsContactWhatsapp: sameAsContactWhatsapp,
      latitude: latitude,
      longitude: longitude,
      listingLanguage: listingLanguage,
      titleUr: titleUr?.trim().isEmpty == true ? null : titleUr?.trim(),
      descriptionUr:
          descriptionUr?.trim().isEmpty == true ? null : descriptionUr?.trim(),
      videoDurationSeconds: videoDurationSeconds,
      sellerSince: 'Member since 2024',
      images: validImages,
      videoUrl: videoUrl != null && BackendService.isSupportedVideoPath(videoUrl)
          ? videoUrl.trim()
          : null,
      videoThumbnailPath: videoThumbnailPath,
      announcementColor: announcementColor,
      ownerId: _userId,
      createdAtMs: nowMs,
      isNegotiable: isNegotiable,
      status: status,
      chatOnly: chatOnly,
      hidePhone: hidePhone,
      attributes: attributes,
    );
    _listings = [item, ..._listings];
    _persistCustomListings();
    var postedItem = item;
    var mediaUploadFailed = false;
    if (BackendConfig.isApiEnabled) {
      final countedFreePost =
          !isAnnouncement && !hasActiveShopSubscription && !requiresPayment;
      final postingUserId = _userId;
      final syncErr = await _syncListingAndMediaToBackend(
        item,
        onCreated: (created) => postedItem = created,
        onMediaUploadFailed: () => mediaUploadFailed = true,
        preuploadedImages: preuploadedImages,
        preuploadedVideoPublicId: preuploadedVideoPublicId,
      );
      if (syncErr != null) {
        // The ad never reached the server, so give the free post back.
        if (countedFreePost && _userId == postingUserId && _freePostsUsed > 0) {
          _freePostsUsed--;
          unawaited(_backend.saveUserFreeAdsUsed(_userId, _freePostsUsed));
        }
        _listings = _listings.where((e) => e.id != item.id).toList();
        _persistCustomListings();
        notifyListeners();
        return BackendActionResult(success: false, errorKey: syncErr);
      }
    }
    // The server has the final say on whether this ad needs payment.
    final needsPayment = postedItem.status == PostStatus.pendingPayment;
    if (needsPayment) {
      final refId = adReferenceIdFor(postedItem);
      _notifications = [
        AppNotification(
          id: 'n_pay_$nowMs',
          title: 'Payment Required (Rs. $paidAdFeePkr)',
          body:
              'Free ad quota (5/5) used. Pay Rs. $paidAdFeePkr and submit receipt for Ad Reference $refId.',
          time: 'Just now',
          kind: NotificationKind.payment,
          isUnread: true,
        ),
        ..._notifications,
      ];
    }
    notifyListeners();
    return BackendActionResult(
      success: true,
      errorKey: needsPayment ? 'payment_required:${postedItem.id}' : null,
      mediaUploadFailed: mediaUploadFailed,
    );
  }

  Future<({String? url, String? publicId, String? error})> preuploadImage(
    String filePath, {
    void Function(double progress)? onProgress,
  }) async {
    if (!BackendConfig.isApiEnabled || !_isLoggedIn) {
      return (url: null, publicId: null, error: 'Offline');
    }
    final res = await _api.uploadFiles(
      '/api/v1/listings/media/image',
      fieldName: 'image',
      filePaths: [filePath],
      onProgress: (sent, total) {
        if (total > 0) onProgress?.call((sent / total).clamp(0.0, 1.0));
      },
    );
    if (!res.ok || res.data is! Map<String, dynamic>) {
      return (
        url: null,
        publicId: null,
        error: res.message ?? 'Image upload failed',
      );
    }
    final d = res.data as Map<String, dynamic>;
    return (
      url: d['url'] as String?,
      publicId: d['publicId'] as String?,
      error: null,
    );
  }

  Future<({String? url, String? publicId, String? error})> preuploadVideo(
    String filePath, {
    int? durationSeconds,
    void Function(double progress)? onProgress,
  }) async {
    if (!BackendConfig.isApiEnabled || !_isLoggedIn) {
      return (url: null, publicId: null, error: 'Offline');
    }
    final res = await _api.uploadFiles(
      '/api/v1/listings/media/video',
      fieldName: 'video',
      filePaths: [filePath],
      fields: {
        if (durationSeconds != null) 'durationSeconds': '$durationSeconds',
      },
      onProgress: (sent, total) {
        if (total > 0) onProgress?.call((sent / total).clamp(0.0, 1.0));
      },
    );
    if (!res.ok || res.data is! Map<String, dynamic>) {
      return (
        url: null,
        publicId: null,
        error: res.message ?? 'Video upload failed',
      );
    }
    final d = res.data as Map<String, dynamic>;
    return (
      url: d['url'] as String?,
      publicId: d['publicId'] as String?,
      error: null,
    );
  }

  Future<String?> _syncListingAndMediaToBackend(
    ListingItem item, {
    bool isShopProduct = false,
    ValueChanged<ListingItem>? onCreated,
    VoidCallback? onMediaUploadFailed,
    List<({String url, String publicId})>? preuploadedImages,
    String? preuploadedVideoPublicId,
  }) async {
    if (!BackendConfig.isApiEnabled) return null;
    var isCreated = false;
    var mediaFailed = false;
    try {
      // 1. Resolve backend category UUID
      final (:id, :subcategoryId, error: categoryError) =
          await _resolveCategory(item.category, item.subcategory);
      final categoryId = id;
      if (categoryId == null || categoryId.isEmpty) {
        return categoryError ?? 'Could not load marketplace categories.';
      }

      final backendCondition = _backendCondition(item.condition);

      // 2. Create listing or shop product in PostgreSQL
      final endpoint = isShopProduct && item.shopId != null
          ? '/api/v1/shops/${item.shopId}/products'
          : '/api/v1/listings';

      final createRes = await _api.post(
        endpoint,
        body: {
          'categoryId': categoryId,
          if (subcategoryId != null) 'subcategoryId': subcategoryId,
          'title': item.title,
          'description': item.description,
          'price': item.pricePkr,
          'condition': backendCondition,
          'province': item.province,
          'district': item.district,
          'area': item.area,
          if (!isShopProduct) 'isNegotiable': item.isNegotiable,
          if (item.brand != null && item.brand!.isNotEmpty) 'brand': item.brand,
          if (item.sellerPhone.isNotEmpty) 'contactPhone': item.sellerPhone,
          if (!isShopProduct && (item.whatsappPhone ?? '').isNotEmpty)
            'whatsappPhone': item.whatsappPhone,
          if (!isShopProduct) 'sameAsContactWhatsapp': item.sameAsContactWhatsapp,
          if (!isShopProduct) 'chatOnly': item.chatOnly,
          if (!isShopProduct) 'hidePhone': item.hidePhone,
          if (!isShopProduct && item.latitude != null) 'latitude': item.latitude,
          if (!isShopProduct && item.longitude != null) 'longitude': item.longitude,
          if (!isShopProduct) 'listingLanguage': item.listingLanguage,
          if (!isShopProduct && item.titleUr != null) 'titleUr': item.titleUr,
          if (!isShopProduct && item.descriptionUr != null)
            'descriptionUr': item.descriptionUr,
          if (!isShopProduct && item.videoDurationSeconds != null)
            'videoDurationSeconds': item.videoDurationSeconds,
          if (!isShopProduct &&
              preuploadedImages != null &&
              preuploadedImages.isNotEmpty)
            'preuploadedImages': [
              for (final img in preuploadedImages)
                {'url': img.url, 'publicId': img.publicId},
            ],
          if (!isShopProduct &&
              item.videoUrl != null &&
              item.videoUrl!.startsWith('http')) ...{
            'videoUrl': item.videoUrl,
            if (preuploadedVideoPublicId != null &&
                preuploadedVideoPublicId.isNotEmpty)
              'videoPublicId': preuploadedVideoPublicId,
          },
          if (item.attributes.isNotEmpty)
            'attributes': _backendAttributes(item.attributes),
        },
      );
      if (!createRes.ok || createRes.data is! Map<String, dynamic>) {
        return createRes.message ??
            'Failed to submit ad to server (${createRes.statusCode}).';
      }
      final dataMap = createRes.data as Map<String, dynamic>;
      final remoteId =
          (dataMap['id'] as String?) ??
          ((dataMap['product'] as Map<String, dynamic>?)?['id'] as String?);
      if (remoteId == null || remoteId.isEmpty) {
        return 'Server did not return listing ID.';
      }

      isCreated = true;
      final created = item.copyWith(
        id: remoteId,
        status: isShopProduct
            ? null
            : switch (dataMap['status']) {
                'PENDING' => PostStatus.pendingApproval,
                'PENDING_PAYMENT' => PostStatus.pendingPayment,
                'APPROVED' => PostStatus.active,
                _ => null,
              },
      );
      onCreated?.call(created);

      // Replace temporary local ID with backend UUID so sync never duplicates.
      _listings = [
        for (final entry in _listings)
          if (entry.id == item.id)
            entry.copyWith(id: remoteId, status: created.status)
          else if (entry.id != remoteId)
            entry,
      ];
      _persistCustomListings();
      notifyListeners();

      final localVideoPath = item.videoUrl?.trim() ?? '';
      final hasLocalVideo = localVideoPath.isNotEmpty &&
          !localVideoPath.startsWith('http://') &&
          !localVideoPath.startsWith('https://') &&
          !localVideoPath.startsWith('assets/');

      // Wait for video uploads so the post doesn't appear without its video,
      // while image-only posts still finish uploading in the background.
      if (hasLocalVideo) {
        await _uploadListingMediaInBackground(
          item: item,
          remoteId: remoteId,
          onMediaUploadFailed: onMediaUploadFailed,
        );
      } else {
        unawaited(
          _uploadListingMediaInBackground(
            item: item,
            remoteId: remoteId,
            onMediaUploadFailed: onMediaUploadFailed,
          ),
        );
      }
      return null;
    } catch (e) {
      if (!isCreated) return 'Could not reach server: $e';
      // The ad itself is saved on the server; only its media is missing.
      mediaFailed = true;
    }
    if (mediaFailed) {
      onMediaUploadFailed?.call();
      _addMediaFailedNotification(item.title);
      notifyListeners();
    }
    return null;
  }

  Future<void> _uploadListingMediaInBackground({
    required ListingItem item,
    required String remoteId,
    void Function()? onMediaUploadFailed,
  }) async {
    var mediaFailed = false;
    try {
      // 3. Upload real local photos to Cloudinary via backend multipart route
      final localImages = item.images
          .where((p) =>
              p.isNotEmpty &&
              !p.startsWith('http://') &&
              !p.startsWith('https://') &&
              !p.startsWith('assets/'))
          .toList();
      if (localImages.isNotEmpty) {
        final uploadRes = await _api.uploadFiles(
          '/api/v1/listings/$remoteId/images',
          fieldName: 'images',
          filePaths: localImages,
          fields: const {'mainIndex': '0'},
        );
        if (!uploadRes.ok) mediaFailed = true;
        if (uploadRes.ok && uploadRes.data != null) {
          final uploadedUrls = <String>[];
          final rawData = uploadRes.data;
          final list = rawData is List
              ? rawData
              : (rawData is Map<String, dynamic>
                  ? (rawData['images'] as List<dynamic>? ??
                      rawData['items'] as List<dynamic>? ??
                      const [])
                  : const []);
          for (final img in list) {
            if (img is String && img.startsWith('http')) {
              uploadedUrls.add(img);
            } else if (img is Map<String, dynamic>) {
              final url = (img['imageUrl'] as String?) ??
                  (img['url'] as String?) ??
                  '';
              if (url.startsWith('http')) uploadedUrls.add(url);
            }
          }
          if (uploadedUrls.isNotEmpty) {
            _listings = [
              for (final entry in _listings)
                if (entry.id == remoteId)
                  entry.copyWith(images: uploadedUrls)
                else
                  entry,
            ];
            _persistCustomListings();
            notifyListeners();
          }
        }
      }

      // 4. Upload real local product video to Cloudinary via backend multipart route
      final videoPath = item.videoUrl?.trim() ?? '';
      if (videoPath.isNotEmpty &&
          !videoPath.startsWith('http://') &&
          !videoPath.startsWith('https://') &&
          !videoPath.startsWith('assets/')) {
        final videoRes = await _api.uploadFiles(
          '/api/v1/listings/$remoteId/video',
          fieldName: 'video',
          filePaths: [videoPath],
          fields: {
            if (item.videoDurationSeconds != null)
              'durationSeconds': '${item.videoDurationSeconds}',
          },
        );
        if (!videoRes.ok) {
          mediaFailed = true;
        } else if (videoRes.data is Map<String, dynamic>) {
          final remoteVideoUrl =
              (videoRes.data as Map<String, dynamic>)['videoUrl'] as String?;
          if (remoteVideoUrl != null && remoteVideoUrl.startsWith('http')) {
            _listings = [
              for (final entry in _listings)
                if (entry.id == remoteId)
                  entry.copyWith(videoUrl: remoteVideoUrl)
                else
                  entry,
            ];
            _persistCustomListings();
            notifyListeners();
          }
        }
      }
    } catch (_) {
      mediaFailed = true;
    }
    if (mediaFailed) {
      onMediaUploadFailed?.call();
      _addMediaFailedNotification(item.title);
      notifyListeners();
    }
  }

  void _addMediaFailedNotification(String title) {
    _notifications = [
      AppNotification(
        id: 'n_media_${DateTime.now().millisecondsSinceEpoch}',
        title: 'Photos or video not uploaded',
        body:
            'Some media for "$title" could not be uploaded, so buyers will not see it. Edit the ad and add it again.',
        time: 'Just now',
        kind: NotificationKind.rejected,
        isUnread: true,
      ),
      ..._notifications,
    ];
  }

  /// Finds the server's IDs for a category and subcategory name.
  Future<({String? id, String? subcategoryId, String? error})>
      _resolveCategory(
    String category,
    String? subcategory, {
    bool fallBackToOther = true,
  }) async {
    final res = await _api.get('/api/v1/categories');
    final data = res.data;
    final raw = (data is List
            ? data
            : (data is Map<String, dynamic>
                ? (data['categories'] as List? ??
                    data['items'] as List? ??
                    const [])
                : const []))
        .whereType<Map<String, dynamic>>()
        .toList();
    if (!res.ok || raw.isEmpty) {
      return (id: null, subcategoryId: null, error: res.message);
    }
    final name = category.trim().toLowerCase();
    var matches = [
      for (final slug in MarketplaceCategories.serverSlugsFor(category))
        ...raw.where((c) => c['slug'] == slug),
    ];
    if (matches.isEmpty) {
      // Categories added later in the admin panel are matched by name.
      matches = raw
          .where((c) => (c['name'] as String?)?.toLowerCase() == name)
          .toList();
    }
    if (matches.isEmpty) {
      if (!fallBackToOther) {
        return (
          id: null,
          subcategoryId: null,
          error: 'This category is not available right now.',
        );
      }
      matches = raw.where((c) => c['slug'] == 'other').toList();
      if (matches.isEmpty) matches = [raw.first];
    }
    final subName = _subcategoryKey(subcategory);
    for (final c in matches) {
      for (final sub in (c['subcategories'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()) {
        if ((sub['name'] as String?)?.toLowerCase() == subName) {
          return (
            id: c['id'] as String?,
            subcategoryId: sub['id'] as String?,
            error: null,
          );
        }
      }
    }
    return (
      id: matches.first['id'] as String?,
      subcategoryId: null,
      error: null,
    );
  }

  /// "Other" and no subcategory mean the same: the server saves neither.
  static String _subcategoryKey(String? subcategory) {
    final key = (subcategory ?? '').trim().toLowerCase();
    return key.isEmpty ? 'other' : key;
  }

  static String _backendCondition(String condition) =>
      switch (condition.trim().toLowerCase().replaceAll('_', ' ')) {
        'new' => 'NEW',
        'like new' => 'LIKE_NEW',
        'for parts' => 'FOR_PARTS',
        _ => 'USED',
      };

  static List<Map<String, String>> _backendAttributes(
    Map<String, String> attributes,
  ) =>
      [
        for (final e in attributes.entries)
          if (e.key.trim().isNotEmpty && e.value.trim().isNotEmpty)
            {'key': e.key.trim(), 'value': e.value.trim()},
      ];

  static bool _isRemoteUrl(String path) =>
      path.startsWith('http://') || path.startsWith('https://');

  static bool _isLocalFile(String path) =>
      path.isNotEmpty && !_isRemoteUrl(path) && !path.startsWith('assets/');

  /// Saves an edited ad or shop product on the server, then its photos and
  /// video. The local copy changes only after the server accepts the edit.
  Future<BackendActionResult> _saveEditToBackend({
    required ListingItem original,
    required ListingItem edited,
    required Map<String, dynamic> body,
    required List<String>? images,
    required String? videoPath,
    required bool clearVideo,
  }) async {
    final id = original.id;
    if (!_serverIdPattern.hasMatch(id)) {
      return const BackendActionResult(
        success: false,
        errorKey:
            'This ad was never sent to the server. Please delete it and post it again.',
      );
    }
    if (MarketplaceCategories.normalizeCategory(edited.category) !=
            MarketplaceCategories.normalizeCategory(original.category) ||
        _subcategoryKey(edited.subcategory) !=
            _subcategoryKey(original.subcategory)) {
      final category = await _resolveCategory(
        edited.category,
        edited.subcategory,
        fallBackToOther: false,
      );
      if (category.id == null) {
        return BackendActionResult(
          success: false,
          errorKey:
              category.error ?? 'Could not load marketplace categories.',
        );
      }
      body['categoryId'] = category.id;
      body['subcategoryId'] = category.subcategoryId;
    }

    final res = await _api.patch(
      original.isShopOnly
          ? '/api/v1/shops/${original.shopId}/products/$id'
          : '/api/v1/listings/$id',
      body: body,
    );
    if (!res.ok || res.data is! Map<String, dynamic>) {
      return BackendActionResult(
        success: false,
        errorKey: res.message ?? 'Could not save your changes.',
      );
    }
    final data = res.data as Map<String, dynamic>;
    final serverItem = data['product'] as Map<String, dynamic>? ?? data;

    var mediaFailed = false;
    var photos = _photosFromJson(serverItem['images']);
    if (images != null) {
      final synced = await _syncEditedPhotos(id, original.images, images, photos);
      photos = synced.photos;
      mediaFailed = !synced.ok;
    }

    var videoUrl = serverItem['videoUrl'] as String?;
    if (clearVideo && videoUrl != null) {
      final del = await _api.delete('/api/v1/listings/$id/video');
      if (del.ok) {
        videoUrl = null;
      } else {
        mediaFailed = true;
      }
    } else if (!clearVideo && videoPath != null && _isLocalFile(videoPath)) {
      final up = await _api.uploadFiles(
        '/api/v1/listings/$id/video',
        fieldName: 'video',
        filePaths: [videoPath],
        fields: {
          if (edited.videoDurationSeconds != null)
            'durationSeconds': '${edited.videoDurationSeconds}',
        },
      );
      if (up.ok && up.data is Map<String, dynamic>) {
        videoUrl = (up.data as Map<String, dynamic>)['videoUrl'] as String?;
      } else {
        mediaFailed = true;
      }
    }

    var saved = edited.copyWith(
      images: [for (final p in photos) p.url],
      videoUrl: videoUrl,
      clearVideo: videoUrl == null,
    );
    if (!original.isShopOnly) {
      // Content edits can send the ad back for review, so read its new status.
      final latest = await _api.get('/api/v1/listings/$id');
      saved = latest.ok && latest.data is Map<String, dynamic>
          ? _listingFromBackendJson(latest.data as Map<String, dynamic>)
              .copyWith(ownerId: original.ownerId)
          : saved.copyWith(
              status: _listingFromBackendJson(serverItem).status,
            );
    }
    _listings = [for (final e in _listings) e.id == id ? saved : e];
    if (mediaFailed) _addMediaFailedNotification(saved.title);
    _persistCustomListings();
    notifyListeners();
    return BackendActionResult(success: true, mediaUploadFailed: mediaFailed);
  }

  static List<({String id, String url})> _photosFromJson(dynamic raw) => [
        if (raw is List)
          for (final img in raw.whereType<Map<String, dynamic>>())
            if (img['id'] is String && img['url'] is String)
              (id: img['id'] as String, url: img['url'] as String),
      ];

  /// Makes the server photos match [wanted]: adds new files, removes photos
  /// the seller took out of [before], and keeps the chosen order.
  Future<({List<({String id, String url})> photos, bool ok})>
      _syncEditedPhotos(
    String id,
    List<String> before,
    List<String> wanted,
    List<({String id, String url})> current,
  ) async {
    var ok = true;
    final newFiles = wanted.where(_isLocalFile).toList();
    var photos = [...current];
    var uploaded = <({String id, String url})>[];

    Future<void> removeDropped() async {
      final dropped = photos
          .where((p) => before.contains(p.url) && !wanted.contains(p.url))
          .toList();
      for (final photo in dropped) {
        final res = await _api.delete('/api/v1/listings/$id/images/${photo.id}');
        if (res.ok) {
          photos.remove(photo);
        } else {
          ok = false;
        }
      }
    }

    // Upload before deleting so a failed upload never leaves the ad empty,
    // unless the old photos have to go first to stay within the limit.
    final deleteFirst =
        photos.length + newFiles.length > BackendService.maxImagesPerPost;
    if (deleteFirst) await removeDropped();
    if (newFiles.isNotEmpty) {
      final res = await _api.uploadFiles(
        '/api/v1/listings/$id/images',
        fieldName: 'images',
        filePaths: newFiles,
      );
      uploaded = res.ok ? _photosFromJson(res.data) : [];
      if (!res.ok) return (photos: photos, ok: false);
      photos.addAll(uploaded);
    }
    if (!deleteFirst) await removeDropped();

    final pendingUploads = [...uploaded];
    final ordered = <({String id, String url})>[];
    for (final path in wanted) {
      final match = _isLocalFile(path)
          ? (pendingUploads.isEmpty ? null : pendingUploads.removeAt(0))
          : photos.where((p) => p.url == path).firstOrNull;
      if (match != null && !ordered.contains(match)) ordered.add(match);
    }
    ordered.addAll(photos.where((p) => !ordered.contains(p)));
    final orderChanged = [
      for (var i = 0; i < ordered.length; i++) ordered[i] != photos[i],
    ].contains(true);
    if (orderChanged) {
      final res = await _api.patch(
        '/api/v1/listings/$id/images/reorder',
        body: {
          'imageIds': [for (final p in ordered) p.id],
        },
      );
      if (res.ok) {
        photos = ordered;
      } else {
        ok = false;
      }
    }
    return (photos: photos, ok: ok);
  }

  ListingItem? byId(String id) =>
      _listings.where((e) => e.id == id).firstOrNull;

  String adReferenceIdFor(ListingItem item) {
    final compact = item.id.replaceAll(RegExp(r'[^a-zA-Z0-9]'), '');
    final suffix = compact.length >= 8
        ? compact.substring(compact.length - 8).toUpperCase()
        : compact.toUpperCase();
    return 'LM-AD-$suffix';
  }

  String buildAdPaymentWhatsAppUrl(ListingItem item) {
    final refId = adReferenceIdFor(item);
    final digits =
        (_ownerConfig.whatsappNumber ?? '').replaceAll(RegExp(r'[^0-9]'), '');
    final msg = Uri.encodeComponent(
      'Assalam-o-Alaikum, I want to pay Rs. $paidAdFeePkr for my Laki Market advertisement.\n'
      'Ad Reference ID: $refId\n'
      'Title: ${item.title}\n'
      'User: $_userName',
    );
    return 'https://wa.me/$digits?text=$msg';
  }

  bool _isDuplicateReceipt(String referenceCode, String receiptPath) {
    final normalizedRef = referenceCode.trim().toLowerCase();
    final normalizedPath = receiptPath.trim().toLowerCase();
    return _payments.any(
      (p) =>
          (normalizedRef.isNotEmpty &&
              p.referenceCode.trim().toLowerCase() == normalizedRef) ||
          (normalizedPath.isNotEmpty &&
              p.receiptPath.trim().toLowerCase() == normalizedPath),
    );
  }

  Future<String?> _uploadPaymentProofIfLocal(String rawPath) async {
    final trimmed = rawPath.trim();
    if (trimmed.isEmpty) return null;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    if (!BackendConfig.isApiEnabled) return null;
    final res = await _api.uploadFiles(
      '/api/v1/payments/upload-proof',
      fieldName: 'proof',
      filePaths: [trimmed],
    );
    if (res.ok && res.data is Map<String, dynamic>) {
      final url = (res.data as Map<String, dynamic>)['url'] as String?;
      if (url != null && url.isNotEmpty) return url;
    }
    return null;
  }

  Future<void> _submitAdReceiptRemote({
    required String listingId,
    required String referenceCode,
    required String receiptPath,
  }) async {
    final proofUrl = await _uploadPaymentProofIfLocal(receiptPath);
    await _api.post(
      '/api/v1/payments/ad-receipt',
      body: {
        'listingId': listingId,
        if (referenceCode.trim().length >= 3)
          'referenceCode': referenceCode.trim(),
        if (proofUrl != null && proofUrl.isNotEmpty) 'proofUrl': proofUrl,
      },
    );
  }

  /// Returns an error message, or null once the server has the payment.
  Future<String?> _submitShopRenewalRemote({
    required String referenceCode,
    required String receiptPath,
  }) async {
    final proofUrl = await _uploadPaymentProofIfLocal(receiptPath);
    if (receiptPath.trim().isNotEmpty && proofUrl == null) {
      return 'Could not upload your payment screenshot. Please try again.';
    }
    final res = await _api.post(
      '/api/v1/shops/me/renew',
      body: {
        if (referenceCode.trim().length >= 3)
          'referenceCode': referenceCode.trim(),
        if (proofUrl != null) 'proofUrl': proofUrl,
      },
    );
    return res.ok ? null : res.message ?? 'Could not submit your payment.';
  }

  BackendActionResult submitAdPaymentReceipt({
    required String listingId,
    String referenceCode = '',
    String receiptPath = '',
  }) {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    final item = _listings.where((e) => e.id == listingId).firstOrNull;
    if (item == null) {
      return const BackendActionResult(success: false, errorKey: 'not_found');
    }
    if (item.effectiveOwnerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    if (item.status != PostStatus.pendingPayment) {
      return const BackendActionResult(
        success: false,
        errorKey: 'payment_not_required',
      );
    }
    final hasRef = referenceCode.trim().length >= 3;
    final hasReceipt = receiptPath.trim().isNotEmpty;
    if (!hasRef && !hasReceipt) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_receipt',
      );
    }
    if (_isDuplicateReceipt(referenceCode, receiptPath)) {
      return const BackendActionResult(
        success: false,
        errorKey: 'duplicate_receipt',
      );
    }
    final alreadyPending = _payments.any(
      (p) =>
          p.targetId == listingId &&
          p.purpose == PaymentPurposeType.paidAd &&
          p.status == PaymentVerificationStatus.pending,
    );
    if (alreadyPending) {
      return const BackendActionResult(
        success: false,
        errorKey: 'payment_already_pending',
      );
    }

    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final tx = PaymentTransactionRecord(
      id: 'pay_$nowMs',
      userId: _userId,
      purpose: PaymentPurposeType.paidAd,
      targetId: listingId,
      targetTitle: item.title,
      amountPkr: paidAdFeePkr,
      referenceCode: referenceCode.trim(),
      receiptPath: receiptPath.trim(),
      status: PaymentVerificationStatus.pending,
      createdAtMs: nowMs,
    );
    if (BackendConfig.isApiEnabled) {
      unawaited(
        _submitAdReceiptRemote(
          listingId: listingId,
          referenceCode: referenceCode,
          receiptPath: receiptPath,
        ),
      );
    }
    _payments = [tx, ..._payments];
    unawaited(_backend.savePayments(_payments));
    _notifications = [
      AppNotification(
        id: 'n_rec_$nowMs',
        title: 'Receipt Submitted',
        body:
            'Your Rs. $paidAdFeePkr receipt (${tx.referenceCode}) for "${item.title}" is pending admin approval.',
        time: 'Just now',
        kind: NotificationKind.payment,
        isUnread: true,
      ),
      ..._notifications,
    ];
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  void _persistCustomListings() {
    _localChanges++;
    final custom = _listings
        .where((e) => e.id.startsWith('post_') || e.id.startsWith('shop_prod_'))
        .toList();
    unawaited(_backend.saveCustomListings(custom));
  }

  BackendActionResult markPaymentSubmitted(String id) {
    final item = _listings.where((e) => e.id == id).firstOrNull;
    if (item == null) {
      return const BackendActionResult(success: false, errorKey: 'not_found');
    }
    final auth = _backend.verifyOwnership(
      item: item,
      isLoggedIn: _isLoggedIn,
      currentUserId: _userId,
    );
    if (!auth.success) return auth;
    _listings = _listings
        .map(
          (e) => e.id == id ? e.copyWith(status: PostStatus.pendingApproval) : e,
        )
        .toList();
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> markAsSold(String id) =>
      _changeOwnPost(id, action: 'sold', status: PostStatus.sold);

  Future<BackendActionResult> deactivatePost(String id, String reason) =>
      _changeOwnPost(
        id,
        action: 'deactivate',
        status: PostStatus.deactivated,
        body: {'reason': reason},
      );

  Future<BackendActionResult> resumePost(String id) =>
      _changeOwnPost(id, action: 'resume', status: PostStatus.active);

  static const _noConnection =
      'No internet connection. Please check it and try again.';

  /// Changes an ad on the server first and then shows what the server saved.
  /// [status] is used for ads that are only on this phone.
  Future<BackendActionResult> _changeOwnPost(
    String id, {
    required String action,
    required PostStatus status,
    Map<String, dynamic>? body,
  }) async {
    final item = listingById(id);
    if (item == null) {
      return const BackendActionResult(success: false, errorKey: 'not_found');
    }
    final auth = _backend.verifyOwnership(
      item: item,
      isLoggedIn: _isLoggedIn,
      currentUserId: _userId,
    );
    if (!auth.success) return auth;
    var updated = item.copyWith(status: status);
    if (BackendConfig.isApiEnabled && _isOnServer(id)) {
      final res = await _api.patch('/api/v1/listings/$id/$action', body: body);
      _localChanges++;
      if (!res.ok || res.data is! Map<String, dynamic>) {
        // The ad may have changed meanwhile, for example by an admin.
        unawaited(refreshListings());
        return BackendActionResult(
          success: false,
          errorKey: res.statusCode == 0
              ? _noConnection
              : (res.message ?? 'Please try again.'),
        );
      }
      updated = _listingFromBackendJson(res.data as Map<String, dynamic>)
          .copyWith(ownerId: _userId);
    }
    _listings = [for (final e in _listings) e.id == id ? updated : e];
    _persistCustomListings();
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  // ---------------------------------------------------------------------------
  // Admin-managed Promotional Banners (no hardcoded Flutter banners)
  // ---------------------------------------------------------------------------

  List<PromotionalBanner> get activeBanners {
    final list = _banners.where((b) => b.isCurrentlyActive).toList()
      ..sort((a, b) => a.displayOrder.compareTo(b.displayOrder));
    return List.unmodifiable(list);
  }

  List<PromotionalBanner> get allBanners => List.unmodifiable(_banners);

  void setBannersFromBackend(List<PromotionalBanner> banners) {
    _banners = List<PromotionalBanner>.from(banners);
    unawaited(_backend.saveBanners(_banners));
    notifyListeners();
  }

  BackendActionResult adminUpsertBanner({
    required PromotionalBanner banner,
    required bool isAuthorizedAdmin,
  }) {
    if (!isAuthorizedAdmin) {
      return const BackendActionResult(success: false, errorKey: 'unauthorized');
    }
    final idx = _banners.indexWhere((b) => b.id == banner.id);
    if (idx >= 0) {
      _banners[idx] = banner;
    } else {
      _banners = [..._banners, banner];
    }
    unawaited(_backend.saveBanners(_banners));
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  BackendActionResult adminDeleteBanner({
    required String bannerId,
    required bool isAuthorizedAdmin,
  }) {
    if (!isAuthorizedAdmin) {
      return const BackendActionResult(success: false, errorKey: 'unauthorized');
    }
    _banners = _banners.where((b) => b.id != bannerId).toList();
    unawaited(_backend.saveBanners(_banners));
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> updatePost({
    required String id,
    required String title,
    required int pricePkr,
    required String description,
    String? category,
    String? subcategory,
    String? province,
    String? district,
    String? area,
    String? phone,
    String? whatsappPhone,
    bool? sameAsContactWhatsapp,
    double? latitude,
    double? longitude,
    String? listingLanguage,
    String? titleUr,
    String? descriptionUr,
    bool? isNegotiable,
    List<String>? images,
    String? videoUrl,
    String? videoThumbnailPath,
    int? videoDurationSeconds,
    bool clearVideo = false,
    int? announcementColor,
    bool? chatOnly,
    bool? hidePhone,
    Map<String, String>? attributes,
  }) async {
    if (videoDurationSeconds != null &&
        videoDurationSeconds > BackendService.maxVideoDuration.inSeconds) {
      return const BackendActionResult(
        success: false,
        errorKey: 'video_too_long',
      );
    }
    final item = _listings.where((e) => e.id == id).firstOrNull;
    if (item == null) {
      return const BackendActionResult(success: false, errorKey: 'not_found');
    }
    final auth = _backend.verifyOwnership(
      item: item,
      isLoggedIn: _isLoggedIn,
      currentUserId: _userId,
    );
    if (!auth.success) return auth;
    final isAnnouncement = item.category == 'Announcement';
    if (title.trim().isEmpty ||
        (!isAnnouncement && item.category != 'Jobs' && pricePkr <= 0) ||
        description.trim().isEmpty) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_post_fields',
      );
    }
    final nextImages = images
        ?.where((p) => _isRemoteUrl(p) || BackendService.isSupportedImagePath(p))
        .take(BackendService.maxImagesPerPost)
        .toList();
    final nextVideo = clearVideo
        ? null
        : (videoUrl != null && BackendService.isSupportedVideoPath(videoUrl)
            ? videoUrl.trim()
            : item.videoUrl);
    if (!isAnnouncement &&
        nextImages != null &&
        nextImages.isEmpty &&
        nextVideo == null) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_post_images',
      );
    }
    final categoryChanged = category != null &&
        MarketplaceCategories.normalizeCategory(category) !=
            MarketplaceCategories.normalizeCategory(item.category);
    // The edit form does not show every saved detail, so keep the ones it
    // left out unless the ad moved to another category.
    final nextAttributes = {
      if (!categoryChanged) ...item.attributes,
      ...?attributes,
    };
    final edited = item.copyWith(
      title: title.trim(),
      pricePkr: pricePkr,
      category: category?.trim().isNotEmpty == true
          ? category!.trim()
          : item.category,
      subcategory: subcategory?.trim().isNotEmpty == true
          ? subcategory!.trim()
          : item.subcategory,
      description: description.trim(),
      province: province?.trim().isNotEmpty == true
          ? province!.trim()
          : item.province,
      district: district?.trim().isNotEmpty == true
          ? district!.trim()
          : item.district,
      area: area?.trim().isNotEmpty == true ? area!.trim() : item.area,
      sellerPhone: phone?.trim().isNotEmpty == true
          ? phone!.trim()
          : item.sellerPhone,
      whatsappPhone: (sameAsContactWhatsapp ?? item.sameAsContactWhatsapp)
          ? (phone?.trim().isNotEmpty == true
              ? phone!.trim()
              : item.sellerPhone)
          : (whatsappPhone?.trim().isNotEmpty == true
              ? whatsappPhone!.trim()
              : item.whatsappPhone),
      sameAsContactWhatsapp:
          sameAsContactWhatsapp ?? item.sameAsContactWhatsapp,
      latitude: latitude ?? item.latitude,
      longitude: longitude ?? item.longitude,
      listingLanguage: listingLanguage ?? item.listingLanguage,
      titleUr: titleUr?.trim().isEmpty == true
          ? null
          : (titleUr?.trim() ?? item.titleUr),
      descriptionUr: descriptionUr?.trim().isEmpty == true
          ? null
          : (descriptionUr?.trim() ?? item.descriptionUr),
      videoDurationSeconds:
          videoDurationSeconds ?? item.videoDurationSeconds,
      isNegotiable: isNegotiable ?? item.isNegotiable,
      images: nextImages,
      videoUrl: nextVideo,
      videoThumbnailPath: videoThumbnailPath ?? item.videoThumbnailPath,
      clearVideo: clearVideo,
      announcementColor: announcementColor ?? item.announcementColor,
      chatOnly: chatOnly ?? item.chatOnly,
      hidePhone: hidePhone ?? item.hidePhone,
      attributes: nextAttributes,
    );
    if (BackendConfig.isApiEnabled) {
      return _saveEditToBackend(
        original: item,
        edited: edited,
        body: {
          'title': edited.title,
          'description': edited.description,
          'price': edited.pricePkr,
          'province': edited.province,
          'district': edited.district,
          'area': edited.area,
          'isNegotiable': edited.isNegotiable,
          if (edited.sellerPhone.isNotEmpty) 'contactPhone': edited.sellerPhone,
          if ((edited.whatsappPhone ?? '').isNotEmpty)
            'whatsappPhone': edited.whatsappPhone,
          'sameAsContactWhatsapp': edited.sameAsContactWhatsapp,
          'chatOnly': edited.chatOnly,
          'hidePhone': edited.hidePhone,
          if (edited.latitude != null) 'latitude': edited.latitude,
          if (edited.longitude != null) 'longitude': edited.longitude,
          'listingLanguage': edited.listingLanguage,
          'titleUr': titleUr?.trim().isNotEmpty == true ? titleUr!.trim() : null,
          'descriptionUr': descriptionUr?.trim().isNotEmpty == true
              ? descriptionUr!.trim()
              : null,
          if (clearVideo)
            'videoDurationSeconds': null
          else if (edited.videoDurationSeconds != null)
            'videoDurationSeconds': edited.videoDurationSeconds,
          'attributes': _backendAttributes(nextAttributes),
        },
        images: nextImages,
        videoPath: nextVideo,
        clearVideo: clearVideo,
      );
    }
    _listings = [for (final e in _listings) e.id == id ? edited : e];
    _persistCustomListings();
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> deletePost(String id) async {
    final item = listingById(id);
    if (item == null) {
      return const BackendActionResult(success: false, errorKey: 'not_found');
    }
    final auth = _backend.verifyOwnership(
      item: item,
      isLoggedIn: _isLoggedIn,
      currentUserId: _userId,
    );
    if (!auth.success) return auth;
    if (BackendConfig.isApiEnabled && _isOnServer(id)) {
      final res = await _api.delete(
        item.isShopOnly && (item.shopId ?? '').isNotEmpty
            ? '/api/v1/shops/${item.shopId}/products/$id'
            : '/api/v1/listings/$id',
      );
      if (!res.ok && res.statusCode != 404) {
        return BackendActionResult(
          success: false,
          errorKey: res.statusCode == 0
              ? _noConnection
              : (res.message ?? 'Please try again.'),
        );
      }
    }
    _listings = _listings.where((e) => e.id != id).toList();
    _savedIds.remove(id);
    _recentlyViewedIds.remove(id);
    _persistCustomListings();
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<void> blockUser({
    required String userId,
    required String userName,
  }) async {
    if (userId.isEmpty) return;
    _blockedUsers = {..._blockedUsers, userId: userName};
    await _backend.saveBlockedUsers(_blockedUsers);
    notifyListeners();
    if (BackendConfig.isApiEnabled && _serverIdPattern.hasMatch(userId)) {
      await _api.post('/api/v1/reports/blocks', body: {'userId': userId});
    }
  }

  Future<void> unblockUser(String userId) async {
    final next = Map<String, String>.from(_blockedUsers);
    next.remove(userId);
    _blockedUsers = next;
    await _backend.saveBlockedUsers(_blockedUsers);
    notifyListeners();
    if (BackendConfig.isApiEnabled && _serverIdPattern.hasMatch(userId)) {
      await _api.delete('/api/v1/reports/blocks/$userId');
    }
  }

  Future<BackendActionResult> submitReport({
    required String reportedUserId,
    required String reportedUserName,
    required ReportReason reason,
    required String details,
    required String threadId,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'login_required',
      );
    }
    final report = UserReport(
      id: 'rep_${DateTime.now().millisecondsSinceEpoch}',
      reporterId: _userId,
      reportedUserId: reportedUserId,
      reportedUserName: reportedUserName,
      reason: reason,
      details: details.trim(),
      threadId: threadId,
      createdAtIso: DateTime.now().toIso8601String(),
    );
    _reports = [report, ..._reports];
    await _backend.saveReports(_reports);
    if (BackendConfig.isApiEnabled) {
      final mappedReason = switch (reason) {
        ReportReason.spam => 'SPAM',
        ReportReason.fraud => 'FRAUD',
        ReportReason.harassment => 'HARASSMENT',
        ReportReason.fakeListing => 'FAKE_LISTING',
        ReportReason.inappropriateContent => 'INAPPROPRIATE_CONTENT',
        ReportReason.other => 'OTHER',
      };
      if (threadId.startsWith('listing:')) {
        unawaited(
          _api.post(
            '/api/v1/reports/listings',
            body: {
              'listingId': threadId.substring('listing:'.length),
              'reason': mappedReason,
              'details': details.trim(),
            },
          ),
        );
      } else {
        unawaited(
          _api.post(
            '/api/v1/reports/users',
            body: {
              'reportedUserId': reportedUserId,
              'reason': mappedReason,
              'details': details.trim(),
            },
          ),
        );
      }
    }
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> sendMessage(String threadId, String text) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'login_required',
      );
    }
    final trimmed = text.trim();
    if (trimmed.isEmpty) {
      return const BackendActionResult(success: false, errorKey: 'empty_message');
    }
    final target = _chats.where((t) => t.id == threadId).firstOrNull;
    if (target == null) {
      return const BackendActionResult(success: false, errorKey: 'not_found');
    }
    if (_blockedUsers.containsKey(target.effectivePeerId)) {
      return const BackendActionResult(
        success: false,
        errorKey: 'user_is_blocked',
      );
    }
    final localId = 'local_${DateTime.now().microsecondsSinceEpoch}';
    _updateChat(
      threadId,
      (t) => t.copyWith(
        lastMessage: trimmed,
        time: 'Now',
        messages: [
          ...t.messages,
          ChatMessage(id: localId, text: trimmed, time: 'Now', isMe: true),
        ],
      ),
    );
    notifyListeners();
    if (!BackendConfig.isApiEnabled) {
      return const BackendActionResult(success: true);
    }

    var conversationId = target.conversationId;
    ApiResponse res;
    if (conversationId.isEmpty) {
      res = await _api.post(
        '/api/v1/conversations',
        body: {'listingId': target.listing.id},
      );
      if (res.ok && res.data is Map<String, dynamic>) {
        conversationId =
            ((res.data as Map<String, dynamic>)['id'] as String?) ?? '';
        _updateChat(
          threadId,
          (t) => t.copyWith(conversationId: conversationId),
        );
      }
    } else {
      res = const ApiResponse(ok: true, statusCode: 200);
    }
    if (conversationId.isNotEmpty) {
      res = await _api.post(
        '/api/v1/conversations/$conversationId/messages',
        body: {'body': trimmed, 'clientMessageId': localId},
      );
    }
    if (conversationId.isEmpty ||
        !res.ok ||
        res.data is! Map<String, dynamic>) {
      _updateChat(threadId, (t) {
        final remaining = t.messages.where((m) => m.id != localId).toList();
        return t.copyWith(
          lastMessage: remaining.lastOrNull?.text ?? '',
          messages: remaining,
        );
      });
      notifyListeners();
      return BackendActionResult(
        success: false,
        errorKey: res.statusCode == 0
            ? 'Message not sent. Please check your internet connection.'
            : (res.message ?? 'Message not sent. Please try again.'),
      );
    }
    final sent = _chatMessageFromJson(
      res.data as Map<String, dynamic>,
      isMe: true,
    );
    _updateChat(
      threadId,
      (t) => t.copyWith(
        time: sent.time,
        messages: [
          for (final m in t.messages)
            if (m.id == localId) sent else if (m.id != sent.id) m,
        ],
      ),
    );
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  void _updateChat(String threadId, ChatThread Function(ChatThread) update) {
    _chats = [for (final t in _chats) t.id == threadId ? update(t) : t];
  }

  static String _chatTime(String? iso) {
    final at = DateTime.tryParse(iso ?? '')?.toLocal();
    if (at == null) return '';
    final now = DateTime.now();
    if (at.year != now.year || at.month != now.month || at.day != now.day) {
      return '${at.day}/${at.month}/${at.year}';
    }
    final hour = at.hour % 12 == 0 ? 12 : at.hour % 12;
    final minute = at.minute.toString().padLeft(2, '0');
    return '$hour:$minute ${at.hour < 12 ? 'AM' : 'PM'}';
  }

  static ChatMessage _chatMessageFromJson(
    Map<String, dynamic> j, {
    required bool isMe,
  }) =>
      ChatMessage(
        id: (j['id'] as String?) ?? '',
        text: (j['body'] as String?) ?? '',
        time: _chatTime(j['createdAt'] as String?),
        isMe: isMe,
      );

  Future<void>? _chatRefresh;

  /// IDs of the chats on screen, newest last. These need no message alert.
  final List<String> openChatIds = [];

  ChatThread? chatByConversationId(String conversationId) => chats
      .where((c) => c.conversationId == conversationId)
      .firstOrNull;

  /// Loads this account's conversations, so messages from other users appear.
  /// Calls made while a refresh is running wait for that refresh.
  Future<void> refreshChats() =>
      _chatRefresh ??= _loadChats().whenComplete(() => _chatRefresh = null);

  Future<void> _loadChats() async {
    if (!BackendConfig.isApiEnabled || !_isLoggedIn) return;
    final requestedFor = _userId;
    final res = await _api.get('/api/v1/conversations?limit=50');
    if (!res.ok ||
        res.data is! Map<String, dynamic> ||
        !_isLoggedIn ||
        _userId != requestedFor) {
      return;
    }
    final items =
        ((res.data as Map<String, dynamic>)['items'] as List<dynamic>? ??
                const [])
            .whereType<Map<String, dynamic>>();
    final merged = <ChatThread>[];
    for (final j in items) {
      final id = (j['id'] as String?) ?? '';
      final peer = j['peer'] as Map<String, dynamic>? ?? const {};
      final peerId = (peer['id'] as String?) ?? '';
      final listingJson = j['listing'] as Map<String, dynamic>? ?? const {};
      final listingId = (listingJson['id'] as String?) ?? '';
      final iAmBuyer = peerId == j['sellerId'];
      // Reuse the thread already open on this phone for the same chat.
      final existing = _chats
          .where(
            (t) =>
                t.conversationId == id ||
                (t.conversationId.isEmpty &&
                    iAmBuyer &&
                    t.listing.id == listingId),
          )
          .firstOrNull;
      final latest = j['latestMessage'] as Map<String, dynamic>?;
      if (id.isEmpty || (latest == null && existing == null)) continue;
      final peerName = ((peer['name'] as String?) ?? '').trim();
      final image = listingJson['primaryImage'] as String?;
      merged.add(
        ChatThread(
          id: existing?.id ?? id,
          conversationId: id,
          peerId: peerId,
          peerName: peerName.isEmpty ? 'User' : peerName,
          lastMessage:
              (latest?['body'] as String?) ?? existing?.lastMessage ?? '',
          time: _chatTime(latest?['createdAt'] as String?),
          unreadCount: (j['unreadCount'] as num?)?.toInt() ?? 0,
          messages: existing?.messages ?? const [],
          listing: byId(listingId) ??
              existing?.listing ??
              ListingItem(
                id: listingId,
                title: (listingJson['title'] as String?) ?? '',
                pricePkr: (listingJson['price'] as num?)?.toInt() ?? 0,
                category: 'Other',
                province: '',
                district: '',
                area: '',
                timeAgo: '',
                postedLabel: '',
                description: '',
                sellerName: iAmBuyer ? peerName : _userName,
                sellerPhone: '',
                sellerSince: '',
                images: [if (image != null) image],
                ownerId: iAmBuyer ? peerId : _userId,
                hidePhone: true,
              ),
        ),
      );
    }
    final mergedIds = merged.map((t) => t.id).toSet();
    _chats = [
      ...merged,
      ..._chats.where((t) => !mergedIds.contains(t.id)),
    ];
    notifyListeners();
  }

  /// Loads the newest messages of an open chat and marks them as read.
  Future<void> loadChatMessages(String threadId) async {
    final thread = _chats.where((t) => t.id == threadId).firstOrNull;
    if (!BackendConfig.isApiEnabled ||
        !_isLoggedIn ||
        thread == null ||
        thread.conversationId.isEmpty) {
      return;
    }
    final path = '/api/v1/conversations/${thread.conversationId}';
    final res = await _api.get('$path/messages?limit=100');
    if (!res.ok || res.data is! Map<String, dynamic>) return;
    final rows =
        ((res.data as Map<String, dynamic>)['items'] as List<dynamic>? ??
                const [])
            .whereType<Map<String, dynamic>>()
            .toList();
    final messages = [
      for (final m in rows.reversed)
        _chatMessageFromJson(m, isMe: m['senderId'] != thread.peerId),
    ];
    final ids = messages.map((m) => m.id).toSet();
    final hasUnread =
        rows.any((m) => m['senderId'] == thread.peerId && m['isRead'] != true);
    _updateChat(
      threadId,
      (t) => t.copyWith(
        lastMessage: messages.lastOrNull?.text,
        time: messages.lastOrNull?.time,
        unreadCount: 0,
        messages: [
          ...messages,
          // Keep messages sent while this request was running.
          ...t.messages.where(
            (m) =>
                !ids.contains(m.id) &&
                (m.id.startsWith('local_') ||
                    !thread.messages.any((old) => old.id == m.id)),
          ),
        ],
      ),
    );
    notifyListeners();
    if (hasUnread) await _api.patch('$path/read');
  }

  ChatThread openOrCreateChat(ListingItem listing) {
    final existing = _chats.where((c) => c.listing.id == listing.id).firstOrNull;
    if (existing != null) return existing;
    final thread = ChatThread(
      id: 'chat_${listing.id}',
      peerName: listing.sellerName,
      lastMessage: '',
      time: '',
      unreadCount: 0,
      listing: listing,
      peerId: listing.effectiveOwnerId,
      messages: const [],
    );
    _chats = [thread, ..._chats];
    notifyListeners();
    return thread;
  }

  void markAllNotificationsRead() {
    if (BackendConfig.isApiEnabled && _isLoggedIn) {
      for (final n in _notifications) {
        if (n.isUnread && _isOnServer(n.id)) {
          unawaited(_api.patch('/api/v1/notifications/${n.id}/read'));
        }
      }
    }
    _notifications =
        _notifications.map((n) => n.copyWith(isUnread: false)).toList();
    notifyListeners();
  }

  ListingItem _listingFromBackendJson(Map<String, dynamic> j) {
    final imagesRaw = (j['images'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map((img) => (img['url'] as String?) ?? '')
        .where((u) => u.isNotEmpty)
        .toList();
    final seller = j['seller'] as Map<String, dynamic>? ?? const {};
    final categoryObj = j['category'] as Map<String, dynamic>? ?? const {};
    final subcategoryObj = j['subcategory'] as Map<String, dynamic>? ?? const {};
    final statusStr = ((j['status'] as String?) ?? 'APPROVED').toUpperCase();
    final visStr = ((j['visibility'] as String?) ?? 'MARKETPLACE').toUpperCase();
    final createdStr = (j['createdAt'] as String?) ?? '';

    return ListingItem(
      id: (j['id'] as String?) ?? '',
      title: (j['title'] as String?) ?? '',
      titleUr: j['titleUr'] as String?,
      pricePkr: (j['price'] as num?)?.toInt() ?? 0,
      category: MarketplaceCategories.normalizeCategory(
        (categoryObj['name'] as String?) ?? 'Other',
      ),
      subcategory: subcategoryObj['name'] as String?,
      province: (j['province'] as String?) ?? 'Khyber Pakhtunkhwa',
      district: (j['district'] as String?) ?? 'Lakki Marwat',
      area: (j['area'] as String?) ?? '',
      timeAgo: createdStr.length >= 10 ? createdStr.substring(0, 10) : 'Recent',
      postedLabel: visStr == 'SHOP_ONLY' ? 'Shop Product' : 'Marketplace',
      description: (j['description'] as String?) ?? '',
      descriptionUr: j['descriptionUr'] as String?,
      sellerName: (seller['name'] as String?) ?? 'Seller',
      sellerPhone:
          (j['contactPhone'] as String?) ?? (seller['phone'] as String?) ?? '',
      whatsappPhone: j['whatsappPhone'] as String?,
      sellerSince: 'Member',
      images: imagesRaw,
      videoUrl: j['videoUrl'] as String?,
      ownerId: (_backendUserId != null &&
              (j['sellerId'] as String?) == _backendUserId)
          ? _userId
          : (j['sellerId'] as String?) ?? '',
      createdAtMs: _millisFrom(createdStr) ?? 0,
      isFeatured: j['isFeatured'] == true,
      isNegotiable: j['isNegotiable'] == true,
      condition: switch (j['condition']) {
        'NEW' => 'New',
        'LIKE_NEW' => 'Like New',
        'FOR_PARTS' => 'For Parts',
        _ => 'Used',
      },
      sameAsContactWhatsapp: j['sameAsContactWhatsapp'] != false,
      chatOnly: j['chatOnly'] == true,
      hidePhone: j['hidePhone'] == true,
      latitude: (j['latitude'] as num?)?.toDouble(),
      longitude: (j['longitude'] as num?)?.toDouble(),
      listingLanguage: (j['listingLanguage'] as String?) ?? 'en',
      videoDurationSeconds: (j['videoDurationSeconds'] as num?)?.toInt(),
      attributes: {
        for (final a in (j['attributes'] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>())
          '${a['key']}': '${a['value']}',
      },
      brand: j['brand'] as String?,
      shopId: j['shopId'] as String?,
      visibility: visStr == 'SHOP_ONLY'
          ? ListingVisibility.shopOnly
          : ListingVisibility.marketplace,
      status: switch (statusStr) {
        'PENDING' => PostStatus.pendingApproval,
        'PENDING_PAYMENT' => PostStatus.pendingPayment,
        'REJECTED' => PostStatus.rejected,
        'SOLD' => PostStatus.sold,
        'PAUSED' => PostStatus.paused,
        'DEACTIVATED' => PostStatus.deactivated,
        'EXPIRED' => PostStatus.expired,
        _ => PostStatus.active,
      },
      viewsCount: (j['viewsCount'] as num?)?.toInt() ?? 0,
      rejectionReason: j['rejectionReason'] as String?,
      rejectedByAdmin: j['rejectedByAdmin'] == true,
      pausedByAdmin: j['pausedByAdmin'] == true,
      deactivationReason: j['deactivationReason'] as String?,
    );
  }

  ShopModel _shopFromBackendJson(Map<String, dynamic> j) {
    final id = (j['id'] as String?) ?? '';
    final ownerId = (j['ownerId'] as String?) ?? '';
    final isMine = _backendUserId != null && ownerId == _backendUserId;
    // The shop's own fields do not include these; keep what is loaded.
    final known = shopById(id);
    return ShopModel(
      id: id,
      ownerId: isMine ? _userId : ownerId,
      ownerName: isMine
          ? _userName
          : ((j['owner'] as Map<String, dynamic>?)?['name'] as String?) ??
              (j['name'] as String?) ??
              'Shop Owner',
      name: (j['name'] as String?) ?? '',
      category: (j['category'] as String?) ?? 'Other',
      city: (j['city'] as String?) ?? '',
      address: j['address'] as String?,
      description: (j['description'] as String?) ?? '',
      contactNumber: (j['contactPhone'] as String?) ?? '',
      logoImage: (j['logoUrl'] as String?) ?? '',
      coverImage: (j['coverUrl'] as String?) ?? '',
      linkedListingIds: known?.linkedListingIds ?? const [],
      subscriptionHistory: known?.subscriptionHistory ?? const [],
      approvalStatus: switch (j['approvalStatus']) {
        'APPROVED' => ShopApprovalStatus.approved,
        'REJECTED' => ShopApprovalStatus.rejected,
        _ => ShopApprovalStatus.pending,
      },
      rejectionReason: j['rejectionReason'] as String?,
      subscriptionStatus: _subscriptionStatusFrom(j['subscriptionStatus']),
      subscriptionStartedAtMs: _millisFrom(j['subscriptionStartedAt']),
      subscriptionExpiresAtMs: _millisFrom(j['subscriptionExpiresAt']),
      isTemporarilyDeactivated: j['isTemporarilyDeactivated'] == true,
      isVerified: j['isVerified'] == true,
      verificationStatus: _verificationStatusFrom(j['verificationStatus']),
      verificationRejectionReason: j['verificationRejectionReason'] as String?,
      createdAtMs: _millisFrom(j['createdAt']) ?? 0,
    );
  }

  List<ListingItem> _initialListings() => <ListingItem>[];

  List<ChatThread> _initialChats() => <ChatThread>[];

  List<AppNotification> _initialNotifications() => <AppNotification>[];

  // ---------------------------------------------------------------------------
  // Shop Marketplace
  // ---------------------------------------------------------------------------

  List<ShopModel> searchShops({
    String query = '',
    String category = 'All',
    String city = '',
  }) {
    final q = query.trim().toLowerCase();
    final c = city.trim().toLowerCase();
    return publicShops.where((shop) {
      if (category != 'All' &&
          MarketplaceCategories.normalizeCategory(shop.category).toLowerCase() !=
              MarketplaceCategories.normalizeCategory(category).toLowerCase()) {
        return false;
      }
      if (c.isNotEmpty &&
          c != 'all' &&
          !shop.city.toLowerCase().contains(c)) {
        return false;
      }
      if (q.isNotEmpty) {
        final matchName = shop.name.toLowerCase().contains(q);
        final matchCategory = shop.category.toLowerCase().contains(q);
        final matchCity = shop.city.toLowerCase().contains(q);
        final matchProduct = shopProducts(shop.id).any(
          (p) =>
              p.title.toLowerCase().contains(q) ||
              p.category.toLowerCase().contains(q),
        );
        if (!matchName && !matchCategory && !matchCity && !matchProduct) {
          return false;
        }
      }
      return true;
    }).toList();
  }

  List<ListingItem> activeListingsForSeller(
    String sellerId, {
    String? sellerName,
  }) {
    final trimmedId = sellerId.trim().toLowerCase();
    final trimmedName = (sellerName ?? '').trim().toLowerCase();
    return _featuredFirst(_listings.where((item) {
      if (item.status != PostStatus.active) return false;
      if (item.isShopOnly) {
        if (!publicShops.any((s) => s.id == item.shopId)) return false;
      }
      final ownerMatch = trimmedId.isNotEmpty &&
          item.effectiveOwnerId.trim().toLowerCase() == trimmedId;
      final nameMatch = trimmedName.isNotEmpty &&
          item.sellerName.trim().toLowerCase() == trimmedName;
      return ownerMatch || nameMatch;
    }));
  }

  List<({ShopModel shop, ListingItem product})> searchShopProducts({
    String query = '',
    String category = 'All',
  }) {
    final q = query.trim().toLowerCase();
    final results = <({ShopModel shop, ListingItem product})>[];
    final seenIds = <String>{};
    final currentDistrict = _currentLocation.district.trim().toLowerCase();
    final currentArea = _currentLocation.area.trim().toLowerCase();

    for (final shop in publicShops) {
      if (category != 'All') {
        final targetNorm =
            MarketplaceCategories.normalizeCategory(category).toLowerCase();
        final shopNorm =
            MarketplaceCategories.normalizeCategory(shop.category).toLowerCase();
        final exactShopMatch =
            shop.category.trim().toLowerCase() == category.trim().toLowerCase();
        if (!exactShopMatch && shopNorm != targetNorm) {
          continue;
        }
      }
      for (final product in shopProducts(shop.id)) {
        final matches = q.isEmpty ||
            product.title.toLowerCase().contains(q) ||
            product.category.toLowerCase().contains(q) ||
            product.description.toLowerCase().contains(q);
        if (matches && seenIds.add(product.id)) {
          results.add((shop: shop, product: product));
        }
      }
    }

    if (!_currentLocation.isAllPakistan &&
        (currentArea.isNotEmpty || currentDistrict.isNotEmpty)) {
      int rank(({ShopModel shop, ListingItem product}) entry) {
        final pArea = entry.product.area.trim().toLowerCase();
        final sArea = (entry.shop.area ?? '').trim().toLowerCase();
        final pDist = entry.product.district.trim().toLowerCase();
        final sCity = entry.shop.city.trim().toLowerCase();
        if (currentArea.isNotEmpty &&
            (pArea.contains(currentArea) ||
                currentArea.contains(pArea) && pArea.isNotEmpty ||
                (sArea.isNotEmpty && sArea.contains(currentArea)))) {
          return 0; // 1st: Exact Area
        }
        if (currentDistrict.isNotEmpty &&
            (pDist.contains(currentDistrict) ||
                sCity.contains(currentDistrict))) {
          return 1; // 2nd: Same District / City
        }
        return 2; // 3rd: All Pakistan
      }

      results.sort((a, b) => rank(a).compareTo(rank(b)));
    }
    return results;
  }

  ShopModel? shopById(String shopId) =>
      _shops.where((s) => s.id == shopId).firstOrNull;

  List<ListingItem> shopProducts(String shopId) {
    final shop = shopById(shopId);
    if (shop == null) return const [];
    final idSet = shop.linkedListingIds.toSet();
    return _featuredFirst(
      _listings.where(
        (item) =>
            item.status == PostStatus.active &&
            !_blockedUsers.containsKey(item.effectiveOwnerId) &&
            ((item.isShopOnly && item.shopId == shopId) ||
                idSet.contains(item.id)),
      ),
    );
  }

  List<ChatThread> shopEnquiries(ShopModel shop) {
    final linked = shop.linkedListingIds.toSet();
    return chats
        .where(
          (c) =>
              c.listing.id == 'shop_${shop.id}' ||
              c.listing.shopId == shop.id ||
              linked.contains(c.listing.id),
        )
        .toList();
  }

  Future<BackendActionResult> createShop({
    required String name,
    required String category,
    required String city,
    String? address,
    required String description,
    required String contactNumber,
    String logoImage = '',
    String coverImage = '',
    String? paymentReferenceCode,
    String? paymentReceiptPath,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    if (myShop != null) {
      return const BackendActionResult(
        success: false,
        errorKey: 'already_has_shop',
      );
    }
    if (name.trim().isEmpty ||
        category.trim().isEmpty ||
        city.trim().isEmpty ||
        description.trim().isEmpty ||
        contactNumber.trim().isEmpty) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_shop_fields',
      );
    }
    if (paymentReferenceCode != null &&
        paymentReceiptPath != null &&
        _isDuplicateReceipt(paymentReferenceCode, paymentReceiptPath)) {
      return const BackendActionResult(
        success: false,
        errorKey: 'duplicate_receipt',
      );
    }

    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final shopId = 'shop_$nowMs';
    final hasReceipt = paymentReferenceCode != null &&
        paymentReferenceCode.trim().isNotEmpty &&
        paymentReceiptPath != null &&
        paymentReceiptPath.trim().isNotEmpty;

    final subRecord = hasReceipt
        ? ShopSubscriptionRecord(
            id: 'sub_$nowMs',
            shopId: shopId,
            amountPkr: shopSubscriptionFeePkr,
            durationDays: shopSubscriptionDurationDays,
            status: ShopSubscriptionStatus.pending,
            isRenewal: false,
            referenceCode: paymentReferenceCode.trim(),
            receiptPath: paymentReceiptPath.trim(),
            createdAtMs: nowMs,
          )
        : null;

    final shop = ShopModel(
      id: shopId,
      ownerId: _userId,
      ownerName: _userName,
      name: name.trim(),
      category: category.trim(),
      city: city.trim(),
      address: address?.trim().isEmpty == true ? null : address?.trim(),
      description: description.trim(),
      contactNumber: contactNumber.trim(),
      logoImage: logoImage.trim(),
      coverImage: coverImage.trim(),
      approvalStatus:
          hasReceipt ? ShopApprovalStatus.pending : ShopApprovalStatus.approved,
      subscriptionStatus: hasReceipt
          ? ShopSubscriptionStatus.pending
          : ShopSubscriptionStatus.active,
      isVerified: isUserIdentityVerified,
      verificationStatus: isUserIdentityVerified
          ? ShopVerificationStatus.verified
          : ShopVerificationStatus.notSubmitted,
      createdAtMs: nowMs,
      paymentReferenceCode: paymentReferenceCode?.trim(),
      paymentReceiptPath: paymentReceiptPath?.trim(),
      subscriptionHistory: subRecord != null ? [subRecord] : const [],
    );
    if (BackendConfig.isApiEnabled) {
      final sent = await _sendShop(shop);
      if (sent.shop == null) {
        if (sent.res.statusCode == 409 && await _loadMyShop()) {
          notifyListeners();
          if (myShop != null) {
            return const BackendActionResult(
              success: false,
              errorKey: 'already_has_shop',
            );
          }
        }
        return BackendActionResult(
          success: false,
          errorKey: sent.res.message ?? 'invalid_shop_fields',
        );
      }
      await _adoptMyShop(sent.shop!);
      notifyListeners();
      return BackendActionResult(
        success: true,
        mediaUploadFailed: sent.photosFailed,
      );
    }
    _shops = [shop, ..._shops];
    unawaited(_backend.saveShops(_shops));
    if (hasReceipt) {
      final tx = PaymentTransactionRecord(
        id: 'pay_$nowMs',
        userId: _userId,
        purpose: PaymentPurposeType.shopApplication,
        targetId: shopId,
        targetTitle: shop.name,
        amountPkr: shopSubscriptionFeePkr,
        referenceCode: paymentReferenceCode.trim(),
        receiptPath: paymentReceiptPath.trim(),
        status: PaymentVerificationStatus.pending,
        createdAtMs: nowMs,
      );
      _payments = [tx, ..._payments];
      unawaited(_backend.savePayments(_payments));
      _notifications = [
        AppNotification(
          id: 'n_shop_app_$nowMs',
          title: 'Shop Application Pending',
          body:
              'Your Rs. $shopSubscriptionFeePkr receipt for "${shop.name}" is pending admin approval.',
          time: 'Just now',
          kind: NotificationKind.payment,
          isUnread: true,
        ),
        ..._notifications,
      ];
    }

    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> renewShopSubscription({
    required String shopId,
    String referenceCode = '',
    String receiptPath = '',
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    final index = _shops.indexWhere((s) => s.id == shopId);
    if (index == -1) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_not_found',
      );
    }
    final shop = _shops[index];
    if (shop.ownerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    final hasRef = referenceCode.trim().length >= 3;
    final hasReceipt = receiptPath.trim().isNotEmpty;
    if (!hasRef && !hasReceipt) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_receipt',
      );
    }
    if (_isDuplicateReceipt(referenceCode, receiptPath)) {
      return const BackendActionResult(
        success: false,
        errorKey: 'duplicate_receipt',
      );
    }
    final alreadyPending = shop.subscriptionHistory.any(
      (s) => s.isRenewal && s.status == ShopSubscriptionStatus.pending,
    );
    if (alreadyPending) {
      return const BackendActionResult(
        success: false,
        errorKey: 'renewal_already_pending',
      );
    }

    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final record = ShopSubscriptionRecord(
      id: 'sub_ren_$nowMs',
      shopId: shopId,
      amountPkr: shopSubscriptionFeePkr,
      durationDays: shopSubscriptionDurationDays,
      status: ShopSubscriptionStatus.pending,
      isRenewal: true,
      referenceCode: referenceCode.trim(),
      receiptPath: receiptPath.trim(),
      createdAtMs: nowMs,
    );
    if (BackendConfig.isApiEnabled) {
      final error = await _submitShopRenewalRemote(
        referenceCode: referenceCode,
        receiptPath: receiptPath,
      );
      if (error != null) {
        return BackendActionResult(success: false, errorKey: error);
      }
    }
    _putShop(
      (shopById(shopId) ?? shop).copyWith(
        subscriptionHistory: [record, ...shop.subscriptionHistory],
      ),
    );

    final tx = PaymentTransactionRecord(
      id: 'pay_ren_$nowMs',
      userId: _userId,
      purpose: PaymentPurposeType.shopRenewal,
      targetId: shopId,
      targetTitle: '${shop.name} (Renewal)',
      amountPkr: shopSubscriptionFeePkr,
      referenceCode: referenceCode.trim(),
      receiptPath: receiptPath.trim(),
      status: PaymentVerificationStatus.pending,
      createdAtMs: nowMs,
    );
    _payments = [tx, ..._payments];
    unawaited(_backend.savePayments(_payments));
    _notifications = [
      AppNotification(
        id: 'n_ren_$nowMs',
        title: 'Shop Renewal Submitted',
        body:
            'Your Rs. $shopSubscriptionFeePkr renewal receipt for "${shop.name}" is pending admin approval.',
        time: 'Just now',
        kind: NotificationKind.payment,
        isUnread: true,
      ),
      ..._notifications,
    ];
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  void _checkShopSubscriptionExpiryInternal() {
    final nowMs = DateTime.now().millisecondsSinceEpoch;
    var changed = false;
    for (var i = 0; i < _shops.length; i++) {
      final shop = _shops[i];
      if (shop.approvalStatus == ShopApprovalStatus.approved &&
          shop.subscriptionStatus == ShopSubscriptionStatus.active &&
          shop.subscriptionExpiresAtMs != null &&
          shop.subscriptionExpiresAtMs! <= nowMs) {
        _shops[i] = shop.copyWith(
          subscriptionStatus: ShopSubscriptionStatus.expired,
          isTemporarilyDeactivated: true,
        );
        changed = true;
      }
    }
    if (changed) {
      unawaited(_backend.saveShops(_shops));
    }
  }

  @visibleForTesting
  void adminApproveShopForTesting(String shopId, {int durationDays = 30}) {
    final index = _shops.indexWhere((s) => s.id == shopId);
    if (index == -1) return;
    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final expMs = nowMs + durationDays * Duration.millisecondsPerDay;
    final shop = _shops[index];
    _shops[index] = shop.copyWith(
      approvalStatus: ShopApprovalStatus.approved,
      subscriptionStatus: ShopSubscriptionStatus.active,
      subscriptionStartedAtMs: nowMs,
      subscriptionExpiresAtMs: expMs,
      isTemporarilyDeactivated: false,
      subscriptionHistory: shop.subscriptionHistory
          .map(
            (r) => r.status == ShopSubscriptionStatus.pending
                ? r.copyWith(
                    status: ShopSubscriptionStatus.active,
                    startsAtMs: nowMs,
                    expiresAtMs: expMs,
                  )
                : r,
          )
          .toList(),
    );
    _payments = _payments
        .map(
          (p) => p.targetId == shopId &&
                  p.status == PaymentVerificationStatus.pending
              ? p.copyWith(status: PaymentVerificationStatus.verified)
              : p,
        )
        .toList();
    unawaited(_backend.saveShops(_shops));
    notifyListeners();
  }

  @visibleForTesting
  void adminExpireShopForTesting(String shopId) {
    final index = _shops.indexWhere((s) => s.id == shopId);
    if (index == -1) return;
    _shops[index] = _shops[index].copyWith(
      subscriptionStatus: ShopSubscriptionStatus.expired,
      subscriptionExpiresAtMs: DateTime.now().millisecondsSinceEpoch - 1000,
      isTemporarilyDeactivated: true,
    );
    notifyListeners();
  }

  @visibleForTesting
  void adminVerifyAdPaymentForTesting(String listingId, {required bool approve}) {
    final idx = _listings.indexWhere((l) => l.id == listingId);
    if (idx != -1) {
      _listings[idx] = _listings[idx].copyWith(
        status: approve ? PostStatus.active : PostStatus.rejected,
      );
    }
    _payments = _payments
        .map(
          (p) => p.targetId == listingId &&
                  p.purpose == PaymentPurposeType.paidAd &&
                  p.status == PaymentVerificationStatus.pending
              ? p.copyWith(
                  status: approve
                      ? PaymentVerificationStatus.verified
                      : PaymentVerificationStatus.rejected,
                )
              : p,
        )
        .toList();
    notifyListeners();
  }

  /// Sends the CNIC front, CNIC back and selfie, in that order. The server
  /// refuses anything but three photos. Returns an error message, or null.
  Future<String?> _sendIdPhotos(String path, List<String> photos) async {
    final res = await _api.uploadFiles(
      path,
      fieldName: 'photos',
      filePaths: photos,
    );
    if (res.ok) return null;
    return res.statusCode == 0
        ? 'Your photos could not be sent. Please check your internet and try again.'
        : res.message ?? 'Your photos could not be sent. Please try again.';
  }

  /// Loads the user's identity check result while it can still change.
  Future<bool> _loadUserVerification() async {
    final userId = _userId;
    final isShopVerified =
        myShop?.verificationStatus == ShopVerificationStatus.verified;
    if (_verificationLoadedFor == userId &&
        _userVerificationStatus != ShopVerificationStatus.pending &&
        (isUserIdentityVerified || !isShopVerified)) {
      return false;
    }
    final res = await _api.get('/api/v1/users/me/verification');
    if (!_isLoggedIn || _userId != userId) return false;
    if (!res.ok || res.data is! Map<String, dynamic>) return false;
    final data = res.data as Map<String, dynamic>;
    _verificationLoadedFor = userId;
    _userVerificationStatus =
        _verificationStatusFrom(data['verificationStatus']);
    _userVerificationRejectionReason = data['rejectionReason'] as String?;
    return true;
  }

  static ShopVerificationStatus _verificationStatusFrom(dynamic raw) =>
      switch (raw) {
        'PENDING' => ShopVerificationStatus.pending,
        'VERIFIED' => ShopVerificationStatus.verified,
        'REJECTED' => ShopVerificationStatus.rejected,
        _ => ShopVerificationStatus.notSubmitted,
      };

  Future<BackendActionResult> submitShopVerification({
    required String shopId,
    required String cnicFrontPath,
    required String cnicBackPath,
    required String selfiePath,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    final index = _shops.indexWhere((s) => s.id == shopId);
    if (index == -1) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_not_found',
      );
    }
    final shop = _shops[index];
    if (shop.ownerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    if (shop.verificationStatus == ShopVerificationStatus.verified) {
      return const BackendActionResult(
        success: false,
        errorKey: 'already_verified',
      );
    }
    if (shop.verificationStatus == ShopVerificationStatus.pending) {
      return const BackendActionResult(
        success: false,
        errorKey: 'verification_pending',
      );
    }
    final paths = [cnicFrontPath.trim(), cnicBackPath.trim(), selfiePath.trim()];
    if (paths.any((p) => p.isEmpty)) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_verification_docs',
      );
    }
    if (paths.any((p) => RegExp(r'^https?://', caseSensitive: false).hasMatch(p))) {
      return const BackendActionResult(
        success: false,
        errorKey: 'public_url_not_allowed',
      );
    }

    if (BackendConfig.isApiEnabled) {
      final error = await _sendIdPhotos('/api/v1/shops/me/verification', paths);
      if (error != null) {
        return BackendActionResult(success: false, errorKey: error);
      }
    }
    _putShop(
      (shopById(shopId) ?? shop).copyWith(
        verificationStatus: ShopVerificationStatus.pending,
        clearVerificationRejectionReason: true,
      ),
    );

    final nowMs = DateTime.now().millisecondsSinceEpoch;
    _notifications = [
      AppNotification(
        id: 'n_ver_$nowMs',
        title: 'Identity Verification Submitted',
        body:
            'Your CNIC & selfie documents for "${shop.name}" are pending admin review.',
        time: 'Just now',
        kind: NotificationKind.account,
        isUnread: true,
      ),
      ..._notifications,
    ];
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  @visibleForTesting
  void adminReviewShopVerificationForTesting(
    String shopId, {
    required bool approve,
    String? rejectionReason,
  }) {
    final index = _shops.indexWhere((s) => s.id == shopId);
    if (index == -1) return;
    final shop = _shops[index];
    _shops[index] = shop.copyWith(
      isVerified: approve,
      verificationStatus: approve
          ? ShopVerificationStatus.verified
          : ShopVerificationStatus.rejected,
      verificationRejectionReason: approve
          ? null
          : (rejectionReason ?? 'Documents could not be verified'),
      clearVerificationRejectionReason: approve,
    );
    if (approve && shop.ownerId == _userId) {
      _userVerificationStatus = ShopVerificationStatus.verified;
      _userVerificationRejectionReason = null;
    }
    notifyListeners();
  }

  Future<BackendActionResult> submitUserVerification({
    required String cnicFrontPath,
    required String cnicBackPath,
    required String selfiePath,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    if (_userVerificationStatus == ShopVerificationStatus.verified) {
      return const BackendActionResult(
        success: false,
        errorKey: 'already_verified',
      );
    }
    if (_userVerificationStatus == ShopVerificationStatus.pending) {
      return const BackendActionResult(
        success: false,
        errorKey: 'verification_pending',
      );
    }
    final paths = [cnicFrontPath.trim(), cnicBackPath.trim(), selfiePath.trim()];
    if (paths.any((p) => p.isEmpty)) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_verification_docs',
      );
    }
    if (paths.any((p) => RegExp(r'^https?://', caseSensitive: false).hasMatch(p))) {
      return const BackendActionResult(
        success: false,
        errorKey: 'public_url_not_allowed',
      );
    }

    if (BackendConfig.isApiEnabled) {
      final error = await _sendIdPhotos('/api/v1/users/me/verification', paths);
      if (error != null) {
        return BackendActionResult(success: false, errorKey: error);
      }
    }
    _userVerificationStatus = ShopVerificationStatus.pending;
    _userVerificationRejectionReason = null;

    final nowMs = DateTime.now().millisecondsSinceEpoch;
    _notifications = [
      AppNotification(
        id: 'n_u_ver_$nowMs',
        title: 'Identity Verification Submitted',
        body: 'Your CNIC & selfie documents are pending admin review.',
        time: 'Just now',
        kind: NotificationKind.account,
        isUnread: true,
      ),
      ..._notifications,
    ];
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  @visibleForTesting
  void adminReviewUserVerificationForTesting({
    required bool approve,
    String? rejectionReason,
  }) {
    _userVerificationStatus = approve
        ? ShopVerificationStatus.verified
        : ShopVerificationStatus.rejected;
    _userVerificationRejectionReason = approve
        ? null
        : (rejectionReason ?? 'Documents could not be verified');

    if (approve && myShop != null) {
      final shopIdx = _shops.indexWhere((s) => s.id == myShop!.id);
      if (shopIdx != -1) {
        _shops[shopIdx] = _shops[shopIdx].copyWith(
          isVerified: true,
          verificationStatus: ShopVerificationStatus.verified,
          clearVerificationRejectionReason: true,
        );
      }
    }
    notifyListeners();
  }

  List<ShopReview> shopReviews(String shopId) {
    final items = _shopReviews.where((r) => r.shopId == shopId).toList()
      ..sort((a, b) => b.createdAtMs.compareTo(a.createdAtMs));
    return items;
  }

  int shopReviewCount(String shopId) =>
      _shopRatings[shopId]?.count ??
      _shopReviews.where((r) => r.shopId == shopId).length;

  double shopAverageRating(String shopId) {
    final rating = _shopRatings[shopId];
    if (rating != null) return rating.average;
    final reviews = _shopReviews.where((r) => r.shopId == shopId).toList();
    if (reviews.isEmpty) return 0;
    final total = reviews.fold<int>(0, (sum, r) => sum + r.rating);
    return total / reviews.length;
  }

  /// Sends a review. Reviewing the same product, or the shop in general, again
  /// replaces the user's earlier review.
  Future<BackendActionResult> addShopReview({
    required String shopId,
    required int rating,
    required String comment,
    ListingItem? product,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    final shop = shopById(shopId);
    if (shop == null) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_not_found',
      );
    }
    if (shop.ownerId == _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'cannot_review_own_shop',
      );
    }
    if (rating < 1 || rating > 5 || comment.trim().length < 3) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_review',
      );
    }
    if (BackendConfig.isApiEnabled) {
      final earlier = _shopReviews
          .where(
            (r) =>
                r.shopId == shopId &&
                r.reviewerId == _userId &&
                r.listingId == product?.id,
          )
          .firstOrNull;
      final body = {'rating': rating, 'comment': comment.trim()};
      final res = earlier != null
          ? await _api.patch('/api/v1/reviews/${earlier.id}', body: body)
          : await _api.post(
              '/api/v1/reviews',
              body: {
                ...body,
                'revieweeId': _reviewedUserId(shop),
                if (product != null) 'listingId': product.id,
              },
            );
      if (!res.ok) {
        return BackendActionResult(
          success: false,
          errorKey: res.statusCode == 0
              ? 'Your review could not be sent. Please check your internet and try again.'
              : res.message ?? 'Your review could not be sent.',
        );
      }
      await _loadShopReviews(shopId);
      return const BackendActionResult(success: true);
    }
    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final review = ShopReview(
      id: 'rev_${nowMs}_${_shopReviews.length}',
      shopId: shopId,
      reviewerId: _userId,
      reviewerName: _userName,
      rating: rating,
      comment: comment.trim(),
      listingId: product?.id,
      productTitle: product?.title,
      createdAtMs: nowMs,
    );
    _shopReviews = [review, ..._shopReviews];
    unawaited(_backend.saveShopReviews(_shopReviews));
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  List<ShopReview> _initialShopReviews() => <ShopReview>[];

  Future<BackendActionResult> updateShop({
    required String shopId,
    required String name,
    required String category,
    required String city,
    String? address,
    required String description,
    required String contactNumber,
    String? logoImage,
    String? coverImage,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    final index = _shops.indexWhere((s) => s.id == shopId);
    if (index == -1) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_not_found',
      );
    }
    final existing = _shops[index];
    if (existing.ownerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    if (name.trim().isEmpty ||
        category.trim().isEmpty ||
        city.trim().isEmpty ||
        description.trim().isEmpty ||
        contactNumber.trim().isEmpty) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_shop_fields',
      );
    }

    final edited = existing.copyWith(
      name: name.trim(),
      category: category.trim(),
      city: city.trim(),
      address: address?.trim() ?? existing.address,
      description: description.trim(),
      contactNumber: contactNumber.trim(),
      logoImage: logoImage ?? existing.logoImage,
      coverImage: coverImage ?? existing.coverImage,
    );
    if (BackendConfig.isApiEnabled) {
      if (!_isOnServer(shopId)) {
        _putShop(edited);
        final result = await _sendUnsentShop(edited);
        notifyListeners();
        return result;
      }
      final res = await _api.patch(
        '/api/v1/shops/$shopId',
        body: _shopFields(edited),
      );
      final data = res.data;
      if (!res.ok || data is! Map<String, dynamic>) {
        return BackendActionResult(
          success: false,
          errorKey: res.message ?? 'Could not save your shop.',
        );
      }
      final photos = await _uploadShopPhotos(edited);
      _putShop(
        _shopFromBackendJson(
          photos.shop ?? data['shop'] as Map<String, dynamic>? ?? data,
        ),
      );
      notifyListeners();
      return BackendActionResult(
        success: true,
        mediaUploadFailed: photos.failed,
      );
    }
    _putShop(edited);
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> linkListingToShop({
    required String shopId,
    required String listingId,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    final shopIndex = _shops.indexWhere((s) => s.id == shopId);
    if (shopIndex == -1) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_not_found',
      );
    }
    final shop = _shops[shopIndex];
    if (shop.ownerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    if (!shop.isSubscriptionActive) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_subscription_inactive',
      );
    }
    final listing = _listings.where((l) => l.id == listingId).firstOrNull;
    if (listing == null) {
      return const BackendActionResult(
        success: false,
        errorKey: 'listing_not_found',
      );
    }
    if (listing.effectiveOwnerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    if (shop.linkedListingIds.contains(listingId)) {
      return const BackendActionResult(success: true);
    }
    if (BackendConfig.isApiEnabled) {
      final res = await _api.put('/api/v1/shops/$shopId/listings/$listingId');
      if (!res.ok) {
        return BackendActionResult(success: false, errorKey: res.message);
      }
    }
    final current = shopById(shopId) ?? shop;
    _putShop(
      current.copyWith(
        linkedListingIds: {...current.linkedListingIds, listingId}.toList(),
      ),
    );
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> unlinkListingFromShop({
    required String shopId,
    required String listingId,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    final shopIndex = _shops.indexWhere((s) => s.id == shopId);
    if (shopIndex == -1) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_not_found',
      );
    }
    final shop = _shops[shopIndex];
    if (shop.ownerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    if (!shop.isSubscriptionActive) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_subscription_inactive',
      );
    }
    if (BackendConfig.isApiEnabled) {
      final res =
          await _api.delete('/api/v1/shops/$shopId/listings/$listingId');
      if (!res.ok && res.statusCode != 404) {
        return BackendActionResult(success: false, errorKey: res.message);
      }
    }
    final current = shopById(shopId) ?? shop;
    _putShop(
      current.copyWith(
        linkedListingIds:
            current.linkedListingIds.where((id) => id != listingId).toList(),
      ),
    );
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> createShopProduct({
    required String shopId,
    required String title,
    required int pricePkr,
    required String category,
    String? subcategory,
    required String condition,
    required String description,
    required String city,
    required String location,
    String? brand,
    List<String>? images,
    String? videoUrl,
    int? videoDurationSeconds,
    Map<String, String>? attributes,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    final shopIndex = _shops.indexWhere((s) => s.id == shopId);
    if (shopIndex == -1) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_not_found',
      );
    }
    final shop = _shops[shopIndex];
    if (shop.ownerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    if (!shop.isSubscriptionActive) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_subscription_inactive',
      );
    }
    final isFreeStarterTier = shop.subscriptionExpiresAtMs == null &&
        shop.subscriptionStatus == ShopSubscriptionStatus.active;
    // The server checks both limits itself.
    if (isFreeStarterTier && !BackendConfig.isApiEnabled) {
      final existingCount =
          _listings.where((e) => e.shopId == shopId && e.isShopOnly).length;
      if (existingCount >= freeAdsLimit) {
        _shops[shopIndex] = shop.copyWith(
          subscriptionStatus: ShopSubscriptionStatus.expired,
        );
        _notifications = [
          AppNotification(
            id: 'notif_shop_quota_${DateTime.now().millisecondsSinceEpoch}',
            title: 'Shop Subscription Required',
            body:
                'Free 5-listing limit reached for "${shop.name}". Pay PKR 300/month to reactivate your shop. All your data is safe.',
            time: 'Just now',
            kind: NotificationKind.payment,
            isUnread: true,
          ),
          ..._notifications,
        ];
        unawaited(_backend.saveShops(_shops));
        notifyListeners();
        return const BackendActionResult(
          success: false,
          errorKey: 'shop_subscription_inactive',
        );
      }
    }
    if (!ShopCategories.isAllowedShopCategory(category)) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_category_restricted',
      );
    }
    final now = DateTime.now();
    final startOfDayMs =
        DateTime(now.year, now.month, now.day).millisecondsSinceEpoch;
    final todayShopPosts = _listings
        .where((e) =>
            e.shopId == shopId &&
            e.isShopOnly &&
            e.createdAtMs >= startOfDayMs)
        .length;
    if (!BackendConfig.isApiEnabled && todayShopPosts >= shopDailyPostLimit) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_daily_limit_reached',
      );
    }
    if (title.trim().isEmpty ||
        pricePkr <= 0 ||
        category.trim().isEmpty ||
        description.trim().isEmpty ||
        city.trim().isEmpty ||
        location.trim().isEmpty) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_shop_product',
      );
    }

    final validImages = (images ?? const <String>[])
        .where((p) => p.trim().isNotEmpty)
        .take(BackendService.maxImagesPerPost)
        .toList();
    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final product = ListingItem(
      id: 'shop_prod_$nowMs',
      title: title.trim(),
      pricePkr: pricePkr,
      category: category.trim(),
      subcategory: subcategory?.trim().isNotEmpty == true
          ? subcategory!.trim()
          : null,
      province: 'Pakistan',
      district: city.trim(),
      area: location.trim(),
      timeAgo: 'Just now',
      postedLabel: 'Shop Product',
      description: description.trim(),
      sellerName: shop.name,
      sellerPhone: shop.contactNumber,
      sellerSince: 'Shop',
      images: validImages.isNotEmpty
          ? validImages
          : [
              if (shop.logoImage.isNotEmpty)
                shop.logoImage
              else
                'assets/images/products/electronics_laptop.svg',
            ],
      ownerId: _userId,
      createdAtMs: nowMs,
      isNegotiable: false,
      status: PostStatus.active,
      visibility: ListingVisibility.shopOnly,
      shopId: shop.id,
      condition: condition.trim().isEmpty ? 'New' : condition.trim(),
      brand: brand?.trim().isEmpty == true ? null : brand?.trim(),
      videoUrl: videoUrl != null && BackendService.isSupportedVideoPath(videoUrl)
          ? videoUrl.trim()
          : null,
      videoDurationSeconds: videoDurationSeconds,
      attributes: attributes ?? const {},
    );

    _listings = [product, ..._listings];
    if (BackendConfig.isApiEnabled) {
      _sendingProductIds.add(product.id);
      var mediaUploadFailed = false;
      final String? error;
      try {
        error = await _syncListingAndMediaToBackend(
          product,
          isShopProduct: true,
          onMediaUploadFailed: () => mediaUploadFailed = true,
        );
      } finally {
        _sendingProductIds.remove(product.id);
      }
      if (error != null) {
        _listings = _listings.where((e) => e.id != product.id).toList();
        // Reaching the free limit also changes the shop's status.
        await _loadMyShop();
      }
      notifyListeners();
      return BackendActionResult(
        success: error == null,
        errorKey: error,
        mediaUploadFailed: mediaUploadFailed,
      );
    }
    _shops[shopIndex] = shop.copyWith(
      linkedListingIds: [product.id, ...shop.linkedListingIds],
    );
    _persistCustomListings();
    unawaited(_backend.saveShops(_shops));
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> updateShopProduct({
    required String shopId,
    required String productId,
    required String title,
    required int pricePkr,
    required String category,
    String? subcategory,
    required String condition,
    required String description,
    required String city,
    required String location,
    String? brand,
    List<String>? images,
    String? videoUrl,
    int? videoDurationSeconds,
    bool clearVideo = false,
    Map<String, String>? attributes,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    final shop = _shops.where((s) => s.id == shopId).firstOrNull;
    if (shop == null) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_not_found',
      );
    }
    if (shop.ownerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    if (!shop.isSubscriptionActive) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_subscription_inactive',
      );
    }
    final index = _listings.indexWhere(
      (e) => e.id == productId && e.isShopOnly && e.shopId == shopId,
    );
    if (index == -1) {
      return const BackendActionResult(
        success: false,
        errorKey: 'listing_not_found',
      );
    }
    final existing = _listings[index];
    if (existing.effectiveOwnerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    if (title.trim().isEmpty ||
        pricePkr <= 0 ||
        description.trim().isEmpty ||
        city.trim().isEmpty ||
        location.trim().isEmpty) {
      return const BackendActionResult(
        success: false,
        errorKey: 'invalid_shop_product',
      );
    }

    final edited = existing.copyWith(
      title: title.trim(),
      pricePkr: pricePkr,
      category: category.trim(),
      subcategory: subcategory?.trim().isNotEmpty == true
          ? subcategory!.trim()
          : existing.subcategory,
      condition: condition.trim().isEmpty ? existing.condition : condition.trim(),
      description: description.trim(),
      district: city.trim(),
      area: location.trim(),
      brand: brand?.trim().isEmpty == true ? null : brand?.trim(),
      images: images != null && images.isNotEmpty ? images : existing.images,
      videoDurationSeconds: videoDurationSeconds,
      attributes: attributes ?? existing.attributes,
    );
    if (BackendConfig.isApiEnabled) {
      return _saveEditToBackend(
        original: existing,
        edited: edited,
        body: {
          'title': edited.title,
          'price': edited.pricePkr,
          'condition': _backendCondition(edited.condition),
          'description': edited.description,
          'district': edited.district,
          'area': edited.area,
          if (brand != null) 'brand': brand.trim(),
          'attributes': _backendAttributes(edited.attributes),
        },
        images: images,
        videoPath: videoUrl,
        clearVideo: clearVideo,
      );
    }
    _listings[index] = edited;
    _persistCustomListings();
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> deleteShopProduct({
    required String shopId,
    required String productId,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'sign_in_required',
      );
    }
    final shopIndex = _shops.indexWhere((s) => s.id == shopId);
    if (shopIndex == -1) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_not_found',
      );
    }
    final shop = _shops[shopIndex];
    if (shop.ownerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    if (!shop.isSubscriptionActive) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_subscription_inactive',
      );
    }
    final existing = _listings
        .where((e) => e.id == productId && e.isShopOnly && e.shopId == shopId)
        .firstOrNull;
    if (existing == null) {
      return const BackendActionResult(
        success: false,
        errorKey: 'listing_not_found',
      );
    }
    if (existing.effectiveOwnerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }

    if (BackendConfig.isApiEnabled && _isOnServer(productId)) {
      final res =
          await _api.delete('/api/v1/shops/$shopId/products/$productId');
      if (!res.ok && res.statusCode != 404) {
        return BackendActionResult(success: false, errorKey: res.message);
      }
    }
    _listings = _listings.where((e) => e.id != productId).toList();
    final current = shopById(shopId) ?? shop;
    _putShop(
      current.copyWith(
        linkedListingIds:
            current.linkedListingIds.where((id) => id != productId).toList(),
      ),
    );
    _persistCustomListings();
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  /// Only authorized admins can approve/reject shops or grant verification.
  BackendActionResult adminReviewShop({
    required String shopId,
    required ShopApprovalStatus status,
    bool verified = false,
    required bool isAuthorizedAdmin,
  }) {
    if (!isAuthorizedAdmin) {
      return const BackendActionResult(
        success: false,
        errorKey: 'unauthorized',
      );
    }
    final index = _shops.indexWhere((s) => s.id == shopId);
    if (index == -1) {
      return const BackendActionResult(
        success: false,
        errorKey: 'shop_not_found',
      );
    }
    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final isApproved = status == ShopApprovalStatus.approved;
    final isVer = isApproved ? verified : false;
    _shops[index] = _shops[index].copyWith(
      approvalStatus: status,
      isVerified: isVer,
      verificationStatus: isVer
          ? ShopVerificationStatus.verified
          : _shops[index].verificationStatus,
      subscriptionStatus: isApproved
          ? ShopSubscriptionStatus.active
          : ShopSubscriptionStatus.rejected,
      subscriptionStartedAtMs: isApproved ? nowMs : null,
      subscriptionExpiresAtMs: isApproved
          ? nowMs + shopSubscriptionDurationDays * Duration.millisecondsPerDay
          : null,
      isTemporarilyDeactivated: false,
    );
    unawaited(_backend.saveShops(_shops));
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  String? openOrCreateShopChat(ShopModel shop) {
    if (!_isLoggedIn) return null;
    if (shop.ownerId == _userId) return null;
    if (_blockedUsers.containsKey(shop.ownerId)) return null;

    if (BackendConfig.isApiEnabled) {
      // Server chats belong to an ad, so a shop chat uses one of its products.
      final product = shopProducts(shop.id)
          .where((p) => _serverIdPattern.hasMatch(p.id))
          .firstOrNull;
      return product == null ? null : openOrCreateChat(product).id;
    }

    final threadListingId = 'shop_${shop.id}';
    final existing = _chats
        .where(
          (c) =>
              c.listing.id == threadListingId &&
              c.effectivePeerId == shop.ownerId,
        )
        .firstOrNull;
    if (existing != null) return existing.id;

    final shopListing = ListingItem(
      id: threadListingId,
      title: shop.name,
      pricePkr: 0,
      category: shop.category,
      province: 'Pakistan',
      district: shop.city,
      area: shop.city,
      timeAgo: 'Now',
      postedLabel: 'Shop',
      description: shop.description,
      sellerName: shop.ownerName,
      sellerPhone: shop.contactNumber,
      sellerSince: 'Shop',
      images: shop.logoImage.isNotEmpty ? [shop.logoImage] : const [],
      ownerId: shop.ownerId,
    );

    final newThread = ChatThread(
      id: 'chat_shop_${DateTime.now().millisecondsSinceEpoch}',
      peerName: shop.ownerName,
      lastMessage: 'Started chat with ${shop.name}',
      time: 'Now',
      unreadCount: 0,
      listing: shopListing,
      peerId: shop.ownerId,
      messages: [
        ChatMessage(
          text: 'Started chat with ${shop.name}',
          time: 'Now',
          isMe: true,
        ),
      ],
    );
    _chats = [newThread, ..._chats];
    notifyListeners();
    return newThread.id;
  }

  List<ShopModel> _initialShops() => <ShopModel>[];

  // -------------------------------------------------------------------------
  // Shop Follow / Unfollow, Owner Replies, Shop Reporting
  // -------------------------------------------------------------------------

  final Set<String> _followedShopIds = <String>{};
  final Map<String, int> _shopFollowerCounts = <String, int>{};
  final List<Map<String, dynamic>> _shopReports = <Map<String, dynamic>>[];

  bool isFollowingShop(String shopId) =>
      _isLoggedIn && _followedShopIds.contains(shopId);

  int shopFollowersCount(String shopId) => _shopFollowerCounts[shopId] ?? 0;

  Future<BackendActionResult> toggleFollowShop(String shopId) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'login_required',
      );
    }
    final wasFollowing = _followedShopIds.contains(shopId);
    final previousCount = shopFollowersCount(shopId);
    void apply({required bool following, required int count}) {
      following
          ? _followedShopIds.add(shopId)
          : _followedShopIds.remove(shopId);
      _shopFollowerCounts[shopId] = max(0, count);
      notifyListeners();
    }

    apply(
      following: !wasFollowing,
      count: previousCount + (wasFollowing ? -1 : 1),
    );
    if (BackendConfig.isApiEnabled) {
      final path = '/api/v1/shops/$shopId/follow';
      final res =
          wasFollowing ? await _api.delete(path) : await _api.post(path);
      if (!res.ok) {
        apply(following: wasFollowing, count: previousCount);
        return BackendActionResult(success: false, errorKey: res.message);
      }
      final count = res.data is Map<String, dynamic>
          ? (res.data as Map<String, dynamic>)['followersCount']
          : null;
      if (count is num) {
        apply(following: !wasFollowing, count: count.toInt());
      }
    }
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> replyToShopReview({
    required String shopId,
    required String reviewId,
    required String reply,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'login_required',
      );
    }
    final trimmed = reply.trim();
    if (trimmed.length < 2) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Reply must be at least 2 characters.',
      );
    }
    final shop = shopById(shopId);
    if (shop == null || shop.ownerId != _userId) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Only the shop owner can reply to reviews.',
      );
    }
    final idx = _shopReviews.indexWhere((r) => r.id == reviewId);
    if (idx < 0) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Review not found.',
      );
    }
    if (BackendConfig.isApiEnabled) {
      final res = await _api.post(
        '/api/v1/reviews/$reviewId/reply',
        body: {'reply': trimmed},
      );
      if (!res.ok) {
        return BackendActionResult(
          success: false,
          errorKey: res.statusCode == 0
              ? 'Your reply could not be sent. Please check your internet and try again.'
              : res.message ?? 'Your reply could not be sent.',
        );
      }
    }
    _shopReviews = [
      for (final r in _shopReviews)
        r.id == reviewId
            ? r.copyWith(
                ownerReply: trimmed,
                ownerRepliedAtMs: DateTime.now().millisecondsSinceEpoch,
              )
            : r,
    ];
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  Future<BackendActionResult> reportShop({
    required String shopId,
    required String reason,
    String? details,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'login_required',
      );
    }
    _shopReports.add({
      'shopId': shopId,
      'reporterId': _userId,
      'reason': reason,
      'details': details?.trim(),
      'createdAtMs': DateTime.now().millisecondsSinceEpoch,
    });
    if (BackendConfig.isApiEnabled) {
      await _api.post('/api/v1/reports/shops', body: {
        'shopId': shopId,
        'reason': reason,
        if (details != null && details.trim().isNotEmpty) 'details': details.trim(),
      });
    }
    return const BackendActionResult(success: true);
  }

  // -------------------------------------------------------------------------
  // Referral System
  // -------------------------------------------------------------------------

  final List<ReferralRecord> _referralHistory = <ReferralRecord>[];
  String? _appliedReferralCode;
  String? _remoteReferralCode;
  String? _remoteReferralLink;

  String get referralCode {
    if (_remoteReferralCode != null && _remoteReferralCode!.isNotEmpty) {
      return _remoteReferralCode!;
    }
    final base = _userId.replaceAll(RegExp(r'[^a-zA-Z0-9]'), '').toUpperCase();
    final suffix = base.isEmpty ? 'USER01' : base.padRight(6, '0').substring(0, 6);
    return 'LKM-$suffix';
  }

  String get referralLink {
    if (_remoteReferralLink != null && _remoteReferralLink!.isNotEmpty) {
      return _remoteReferralLink!;
    }
    return 'https://lakkimarket.pk/join?ref=$referralCode';
  }

  List<ReferralRecord> get referralHistory => List.unmodifiable(_referralHistory);

  Future<void> loadReferrals() async {
    if (!BackendConfig.isApiEnabled || !_isLoggedIn) return;
    final res = await _api.get('/api/v1/referrals/me');
    if (!res.ok || res.data is! Map<String, dynamic>) return;
    final d = res.data as Map<String, dynamic>;
    final code = d['referralCode'] as String?;
    final link = d['shareLink'] as String?;
    if (code != null && code.isNotEmpty) _remoteReferralCode = code;
    if (link != null && link.isNotEmpty) _remoteReferralLink = link;
    if (d['freeAdsBonus'] is num) {
      _freeAdsBonus = (d['freeAdsBonus'] as num).toInt();
    }
    final rawList = d['referrals'] as List<dynamic>? ?? const [];
    _referralHistory
      ..clear()
      ..addAll(
        rawList.whereType<Map<String, dynamic>>().map((r) {
          final referred = r['referredUser'] as Map<String, dynamic>?;
          final name = (referred?['name'] as String?)?.trim();
          final status = (r['status'] as String?) ?? 'PENDING';
          return ReferralRecord(
            id: (r['id'] as String?) ?? '',
            referredName: (name != null && name.isNotEmpty) ? name : 'Friend',
            rewarded: status == 'REWARDED',
            createdAtMs: _millisFrom(r['createdAt']) ?? 0,
          );
        }),
      );
    notifyListeners();
  }

  Future<BackendActionResult> applyReferralCode(String code) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Please sign in first.',
      );
    }
    final normalized = code.trim().toUpperCase();
    if (normalized.length < 4) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Enter a valid referral code.',
      );
    }
    if (normalized == referralCode) {
      return const BackendActionResult(
        success: false,
        errorKey: 'You cannot refer yourself.',
      );
    }
    if (_appliedReferralCode != null) {
      return const BackendActionResult(
        success: false,
        errorKey: 'A referral code has already been applied.',
      );
    }
    if (BackendConfig.isApiEnabled) {
      final resp = await _api.post(
        '/api/v1/referrals/apply',
        body: {'referralCode': normalized},
      );
      if (!resp.ok) {
        return BackendActionResult(
          success: false,
          errorKey: resp.message ?? 'Could not apply referral code.',
        );
      }
      _appliedReferralCode = normalized;
      unawaited(loadReferrals());
      notifyListeners();
      return BackendActionResult(
        success: true,
        errorKey: resp.message ??
            'Referral applied! Reward grants after verification.',
      );
    }
    _appliedReferralCode = normalized;
    _referralHistory.insert(
      0,
      ReferralRecord(
        id: 'ref_${DateTime.now().millisecondsSinceEpoch}',
        referredName: _userName,
        rewarded: isUserIdentityVerified,
        createdAtMs: DateTime.now().millisecondsSinceEpoch,
      ),
    );
    if (isUserIdentityVerified) {
      _freeAdsBonus++;
    }
    notifyListeners();
    return const BackendActionResult(
      success: true,
      errorKey: 'Referral applied! Reward grants after verification.',
    );
  }

  void grantReferralRewardForVerifiedUser(String referredName) {
    final idx = _referralHistory.indexWhere(
      (r) => !r.rewarded && r.referredName == referredName,
    );
    if (idx >= 0) {
      final old = _referralHistory[idx];
      _referralHistory[idx] = ReferralRecord(
        id: old.id,
        referredName: old.referredName,
        rewarded: true,
        createdAtMs: old.createdAtMs,
      );
    } else {
      _referralHistory.insert(
        0,
        ReferralRecord(
          id: 'ref_${DateTime.now().millisecondsSinceEpoch}',
          referredName: referredName,
          rewarded: true,
          createdAtMs: DateTime.now().millisecondsSinceEpoch,
        ),
      );
    }
    _freeAdsBonus++;
    notifyListeners();
  }

  // -------------------------------------------------------------------------
  // Paid Post Promotion
  // -------------------------------------------------------------------------

  static const List<PromotionPackage> defaultPromotionPackages = [
    PromotionPackage(
      id: 'promo_7d',
      name: '7 Days Featured',
      pricePkr: 70,
      durationDays: 7,
    ),
    PromotionPackage(
      id: 'promo_15d',
      name: '15 Days Featured',
      pricePkr: 150,
      durationDays: 15,
    ),
    PromotionPackage(
      id: 'promo_30d',
      name: '30 Days Featured',
      pricePkr: 300,
      durationDays: 30,
    ),
  ];

  List<PromotionPackage> _remotePromotionPackages = const [];

  List<PromotionPackage> get promotionPackages =>
      _remotePromotionPackages.isNotEmpty
          ? _remotePromotionPackages
          : defaultPromotionPackages;

  Future<void> _loadPromotionPackages() async {
    if (!BackendConfig.isApiEnabled) return;
    try {
      final res = await _api.get('/api/v1/promotions/packages');
      if (!res.ok || res.data is! List) return;
      final parsed = (res.data as List<dynamic>)
          .whereType<Map<String, dynamic>>()
          .map((m) {
            final id = (m['id'] as String?) ?? '';
            final name = (m['name'] as String?) ?? 'Featured Boost';
            final price =
                num.tryParse('${m['price'] ?? m['pricePkr']}')?.toInt() ?? 0;
            final days = (m['durationDays'] as num?)?.toInt() ?? 7;
            return PromotionPackage(
              id: id,
              name: name,
              pricePkr: price,
              durationDays: days,
            );
          })
          .where((p) => p.id.isNotEmpty)
          .toList();
      if (parsed.isNotEmpty) {
        _remotePromotionPackages = parsed;
        notifyListeners();
      }
    } catch (_) {}
  }

  final List<ListingPromotionRecord> _listingPromotions =
      <ListingPromotionRecord>[];

  List<ListingPromotionRecord> get listingPromotions =>
      List.unmodifiable(_listingPromotions);

  Future<BackendActionResult> submitListingPromotion({
    required String listingId,
    required String packageId,
    required String referenceCode,
    required String proofPath,
  }) async {
    if (!_isLoggedIn) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Please sign in first.',
      );
    }
    final trimmedRef = referenceCode.trim();
    final trimmedProof = proofPath.trim();
    if (trimmedRef.length < 3 && trimmedProof.isEmpty) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Please enter a Transaction ID or upload a payment screenshot.',
      );
    }
    if ((trimmedRef.isNotEmpty &&
            _listingPromotions.any((p) => p.referenceCode == trimmedRef)) ||
        (trimmedProof.isNotEmpty &&
            _listingPromotions.any((p) => p.proofPath == trimmedProof))) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Duplicate transaction reference ID or receipt.',
      );
    }
    final pkg = promotionPackages.firstWhere(
      (p) => p.id == packageId,
      orElse: () => promotionPackages.first,
    );
    if (BackendConfig.isApiEnabled) {
      if (_remotePromotionPackages.isEmpty) {
        await _loadPromotionPackages();
      }
      if (_remotePromotionPackages.isEmpty) {
        // The server does not know the built-in packages.
        return const BackendActionResult(
          success: false,
          errorKey: 'Could not load the promotion packages. Please try again.',
        );
      }
      var resolvedPackageId = packageId;
      if (!_remotePromotionPackages.any((p) => p.id == resolvedPackageId)) {
        final matched = _remotePromotionPackages.firstWhere(
          (p) =>
              p.durationDays == pkg.durationDays || p.pricePkr == pkg.pricePkr,
          orElse: () => _remotePromotionPackages.first,
        );
        resolvedPackageId = matched.id;
      }
      final uploadedProofUrl = await _uploadPaymentProofIfLocal(proofPath);
      if (trimmedProof.isNotEmpty && uploadedProofUrl == null) {
        return const BackendActionResult(
          success: false,
          errorKey:
              'Could not upload your payment screenshot. Please try again.',
        );
      }
      final resp = await _api.post('/api/v1/promotions/apply', body: {
        'listingId': listingId,
        'packageId': resolvedPackageId,
        'referenceCode': trimmedRef,
        if (uploadedProofUrl != null && uploadedProofUrl.isNotEmpty)
          'proofUrl': uploadedProofUrl,
      });
      if (!resp.ok) {
        return BackendActionResult(
          success: false,
          errorKey: resp.message ?? 'Could not submit promotion.',
        );
      }
    }
    final nowMs = DateTime.now().millisecondsSinceEpoch;
    _listingPromotions.insert(
      0,
      ListingPromotionRecord(
        id: 'promo_req_$nowMs',
        listingId: listingId,
        packageId: pkg.id,
        amountPkr: pkg.pricePkr,
        durationDays: pkg.durationDays,
        status: 'pending',
        referenceCode: trimmedRef,
        proofPath: proofPath,
        createdAtMs: nowMs,
      ),
    );
    notifyListeners();
    return const BackendActionResult(success: true);
  }

  void adminApproveListingPromotion(String promotionId) {
    final idx = _listingPromotions.indexWhere((p) => p.id == promotionId);
    if (idx < 0) return;
    final old = _listingPromotions[idx];
    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final expiresMs = nowMs + old.durationDays * 24 * 60 * 60 * 1000;
    _listingPromotions[idx] = ListingPromotionRecord(
      id: old.id,
      listingId: old.listingId,
      packageId: old.packageId,
      amountPkr: old.amountPkr,
      durationDays: old.durationDays,
      status: 'active',
      referenceCode: old.referenceCode,
      proofPath: old.proofPath,
      startsAtMs: nowMs,
      expiresAtMs: expiresMs,
      createdAtMs: old.createdAtMs,
    );
    final lIdx = _listings.indexWhere((l) => l.id == old.listingId);
    if (lIdx >= 0) {
      final item = _listings[lIdx];
      _listings[lIdx] = ListingItem(
        id: item.id,
        title: item.title,
        pricePkr: item.pricePkr,
        category: item.category,
        subcategory: item.subcategory,
        province: item.province,
        district: item.district,
        area: item.area,
        timeAgo: item.timeAgo,
        postedLabel: item.postedLabel,
        description: item.description,
        sellerName: item.sellerName,
        sellerPhone: item.sellerPhone,
        sellerSince: item.sellerSince,
        images: item.images,
        videoUrl: item.videoUrl,
        announcementColor: item.announcementColor,
        ownerId: item.ownerId,
        keywords: item.keywords,
        createdAtMs: item.createdAtMs,
        isFeatured: true,
        isNegotiable: item.isNegotiable,
        status: item.status,
        visibility: item.visibility,
        shopId: item.shopId,
        condition: item.condition,
        brand: item.brand,
        whatsappPhone: item.whatsappPhone,
        sameAsContactWhatsapp: item.sameAsContactWhatsapp,
        latitude: item.latitude,
        longitude: item.longitude,
        listingLanguage: item.listingLanguage,
        titleUr: item.titleUr,
        descriptionUr: item.descriptionUr,
        videoDurationSeconds: item.videoDurationSeconds,
        viewsCount: item.viewsCount,
        chatOnly: item.chatOnly,
        hidePhone: item.hidePhone,
        attributes: item.attributes,
      );
    }
    notifyListeners();
  }

  // -------------------------------------------------------------------------
  // Email OTP Verification
  // -------------------------------------------------------------------------

  Future<BackendActionResult> requestEmailOtp({String? email}) async {
    if (!BackendConfig.isApiEnabled) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Email OTP requires backend connection.',
      );
    }
    final resp = await _api.post('/api/v1/auth/otp/request', body: {
      if (email != null && email.trim().isNotEmpty) 'email': email.trim(),
    });
    return BackendActionResult(
      success: resp.ok,
      errorKey: resp.ok ? null : (resp.message ?? 'Could not send OTP.'),
    );
  }

  Future<BackendActionResult> verifyEmailOtp({
    required String code,
    String? email,
  }) async {
    if (!BackendConfig.isApiEnabled) {
      return const BackendActionResult(
        success: false,
        errorKey: 'Email OTP requires backend connection.',
      );
    }
    final resp = await _api.post('/api/v1/auth/otp/verify', body: {
      'code': code.trim(),
      if (email != null && email.trim().isNotEmpty) 'email': email.trim(),
    });
    return BackendActionResult(
      success: resp.ok,
      errorKey: resp.ok ? null : (resp.message ?? 'Invalid OTP code.'),
    );
  }
}

/// InheritedNotifier wrapper exposing [AppState] to the widget tree.
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({
    super.key,
    required AppState state,
    required super.child,
  }) : super(notifier: state);

  static AppState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppScope>();
    assert(scope != null, 'AppScope not found in widget tree');
    return scope!.notifier!;
  }
}
