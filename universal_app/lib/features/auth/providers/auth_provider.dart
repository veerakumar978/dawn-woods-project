import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/token_storage.dart';
import '../data/auth_models.dart';

final tokenStorageProvider = Provider<TokenStorage>((ref) => TokenStorage());

final apiClientProvider = Provider<ApiClient>((ref) {
  final storage = ref.watch(tokenStorageProvider);
  return ApiClient(
    tokenStorage: storage,
    onSessionExpired: () => ref.read(authProvider.notifier).forceSignOut(),
  );
});

class AuthNotifier extends Notifier<AuthState> {
  @override
  AuthState build() {
    Future.microtask(_restoreSession);
    return const AuthState.initializing();
  }

  ApiClient get _api => ref.read(apiClientProvider);
  TokenStorage get _storage => ref.read(tokenStorageProvider);

  Future<void> _restoreSession() async {
    final access = await _storage.readAccessToken();
    final refresh = await _storage.readRefreshToken();
    if ((access == null || access.isEmpty) && (refresh == null || refresh.isEmpty)) {
      state = const AuthState.unauthenticated();
      return;
    }
    try {
      final data = await _api.get('/auth/me');
      final user = UnifiedUser.fromJson(data['user'] as Map<String, dynamic>);
      if (user.role == UserRole.admin) {
        await _storage.clear();
        state = const AuthState.unauthenticated(
          'Admin accounts sign in via the Dawn Woods Web Portal.',
        );
        return;
      }
      state = AuthState.authenticated(user);
    } catch (_) {
      await _storage.clear();
      state = const AuthState.unauthenticated();
    }
  }

  Future<void> loginWithPassword(String identifier, String password) async {
    state = state.copyWith(isBusy: true, errorMessage: null);
    try {
      final data = await _api.post(
        '/auth/login',
        data: {'identifier': identifier.trim(), 'password': password},
        skipAuth: true,
      );
      await _handleAuthSessionResponse(data);
    } on ApiException catch (e) {
      if (e.code == 'ACCOUNT_PENDING_APPROVAL') {
        state = AuthState.pendingApproval(e.message);
      } else if (e.code == 'ACCOUNT_BLOCKED') {
        state = AuthState.blocked(e.message);
      } else {
        state = AuthState.unauthenticated(e.message);
      }
    }
  }

  Future<String?> requestOtp(String identifier) async {
    state = state.copyWith(isBusy: true, errorMessage: null);
    try {
      final data = await _api.post(
        '/auth/otp/request',
        data: {'identifier': identifier.trim()},
        skipAuth: true,
      );
      state = state.copyWith(isBusy: false);
      return data['devOtp']?.toString();
    } on ApiException catch (e) {
      state = state.copyWith(isBusy: false, errorMessage: e.message);
      return null;
    }
  }

  Future<void> verifyOtp(String identifier, String otp) async {
    state = state.copyWith(isBusy: true, errorMessage: null);
    try {
      final data = await _api.post(
        '/auth/otp/verify',
        data: {'identifier': identifier.trim(), 'otp': otp.trim()},
        skipAuth: true,
      );
      await _handleAuthSessionResponse(data);
    } on ApiException catch (e) {
      if (e.code == 'ACCOUNT_PENDING_APPROVAL') {
        state = AuthState.pendingApproval(e.message);
      } else if (e.code == 'ACCOUNT_BLOCKED') {
        state = AuthState.blocked(e.message);
      } else {
        state = AuthState.unauthenticated(e.message);
      }
    }
  }

  Future<void> register(Map<String, dynamic> payload) async {
    state = state.copyWith(isBusy: true, errorMessage: null);
    try {
      final data = await _api.post('/auth/register', data: payload, skipAuth: true);
      final requiresApproval = data['requiresApproval'] == true;
      final userJson = data['user'] as Map<String, dynamic>?;
      if (requiresApproval) {
        final user = userJson != null ? UnifiedUser.fromJson(userJson) : null;
        state = AuthState.pendingApproval(
          data['message']?.toString() ??
              'Registration submitted! Awaiting Admin approval.',
          user: user,
        );
        return;
      }
      await _handleAuthSessionResponse(data);
    } on ApiException catch (e) {
      state = AuthState.unauthenticated(e.message);
    }
  }

  Future<void> _handleAuthSessionResponse(Map<String, dynamic> data) async {
    final user = UnifiedUser.fromJson(data['user'] as Map<String, dynamic>);
    if (user.role == UserRole.admin) {
      await _storage.clear();
      state = const AuthState.unauthenticated(
        'Admin accounts must sign in on the Dawn Woods Web Console.',
      );
      return;
    }
    final tokens = data['tokens'] as Map<String, dynamic>;
    await _storage.saveTokens(
      accessToken: tokens['accessToken'] as String,
      refreshToken: tokens['refreshToken'] as String,
      role: user.role.value,
    );
    state = AuthState.authenticated(user);
  }

  Future<void> refreshProfile() async {
    try {
      final data = await _api.get('/auth/me');
      final user = UnifiedUser.fromJson(data['user'] as Map<String, dynamic>);
      state = AuthState.authenticated(user);
    } catch (_) {}
  }

  Future<void> logout() async {
    final refresh = await _storage.readRefreshToken();
    try {
      if (refresh != null && refresh.isNotEmpty) {
        await _api.post('/auth/logout', data: {'refreshToken': refresh}, skipAuth: true);
      }
    } catch (_) {}
    await _storage.clear();
    state = const AuthState.unauthenticated();
  }

  void backToLogin() {
    state = const AuthState.unauthenticated();
  }

  void forceSignOut() {
    _storage.clear();
    state = const AuthState.unauthenticated('Session expired. Please sign in again.');
  }
}

final authProvider = NotifierProvider<AuthNotifier, AuthState>(AuthNotifier.new);
