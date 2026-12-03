import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/customer_models.dart';
import '../data/customer_providers.dart';
import 'checkout_screen.dart';
import 'customer_orders_tab.dart';
import 'product_detail_screen.dart';

class CustomerShellScreen extends ConsumerStatefulWidget {
  const CustomerShellScreen({super.key});

  @override
  ConsumerState<CustomerShellScreen> createState() => _CustomerShellScreenState();
}

class _CustomerShellScreenState extends ConsumerState<CustomerShellScreen> {
  int _tab = 0;
  String _selectedCategory = 'All';
  String _search = '';
  final _couponCtrl = TextEditingController();

  @override
  void dispose() {
    _couponCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);
    final cart = ref.watch(cartProvider);

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            const Icon(Icons.chair_rounded, color: AppColors.primary),
            const SizedBox(width: 8),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('DAWN WOODS', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900)),
                Text('Welcome, ${auth.user?.name ?? 'Guest'}', style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
              ],
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Refresh Catalog',
            icon: const Icon(Icons.refresh),
            onPressed: () {
              ref.invalidate(categoriesProvider);
              ref.invalidate(bannersProvider);
              ref.invalidate(productsProvider);
              ref.invalidate(customerOrdersProvider);
            },
          ),
        ],
      ),
      body: IndexedStack(
        index: _tab,
        children: [
          _buildHomeTab(),
          _buildCatalogTab(),
          _buildCartTab(),
          const CustomerOrdersTab(),
          _buildProfileTab(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: [
          const NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
          const NavigationDestination(icon: Icon(Icons.grid_view_outlined), selectedIcon: Icon(Icons.grid_view), label: 'Catalog'),
          NavigationDestination(
            icon: Badge(isLabelVisible: cart.itemCount > 0, label: Text('${cart.itemCount}'), child: const Icon(Icons.shopping_cart_outlined)),
            selectedIcon: const Icon(Icons.shopping_cart),
            label: 'Cart',
          ),
          const NavigationDestination(icon: Icon(Icons.local_shipping_outlined), selectedIcon: Icon(Icons.local_shipping), label: 'Orders'),
          const NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }

  Widget _buildHomeTab() {
    final bannersAsync = ref.watch(bannersProvider);
    final categoriesAsync = ref.watch(categoriesProvider);
    final productsAsync = ref.watch(productsProvider);

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(bannersProvider);
        ref.invalidate(categoriesProvider);
        ref.invalidate(productsProvider);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          bannersAsync.when(
            data: (banners) => SizedBox(
              height: 140,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: banners.length,
                separatorBuilder: (_, __) => const SizedBox(width: 12),
                itemBuilder: (_, i) {
                  final b = banners[i];
                  return Container(
                    width: 290,
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(18),
                      gradient: const LinearGradient(colors: [AppColors.primary, Color(0xFF2B5B46)]),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(color: AppColors.goldAccent, borderRadius: BorderRadius.circular(6)),
                          child: Text(b.badge, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.primary)),
                        ),
                        const SizedBox(height: 8),
                        Text(b.title, style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w900)),
                        const SizedBox(height: 4),
                        Text(b.subtitle, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xFFD9E6DE), fontSize: 12)),
                      ],
                    ),
                  );
                },
              ),
            ),
            loading: () => const SizedBox(height: 100, child: Center(child: CircularProgressIndicator())),
            error: (_, __) => const SizedBox.shrink(),
          ),
          const SizedBox(height: 18),

          const Text('Wooden Categories', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
          const SizedBox(height: 10),
          categoriesAsync.when(
            data: (cats) => SizedBox(
              height: 92,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: cats.length,
                separatorBuilder: (_, __) => const SizedBox(width: 10),
                itemBuilder: (_, i) {
                  final c = cats[i];
                  return InkWell(
                    onTap: () => setState(() {
                      _selectedCategory = c.slug;
                      _tab = 1;
                    }),
                    borderRadius: BorderRadius.circular(14),
                    child: Container(
                      width: 112,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.outline),
                      ),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(c.icon, style: const TextStyle(fontSize: 22)),
                          const SizedBox(height: 4),
                          Text(c.name, maxLines: 2, textAlign: TextAlign.center, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
            loading: () => const LinearProgressIndicator(),
            error: (e, _) => Text(e.toString()),
          ),
          const SizedBox(height: 18),

          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text('Featured Craftsmanship', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
              TextButton(onPressed: () => setState(() => _tab = 1), child: const Text('View All')),
            ],
          ),
          productsAsync.when(
            data: (products) => GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: 0.72,
              ),
              itemCount: products.length,
              itemBuilder: (_, i) => _productCard(products[i]),
            ),
            loading: () => const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
            error: (e, _) => Center(child: Text(e.toString())),
          ),
        ],
      ),
    );
  }

  Widget _buildCatalogTab() {
    final categoriesAsync = ref.watch(categoriesProvider);
    final productsAsync = ref.watch(productsProvider);

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: TextField(
            decoration: const InputDecoration(
              hintText: 'Search teak beds, sofas, idols, Kondapalli toys...',
              prefixIcon: Icon(Icons.search),
            ),
            onChanged: (v) => setState(() => _search = v.trim().toLowerCase()),
          ),
        ),
        categoriesAsync.when(
          data: (cats) => SizedBox(
            height: 44,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: const Text('All'),
                    selected: _selectedCategory == 'All',
                    onSelected: (_) => setState(() => _selectedCategory = 'All'),
                  ),
                ),
                ...cats.map((c) => Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(c.name),
                        selected: _selectedCategory == c.slug,
                        onSelected: (_) => setState(() => _selectedCategory = c.slug),
                      ),
                    )),
              ],
            ),
          ),
          loading: () => const SizedBox.shrink(),
          error: (_, __) => const SizedBox.shrink(),
        ),
        const SizedBox(height: 8),
        Expanded(
          child: productsAsync.when(
            data: (products) {
              final filtered = products.where((p) {
                final catOk = _selectedCategory == 'All' ||
                    p.category.toLowerCase() == _selectedCategory.toLowerCase() ||
                    p.categoryName.toLowerCase() == _selectedCategory.toLowerCase();
                final qOk = _search.isEmpty ||
                    p.title.toLowerCase().contains(_search) ||
                    p.material.toLowerCase().contains(_search) ||
                    p.vendorName.toLowerCase().contains(_search);
                return catOk && qOk;
              }).toList();

              if (filtered.isEmpty) {
                return const Center(child: Text('No matching products found.'));
              }
              return GridView.builder(
                padding: const EdgeInsets.all(16),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  mainAxisSpacing: 12,
                  crossAxisSpacing: 12,
                  childAspectRatio: 0.72,
                ),
                itemCount: filtered.length,
                itemBuilder: (_, i) => _productCard(filtered[i]),
              );
            },
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Center(child: Text(e.toString())),
          ),
        ),
      ],
    );
  }

  Widget _productCard(ProductModel p) {
    return InkWell(
      onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ProductDetailScreen(product: p))),
      borderRadius: BorderRadius.circular(16),
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: p.imageUrl != null && p.imageUrl!.isNotEmpty
                  ? Image.network(
                      p.imageUrl!,
                      width: double.infinity,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => Container(color: AppColors.surfaceVariant, child: const Center(child: Icon(Icons.chair_rounded, color: AppColors.primary))),
                    )
                  : Container(color: AppColors.surfaceVariant, child: const Center(child: Icon(Icons.chair_rounded, color: AppColors.primary))),
            ),
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(p.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                  const SizedBox(height: 2),
                  Text(p.material, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Text(formatInrRupees(p.effectivePrice), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.primary, fontSize: 14)),
                      const Spacer(),
                      const Icon(Icons.star_rounded, size: 14, color: Colors.amber),
                      Text(p.rating.toStringAsFixed(1), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildCartTab() {
    final cart = ref.watch(cartProvider);
    if (cart.items.isEmpty) {
      return const Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.shopping_cart_outlined, size: 60, color: AppColors.textMuted),
            SizedBox(height: 10),
            Text('Your cart is empty', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
          ],
        ),
      );
    }

    return Column(
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              ...cart.items.asMap().entries.map((entry) {
                final idx = entry.key;
                final item = entry.value;
                return Card(
                  margin: const EdgeInsets.only(bottom: 10),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(item.product.title, style: const TextStyle(fontWeight: FontWeight.w800)),
                              Text(item.product.vendorName, style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
                              if (item.woodMaterial != null)
                                Text('Custom Wood: ${item.woodMaterial}', style: const TextStyle(fontSize: 11, color: AppColors.secondary, fontWeight: FontWeight.w700)),
                              const SizedBox(height: 4),
                              Text(formatInrRupees(item.lineTotal), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.primary)),
                            ],
                          ),
                        ),
                        Row(
                          children: [
                            IconButton(onPressed: () => ref.read(cartProvider.notifier).updateQuantity(idx, -1), icon: const Icon(Icons.remove_circle_outline)),
                            Text('${item.quantity}', style: const TextStyle(fontWeight: FontWeight.w800)),
                            IconButton(onPressed: () => ref.read(cartProvider.notifier).updateQuantity(idx, 1), icon: const Icon(Icons.add_circle_outline)),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              }),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _couponCtrl,
                      decoration: const InputDecoration(hintText: 'Coupon code (e.g. TIRUPATI10)'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: () async {
                      try {
                        await ref.read(cartProvider.notifier).applyCoupon(_couponCtrl.text);
                        if (mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Coupon applied!')));
                        }
                      } catch (e) {
                        if (mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
                        }
                      }
                    },
                    child: const Text('Apply'),
                  ),
                ],
              ),
            ],
          ),
        ),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: const BoxDecoration(
            color: AppColors.surface,
            border: Border(top: BorderSide(color: AppColors.outline)),
          ),
          child: Column(
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text('Total', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                  Text(formatInrRupees(cart.total), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: AppColors.primary)),
                ],
              ),
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () async {
                    final wentToOrders = await Navigator.push<bool>(
                      context,
                      MaterialPageRoute(builder: (_) => const CheckoutScreen()),
                    );
                    if (wentToOrders == true && mounted) setState(() => _tab = 3);
                  },
                  child: const Text('Proceed to Checkout'),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildProfileTab() {
    final user = ref.watch(authProvider).user;
    final quotesAsync = ref.watch(customerQuotesProvider);
    final ticketsAsync = ref.watch(customerTicketsProvider);
    final notifsAsync = ref.watch(customerNotificationsProvider);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            leading: const CircleAvatar(backgroundColor: AppColors.primary, child: Icon(Icons.person, color: Colors.white)),
            title: Text(user?.name ?? '', style: const TextStyle(fontWeight: FontWeight.w800)),
            subtitle: Text('${user?.email ?? ''}\n${user?.mobileNumber ?? ''}'),
          ),
        ),
        const SizedBox(height: 16),

        const Text('Custom Quote Requests', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        quotesAsync.when(
          data: (quotes) => quotes.isEmpty
              ? const Text('No custom quote requests yet.', style: TextStyle(color: AppColors.textMuted))
              : Column(
                  children: quotes
                      .map((q) => Card(
                            margin: const EdgeInsets.only(bottom: 8),
                            child: ListTile(
                              title: Text(q['title']?.toString() ?? ''),
                              subtitle: Text('${q['woodMaterial']} · ${q['dimensions']} · Status: ${q['status']}'),
                              trailing: q['quotedPricePaise'] != null
                                  ? Text(formatInrPaise((q['quotedPricePaise'] as num).toInt()), style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primary))
                                  : null,
                            ),
                          ))
                      .toList(),
                ),
          loading: () => const LinearProgressIndicator(),
          error: (e, _) => Text(e.toString()),
        ),
        const SizedBox(height: 16),

        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text('Customer Support Tickets', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            TextButton(
              onPressed: _showCreateTicketDialog,
              child: const Text('+ Raise Ticket'),
            ),
          ],
        ),
        ticketsAsync.when(
          data: (tickets) => tickets.isEmpty
              ? const Text('No support tickets raised.', style: TextStyle(color: AppColors.textMuted))
              : Column(
                  children: tickets
                      .map((t) => Card(
                            margin: const EdgeInsets.only(bottom: 8),
                            child: ListTile(
                              title: Text(t['subject']?.toString() ?? ''),
                              subtitle: Text('${t['status']} ${t['adminReply'] != null ? '· Reply: ${t['adminReply']}' : ''}'),
                            ),
                          ))
                      .toList(),
                ),
          loading: () => const LinearProgressIndicator(),
          error: (e, _) => Text(e.toString()),
        ),
        const SizedBox(height: 16),

        const Text('Notifications', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        notifsAsync.when(
          data: (notifs) => notifs.isEmpty
              ? const Text('No notifications yet.', style: TextStyle(color: AppColors.textMuted))
              : Column(
                  children: notifs
                      .take(5)
                      .map((n) => Card(
                            margin: const EdgeInsets.only(bottom: 8),
                            child: ListTile(
                              leading: const Icon(Icons.notifications_none, color: AppColors.primary),
                              title: Text(n['title']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w700)),
                              subtitle: Text(n['body']?.toString() ?? ''),
                            ),
                          ))
                      .toList(),
                ),
          loading: () => const LinearProgressIndicator(),
          error: (e, _) => Text(e.toString()),
        ),
        const SizedBox(height: 24),

        OutlinedButton.icon(
          onPressed: () => ref.read(authProvider.notifier).logout(),
          icon: const Icon(Icons.logout),
          label: const Text('Sign Out'),
        ),
      ],
    );
  }

  Future<void> _showCreateTicketDialog() async {
    final subjectCtrl = TextEditingController();
    final msgCtrl = TextEditingController();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Raise Support Ticket'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: subjectCtrl, decoration: const InputDecoration(labelText: 'Subject')),
            const SizedBox(height: 8),
            TextField(controller: msgCtrl, maxLines: 3, decoration: const InputDecoration(labelText: 'Message')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              await ref.read(apiClientProvider).post('/customer/tickets', data: {
                'subject': subjectCtrl.text.trim(),
                'message': msgCtrl.text.trim(),
              });
              ref.invalidate(customerTicketsProvider);
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: const Text('Submit'),
          ),
        ],
      ),
    );
  }
}
