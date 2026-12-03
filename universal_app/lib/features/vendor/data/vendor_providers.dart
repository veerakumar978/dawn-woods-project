import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../auth/providers/auth_provider.dart';

final vendorDashboardProvider = FutureProvider<Map<String, dynamic>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get('/vendor/dashboard');
});

final vendorProductsProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  final data = await ref.watch(apiClientProvider).get('/vendor/products');
  return ((data['products'] as List?) ?? const []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
});

final vendorOrdersProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  final data = await ref.watch(apiClientProvider).get('/vendor/orders');
  return ((data['orders'] as List?) ?? const []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
});

final vendorQuotesProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  final data = await ref.watch(apiClientProvider).get('/vendor/custom-quotes');
  return ((data['quotes'] as List?) ?? const []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
});

final vendorEarningsProvider = FutureProvider<Map<String, dynamic>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get('/vendor/earnings');
});
