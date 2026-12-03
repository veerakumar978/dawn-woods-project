import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../auth/providers/auth_provider.dart';
import '../../customer/data/customer_providers.dart';
import '../data/vendor_providers.dart';

class VendorShellScreen extends ConsumerStatefulWidget {
  const VendorShellScreen({super.key});

  @override
  ConsumerState<VendorShellScreen> createState() => _VendorShellScreenState();
}

class _VendorShellScreenState extends ConsumerState<VendorShellScreen> {
  int _tab = 0;

  void _refreshAll() {
    ref.invalidate(vendorDashboardProvider);
    ref.invalidate(vendorProductsProvider);
    ref.invalidate(vendorOrdersProvider);
    ref.invalidate(vendorQuotesProvider);
    ref.invalidate(vendorEarningsProvider);
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final businessName = user?.vendorProfile['businessName']?.toString() ?? user?.name ?? 'Vendor Studio';

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('DAWN WOODS · VENDOR', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900)),
            Text(businessName, style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
          ],
        ),
        actions: [
          IconButton(icon: const Icon(Icons.refresh), onPressed: _refreshAll),
        ],
      ),
      body: IndexedStack(
        index: _tab,
        children: [
          _buildDashboardTab(),
          _buildProductsTab(),
          _buildOrdersTab(),
          _buildQuotesAndEarningsTab(),
        ],
      ),
      floatingActionButton: _tab == 1
          ? FloatingActionButton.extended(
              backgroundColor: AppColors.primary,
              foregroundColor: Colors.white,
              onPressed: () => _showProductDialog(),
              icon: const Icon(Icons.add),
              label: const Text('Add Product'),
            )
          : null,
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.dashboard_outlined), selectedIcon: Icon(Icons.dashboard), label: 'Dashboard'),
          NavigationDestination(icon: Icon(Icons.inventory_2_outlined), selectedIcon: Icon(Icons.inventory_2), label: 'Products'),
          NavigationDestination(icon: Icon(Icons.receipt_long_outlined), selectedIcon: Icon(Icons.receipt_long), label: 'Orders'),
          NavigationDestination(icon: Icon(Icons.account_balance_wallet_outlined), selectedIcon: Icon(Icons.account_balance_wallet), label: 'Earnings'),
        ],
      ),
    );
  }

  Widget _buildDashboardTab() {
    final dashAsync = ref.watch(vendorDashboardProvider);

    return RefreshIndicator(
      onRefresh: () async => _refreshAll(),
      child: dashAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text(e.toString())),
        data: (data) {
          final counts = (data['orderCounts'] as Map?)?.cast<String, dynamic>() ?? {};
          final fin = (data['financials'] as Map?)?.cast<String, dynamic>() ?? {};

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Row(
                children: [
                  Expanded(child: _kpiCard('Total Orders', '${counts['total'] ?? 0}', AppColors.primary)),
                  const SizedBox(width: 10),
                  Expanded(child: _kpiCard('New Pending', '${counts['order_placed'] ?? 0}', AppColors.warning)),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(child: _kpiCard('Net Earnings', formatInrPaise((fin['netEarningsPaise'] as num?)?.toInt() ?? 0), AppColors.success)),
                  const SizedBox(width: 10),
                  Expanded(child: _kpiCard('Pending Payout', formatInrPaise((fin['pendingSettlementPaise'] as num?)?.toInt() ?? 0), AppColors.secondary)),
                ],
              ),
              const SizedBox(height: 12),
              Card(
                child: ListTile(
                  leading: const Icon(Icons.inventory_outlined, color: AppColors.primary),
                  title: Text('Catalog Products: ${data['productCount'] ?? 0}'),
                  subtitle: Text('Low-stock alerts: ${data['lowStockCount'] ?? 0} · Commission: ${fin['commissionRate'] ?? 15}%'),
                ),
              ),
              const SizedBox(height: 16),
              OutlinedButton.icon(
                onPressed: () => ref.read(authProvider.notifier).logout(),
                icon: const Icon(Icons.logout),
                label: const Text('Sign Out'),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _kpiCard(String label, String value, Color color) => Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: const TextStyle(fontSize: 12, color: AppColors.textMuted, fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              Text(value, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: color)),
            ],
          ),
        ),
      );

  Widget _buildProductsTab() {
    final productsAsync = ref.watch(vendorProductsProvider);
    return RefreshIndicator(
      onRefresh: () async => ref.invalidate(vendorProductsProvider),
      child: productsAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text(e.toString())),
        data: (products) => ListView.separated(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 84),
          itemCount: products.length,
          separatorBuilder: (_, __) => const SizedBox(height: 10),
          itemBuilder: (_, idx) {
            final p = products[idx];
            final approval = p['approvalStatus']?.toString() ?? 'pending_review';
            return Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(p['title']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                              Text('${p['categoryName'] ?? p['category']} · Stock: ${p['stockQuantity']}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                          decoration: BoxDecoration(
                            color: approval == 'approved' ? AppColors.successBg : AppColors.warningBg,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            approval.toUpperCase(),
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              color: approval == 'approved' ? AppColors.success : AppColors.warning,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Text(formatInrRupees((p['discountPrice'] ?? p['price'] ?? 0) as num), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.primary)),
                        const Spacer(),
                        TextButton.icon(
                          onPressed: () => _uploadProductImage(p['_id'].toString()),
                          icon: const Icon(Icons.image_outlined, size: 16),
                          label: const Text('Photo'),
                        ),
                        TextButton(
                          onPressed: () => _showProductDialog(existing: p),
                          child: const Text('Edit / Stock'),
                        ),
                        IconButton(
                          tooltip: 'Delete Product',
                          icon: const Icon(Icons.delete_outline, color: AppColors.danger, size: 20),
                          onPressed: () async {
                            await ref.read(apiClientProvider).delete('/vendor/products/${p['_id']}');
                            _refreshAll();
                          },
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Future<void> _uploadProductImage(String productId) async {
    final picker = ImagePicker();
    final file = await picker.pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
    if (file == null) return;
    try {
      final bytes = await file.readAsBytes();
      final formData = FormData.fromMap({
        'image': MultipartFile.fromBytes(bytes, filename: file.name),
      });
      await ref.read(apiClientProvider).post('/vendor/products/$productId/image', data: formData);
      ref.invalidate(vendorProductsProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Product image uploaded!')));
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _showProductDialog({Map<String, dynamic>? existing}) async {
    final categories = ref.read(categoriesProvider).valueOrNull ?? const [];
    final titleCtrl = TextEditingController(text: existing?['title']?.toString() ?? '');
    final descCtrl = TextEditingController(text: existing?['description']?.toString() ?? '');
    final priceCtrl = TextEditingController(text: existing?['price']?.toString() ?? '');
    final stockCtrl = TextEditingController(text: existing?['stockQuantity']?.toString() ?? '5');
    final matCtrl = TextEditingController(text: existing?['material']?.toString() ?? 'Burma Teak (Grade A)');
    final dimCtrl = TextEditingController(text: existing?['dimensions']?.toString() ?? '72" x 36" x 30"');
    String categorySlug = existing?['category']?.toString() ??
        (categories.isNotEmpty ? categories.first.slug : 'wooden-furniture');

    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(existing == null ? 'Add New Product (Requires Admin QC)' : 'Edit Product & Stock'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Product Title')),
              const SizedBox(height: 8),
              if (categories.isNotEmpty)
                DropdownButtonFormField<String>(
                  value: categories.any((c) => c.slug == categorySlug) ? categorySlug : categories.first.slug,
                  decoration: const InputDecoration(labelText: 'Category'),
                  items: categories.map((c) => DropdownMenuItem(value: c.slug, child: Text(c.name))).toList(),
                  onChanged: (v) => categorySlug = v ?? categorySlug,
                ),
              const SizedBox(height: 8),
              TextField(controller: priceCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Price (₹)')),
              const SizedBox(height: 8),
              TextField(controller: stockCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Stock Quantity')),
              const SizedBox(height: 8),
              TextField(controller: matCtrl, decoration: const InputDecoration(labelText: 'Wood Material')),
              const SizedBox(height: 8),
              TextField(controller: dimCtrl, decoration: const InputDecoration(labelText: 'Dimensions')),
              const SizedBox(height: 8),
              TextField(controller: descCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Description')),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              final payload = {
                'title': titleCtrl.text.trim(),
                'category': categorySlug,
                'categoryName': categories.where((c) => c.slug == categorySlug).firstOrNull?.name ?? categorySlug,
                'description': descCtrl.text.trim().isEmpty ? 'Handcrafted Dawn Woods piece.' : descCtrl.text.trim(),
                'price': double.tryParse(priceCtrl.text.trim()) ?? 0,
                'stockQuantity': int.tryParse(stockCtrl.text.trim()) ?? 0,
                'material': matCtrl.text.trim(),
                'dimensions': dimCtrl.text.trim(),
              };
              final api = ref.read(apiClientProvider);
              if (existing == null) {
                await api.post('/vendor/products', data: payload);
              } else {
                await api.patch('/vendor/products/${existing['_id']}', data: payload);
              }
              _refreshAll();
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }

  Widget _buildOrdersTab() {
    final ordersAsync = ref.watch(vendorOrdersProvider);
    return RefreshIndicator(
      onRefresh: () async => ref.invalidate(vendorOrdersProvider),
      child: ordersAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text(e.toString())),
        data: (orders) {
          if (orders.isEmpty) return const Center(child: Text('No orders assigned to your workshop yet.'));
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: orders.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (_, idx) {
              final o = orders[idx];
              final status = o['status']?.toString() ?? '';
              final version = (o['version'] as num?)?.toInt() ?? 0;
              final customer = (o['customerSnapshot'] as Map?) ?? {};
              final items = ((o['items'] as List?) ?? const []).whereType<Map>().toList();

              return Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(o['orderNumber']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
                          const Spacer(),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(color: orderStatusBg(status), borderRadius: BorderRadius.circular(16)),
                            child: Text(orderStatusLabel(status), style: TextStyle(color: orderStatusColor(status), fontWeight: FontWeight.w800, fontSize: 11)),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text('Customer: ${customer['name'] ?? ''} · ${formatInrPaise((o['totalPaise'] as num?)?.toInt() ?? 0)}', style: const TextStyle(fontWeight: FontWeight.w700)),
                      ...items.map((it) => Text('• ${it['quantity']}x ${it['productName']} ${it['customSpecs'] != null ? '(Custom)' : ''}', style: const TextStyle(fontSize: 12.5, color: AppColors.textSecondary))),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        children: [
                          if (status == 'order_placed') ...[
                            ElevatedButton(
                              onPressed: () => _advanceOrder(o['_id'].toString(), 'vendor_accepted', version),
                              child: const Text('Accept Order'),
                            ),
                            OutlinedButton(
                              onPressed: () => _advanceOrder(o['_id'].toString(), 'rejected', version),
                              child: const Text('Reject'),
                            ),
                          ],
                          if (status == 'vendor_accepted')
                            ElevatedButton(
                              onPressed: () => _advanceOrder(o['_id'].toString(), 'preparing', version),
                              child: const Text('Start Crafting'),
                            ),
                          if (status == 'preparing')
                            ElevatedButton(
                              onPressed: () => _advanceOrder(o['_id'].toString(), 'ready_for_pickup', version),
                              child: const Text('Mark Ready for Admin QC'),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }

  Future<void> _advanceOrder(String id, String nextStatus, int expectedVersion) async {
    try {
      await ref.read(apiClientProvider).patch('/vendor/orders/$id/status', data: {
        'status': nextStatus,
        'expectedVersion': expectedVersion,
      });
      _refreshAll();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Widget _buildQuotesAndEarningsTab() {
    final earningsAsync = ref.watch(vendorEarningsProvider);
    final quotesAsync = ref.watch(vendorQuotesProvider);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        earningsAsync.when(
          data: (data) {
            final s = (data['summary'] as Map?) ?? {};
            return Card(
              color: AppColors.primaryContainer,
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Earnings & Weekly Settlement Ledger', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: AppColors.primary)),
                    const SizedBox(height: 10),
                    Text('Gross Sales: ${formatInrPaise((s['totalSalesPaise'] as num?)?.toInt() ?? 0)}'),
                    Text('Platform Commission: ${formatInrPaise((s['totalCommissionPaise'] as num?)?.toInt() ?? 0)}'),
                    Text('Net Vendor Earnings: ${formatInrPaise((s['totalEarningsPaise'] as num?)?.toInt() ?? 0)}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('Settled (Delivered): ${formatInrPaise((s['paidPaise'] as num?)?.toInt() ?? 0)} · Pending: ${formatInrPaise((s['pendingPaise'] as num?)?.toInt() ?? 0)}'),
                  ],
                ),
              ),
            );
          },
          loading: () => const LinearProgressIndicator(),
          error: (e, _) => Text(e.toString()),
        ),
        const SizedBox(height: 18),

        const Text('Custom Furniture Quote Requests', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
        const SizedBox(height: 8),
        quotesAsync.when(
          data: (quotes) => quotes.isEmpty
              ? const Text('No custom quote requests pending.', style: TextStyle(color: AppColors.textMuted))
              : Column(
                  children: quotes
                      .map((q) => Card(
                            margin: const EdgeInsets.only(bottom: 10),
                            child: ListTile(
                              title: Text(q['title']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w800)),
                              subtitle: Text('${q['customerName']} · ${q['woodMaterial']} · ${q['dimensions']}\nStatus: ${q['status']}'),
                              trailing: ElevatedButton(
                                onPressed: () => _showQuoteReplyDialog(q['_id'].toString()),
                                child: const Text('Quote'),
                              ),
                            ),
                          ))
                      .toList(),
                ),
          loading: () => const LinearProgressIndicator(),
          error: (e, _) => Text(e.toString()),
        ),
      ],
    );
  }

  Future<void> _showQuoteReplyDialog(String quoteId) async {
    final priceCtrl = TextEditingController();
    final notesCtrl = TextEditingController();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Send Custom Quote'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: priceCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Quoted Price (₹)')),
            const SizedBox(height: 8),
            TextField(controller: notesCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Artisan Notes / Lead Time')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              final rupees = double.tryParse(priceCtrl.text.trim()) ?? 0;
              await ref.read(apiClientProvider).patch('/vendor/custom-quotes/$quoteId', data: {
                'status': 'quoted',
                'quotedPricePaise': (rupees * 100).round(),
                'vendorNotes': notesCtrl.text.trim(),
              });
              _refreshAll();
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: const Text('Send Quote'),
          ),
        ],
      ),
    );
  }
}
