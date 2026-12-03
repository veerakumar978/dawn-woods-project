import 'package:dawn_woods_app/core/network/token_storage.dart';
import 'package:dawn_woods_app/features/auth/data/auth_models.dart';
import 'package:dawn_woods_app/features/auth/providers/auth_provider.dart';
import 'package:dawn_woods_app/main.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _FakeTokenStorage extends TokenStorage {
  String? _access;
  String? _refresh;
  String? _role;

  @override
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
    String? role,
  }) async {
    _access = accessToken;
    _refresh = refreshToken;
    _role = role;
  }

  @override
  Future<String?> readAccessToken() async => _access;

  @override
  Future<String?> readRefreshToken() async => _refresh;

  @override
  Future<String?> readRole() async => _role;

  @override
  Future<void> clear() async {
    _access = null;
    _refresh = null;
    _role = null;
  }
}

class _FixedAuthNotifier extends AuthNotifier {
  final AuthState initial;
  _FixedAuthNotifier(this.initial);

  @override
  AuthState build() => initial;
}

void main() {
  testWidgets('Opens Unified Login screen when unauthenticated', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tokenStorageProvider.overrideWithValue(_FakeTokenStorage()),
        ],
        child: const DawnWoodsUniversalApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('DAWN WOODS'), findsOneWidget);
    expect(find.text('Sign In to Your Workspace'), findsOneWidget);
    expect(find.text('Customer'), findsOneWidget);
    expect(find.text('Vendor'), findsOneWidget);
    expect(find.text('Delivery'), findsOneWidget);
  });

  testWidgets('Routes vendor user directly to Vendor portal', (tester) async {
    const vendorUser = UnifiedUser(
      id: 'v1',
      name: 'Ramana Artisan',
      email: 'vendor@dawnwoods.com',
      mobileNumber: '+919848012345',
      role: UserRole.vendor,
      accountStatus: 'active',
      vendorProfile: {'businessName': 'Sri Venkateswara Wood Crafts'},
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tokenStorageProvider.overrideWithValue(_FakeTokenStorage()),
          authProvider.overrideWith(() => _FixedAuthNotifier(const AuthState.authenticated(vendorUser))),
        ],
        child: const DawnWoodsUniversalApp(),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('DAWN WOODS · VENDOR'), findsOneWidget);
    expect(find.text('Sri Venkateswara Wood Crafts'), findsOneWidget);
  });

  testWidgets('Routes delivery user directly to Delivery Fleet portal', (tester) async {
    const driverUser = UnifiedUser(
      id: 'd1',
      name: 'Karan Verma',
      email: 'driver@dawnwoods.com',
      mobileNumber: '+919876500111',
      role: UserRole.delivery,
      accountStatus: 'active',
      deliveryProfile: {'vehicleType': 'Tata Ace', 'isOnline': true},
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tokenStorageProvider.overrideWithValue(_FakeTokenStorage()),
          authProvider.overrideWith(() => _FixedAuthNotifier(const AuthState.authenticated(driverUser))),
        ],
        child: const DawnWoodsUniversalApp(),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('DAWN WOODS · FLEET'), findsOneWidget);
    expect(find.text('ON DUTY'), findsOneWidget);
  });
}
