import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../auth/providers/auth_provider.dart';

final deliveryOrdersProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  final data = await ref.watch(apiClientProvider).get('/delivery/orders');
  return ((data['orders'] as List?) ?? const []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
});

final deliveryEarningsProvider = FutureProvider<Map<String, dynamic>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get('/delivery/earnings');
});
