import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../features/auth/data/auth_models.dart';
import '../features/auth/presentation/account_status_screen.dart';
import '../features/auth/presentation/login_screen.dart';
import '../features/auth/presentation/register_screen.dart';
import '../features/auth/providers/auth_provider.dart';
import '../features/customer/presentation/customer_shell_screen.dart';
import '../features/delivery/presentation/delivery_shell_screen.dart';
import '../features/vendor/presentation/vendor_shell_screen.dart';

class _SplashScreen extends StatelessWidget {
  const _SplashScreen();

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircularProgressIndicator(),
            SizedBox(height: 14),
            Text('Loading Dawn Woods...', style: TextStyle(fontWeight: FontWeight.w700)),
          ],
        ),
      ),
    );
  }
}

final routerProvider = Provider<GoRouter>((ref) {
  final listenable = ValueNotifier<int>(0);
  ref.listen<AuthState>(authProvider, (_, __) => listenable.value++);

  return GoRouter(
    initialLocation: '/splash',
    refreshListenable: listenable,
    redirect: (context, state) {
      final auth = ref.read(authProvider);
      final loc = state.matchedLocation;

      if (auth.status == AuthStatus.initializing) {
        return loc == '/splash' ? null : '/splash';
      }

      if (auth.status == AuthStatus.pendingApproval || auth.status == AuthStatus.blocked) {
        return loc == '/account-status' ? null : '/account-status';
      }

      if (auth.status == AuthStatus.unauthenticated) {
        if (loc == '/login' || loc == '/register') return null;
        return '/login';
      }

      final targetHome = switch (auth.user?.role) {
        UserRole.vendor => '/vendor',
        UserRole.delivery => '/delivery',
        _ => '/customer',
      };

      if (loc == '/splash' || loc == '/login' || loc == '/register' || loc == '/account-status') {
        return targetHome;
      }
      if (!loc.startsWith(targetHome)) {
        return targetHome;
      }
      return null;
    },
    routes: [
      GoRoute(path: '/splash', builder: (_, __) => const _SplashScreen()),
      GoRoute(path: '/login', builder: (_, __) => const LoginScreen()),
      GoRoute(path: '/register', builder: (_, __) => const RegisterScreen()),
      GoRoute(path: '/account-status', builder: (_, __) => const AccountStatusScreen()),
      GoRoute(path: '/customer', builder: (_, __) => const CustomerShellScreen()),
      GoRoute(path: '/vendor', builder: (_, __) => const VendorShellScreen()),
      GoRoute(path: '/delivery', builder: (_, __) => const DeliveryShellScreen()),
    ],
  );
});
