import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../auth/providers/auth_provider.dart';
import 'customer_models.dart';

final categoriesProvider = FutureProvider<List<CategoryModel>>((ref) async {
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/categories', skipAuth: true);
  final list = (data['categories'] as List?) ?? const [];
  return list.whereType<Map>().map((e) => CategoryModel.fromJson(e.cast<String, dynamic>())).toList();
});

final woodMaterialsProvider = FutureProvider<List<WoodMaterialModel>>((ref) async {
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/wood-materials', skipAuth: true);
  final list = (data['woodMaterials'] as List?) ?? const [];
  return list.whereType<Map>().map((e) => WoodMaterialModel.fromJson(e.cast<String, dynamic>())).toList();
});

final bannersProvider = FutureProvider<List<BannerModel>>((ref) async {
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/banners', skipAuth: true);
  final list = (data['banners'] as List?) ?? const [];
  return list.whereType<Map>().map((e) => BannerModel.fromJson(e.cast<String, dynamic>())).toList();
});

final productsProvider = FutureProvider<List<ProductModel>>((ref) async {
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/products', query: {'limit': 100}, skipAuth: true);
  final list = (data['products'] as List?) ?? const [];
  return list.whereType<Map>().map((e) => ProductModel.fromJson(e.cast<String, dynamic>())).toList();
});

class CartState {
  final List<CartItemModel> items;
  final String? couponCode;
  final double discountRupees;

  const CartState({
    this.items = const [],
    this.couponCode,
    this.discountRupees = 0,
  });

  double get subtotal => items.fold(0, (sum, i) => sum + i.lineTotal);
  double get total => (subtotal - discountRupees).clamp(0, double.infinity);
  int get itemCount => items.fold(0, (sum, i) => sum + i.quantity);

  CartState copyWith({
    List<CartItemModel>? items,
    String? couponCode,
    double? discountRupees,
    bool clearCoupon = false,
  }) =>
      CartState(
        items: items ?? this.items,
        couponCode: clearCoupon ? null : (couponCode ?? this.couponCode),
        discountRupees: clearCoupon ? 0 : (discountRupees ?? this.discountRupees),
      );
}

class CartNotifier extends Notifier<CartState> {
  @override
  CartState build() => const CartState();

  void addItem(CartItemModel item) {
    final idx = state.items.indexWhere(
      (i) =>
          i.product.id == item.product.id &&
          i.selectedColor == item.selectedColor &&
          i.woodMaterial == item.woodMaterial &&
          i.customDimensions == item.customDimensions,
    );
    if (idx >= 0) {
      final updated = [...state.items];
      updated[idx] = updated[idx].copyWith(quantity: updated[idx].quantity + item.quantity);
      state = state.copyWith(items: updated, clearCoupon: true);
    } else {
      state = state.copyWith(items: [...state.items, item], clearCoupon: true);
    }
  }

  void updateQuantity(int index, int delta) {
    if (index < 0 || index >= state.items.length) return;
    final nextQty = state.items[index].quantity + delta;
    final updated = [...state.items];
    if (nextQty <= 0) {
      updated.removeAt(index);
    } else {
      updated[index] = updated[index].copyWith(quantity: nextQty);
    }
    state = state.copyWith(items: updated, clearCoupon: true);
  }

  Future<String?> applyCoupon(String code) async {
    final api = ref.read(apiClientProvider);
    final subtotalPaise = (state.subtotal * 100).round();
    final data = await api.post(
      '/coupons/validate',
      data: {'code': code.trim().toUpperCase(), 'subtotalPaise': subtotalPaise},
      skipAuth: true,
    );
    final coupon = data['coupon'] as Map<String, dynamic>?;
    if (coupon == null) return 'Invalid coupon';
    final discountPaise = (coupon['discountPaise'] as num?)?.toInt() ?? 0;
    state = state.copyWith(
      couponCode: coupon['code']?.toString(),
      discountRupees: discountPaise / 100,
    );
    return null;
  }

  void removeCoupon() => state = state.copyWith(clearCoupon: true);
  void clear() => state = const CartState();
}

final cartProvider = NotifierProvider<CartNotifier, CartState>(CartNotifier.new);

final customerOrdersProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/customer/orders');
  return ((data['orders'] as List?) ?? const []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
});

final customerAddressesProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/customer/addresses');
  return ((data['addresses'] as List?) ?? const []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
});

final customerQuotesProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/customer/custom-quotes');
  return ((data['quotes'] as List?) ?? const []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
});

final customerTicketsProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/customer/tickets');
  return ((data['tickets'] as List?) ?? const []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
});

final customerNotificationsProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  ref.watch(authProvider.select((s) => s.user?.id));
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/customer/notifications');
  return ((data['notifications'] as List?) ?? const []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
});
