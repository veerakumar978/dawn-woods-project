import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/customer_providers.dart';

class CustomerOrdersTab extends ConsumerWidget {
  const CustomerOrdersTab({super.key});

  Future<void> _cancelOrder(BuildContext context, WidgetRef ref, String orderId) async {
    try {
      await ref.read(apiClientProvider).post('/customer/orders/$orderId/cancel', data: {
        'reason': 'Cancelled by customer from app',
      });
      ref.invalidate(customerOrdersProvider);
      ref.invalidate(productsProvider);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Order cancelled & stock restored.')));
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _showReviewDialog(BuildContext context, WidgetRef ref, Map<String, dynamic> order) async {
    final items = (order['items'] as List?) ?? const [];
    if (items.isEmpty) return;
    final productId = (items.first as Map)['productId'].toString();
    double rating = 5;
    final commentCtrl = TextEditingController();

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => AlertDialog(
          title: const Text('Rate & Review'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(
                  5,
                  (i) => IconButton(
                    icon: Icon(i < rating ? Icons.star : Icons.star_border, color: Colors.amber),
                    onPressed: () => setModalState(() => rating = (i + 1).toDouble()),
                  ),
                ),
              ),
              TextField(
                controller: commentCtrl,
                maxLines: 3,
                decoration: const InputDecoration(labelText: 'Your feedback on craftsmanship & delivery'),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: () async {
                await ref.read(apiClientProvider).post('/customer/reviews', data: {
                  'productId': productId,
                  'orderId': order['_id'],
                  'rating': rating,
                  'comment': commentCtrl.text.trim(),
                });
                ref.invalidate(productsProvider);
                if (ctx.mounted) Navigator.pop(ctx);
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Review published!')));
                }
              },
              child: const Text('Submit'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ordersAsync = ref.watch(customerOrdersProvider);

    return RefreshIndicator(
      onRefresh: () async => ref.invalidate(customerOrdersProvider),
      child: ordersAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text(e.toString())),
        data: (orders) {
          if (orders.isEmpty) {
            return ListView(
              children: const [
                SizedBox(height: 120),
                Center(child: Icon(Icons.inventory_2_outlined, size: 56, color: AppColors.textMuted)),
                SizedBox(height: 12),
                Center(child: Text('No orders yet. Explore Dawn Woods catalog!')),
              ],
            );
          }

          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: orders.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (_, idx) {
              final o = orders[idx];
              final status = o['status']?.toString() ?? 'order_placed';
              final stageIdx = kOrderPipelineStages.indexOf(status);
              final items = ((o['items'] as List?) ?? const []).whereType<Map>().toList();
              final firstItem = items.isNotEmpty ? items.first : <String, dynamic>{};
              final canCancel = ['order_placed', 'vendor_accepted'].contains(status);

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
                            decoration: BoxDecoration(
                              color: orderStatusBg(status),
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: Text(
                              orderStatusLabel(status),
                              style: TextStyle(color: orderStatusColor(status), fontWeight: FontWeight.w800, fontSize: 11),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        '${firstItem['productName'] ?? 'Furniture'} ${items.length > 1 ? '(+${items.length - 1} more)' : ''}',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      Text('Vendor: ${o['vendorName'] ?? 'Dawn Woods Artisan'}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                      const SizedBox(height: 8),

                      Row(
                        children: [
                          Text(formatInrPaise((o['totalPaise'] as num?)?.toInt() ?? 0), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.primary, fontSize: 16)),
                          const Spacer(),
                          if (o['deliveryOtp'] != null && !['delivered', 'rejected', 'cancelled'].contains(status))
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: AppColors.primary,
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                'Delivery OTP: ${o['deliveryOtp']}',
                                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 12),
                              ),
                            ),
                        ],
                      ),

                      if (stageIdx >= 0) ...[
                        const SizedBox(height: 12),
                        Row(
                          children: List.generate(kOrderPipelineStages.length, (i) {
                            final done = i <= stageIdx;
                            return Expanded(
                              child: Container(
                                height: 5,
                                margin: const EdgeInsets.symmetric(horizontal: 2),
                                decoration: BoxDecoration(
                                  color: done ? AppColors.primary : AppColors.outline,
                                  borderRadius: BorderRadius.circular(4),
                                ),
                              ),
                            );
                          }),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Stage ${stageIdx + 1} of 7 · ${orderStatusLabel(status)}',
                          style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                        ),
                      ],

                      if (o['deliveryPartnerName'] != null) ...[
                        const SizedBox(height: 6),
                        Text('Fleet: ${o['deliveryPartnerName']}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.mapsBlue)),
                      ],

                      const SizedBox(height: 10),
                      Row(
                        children: [
                          if (canCancel)
                            OutlinedButton(
                              onPressed: () => _cancelOrder(context, ref, o['_id'].toString()),
                              child: const Text('Cancel Order'),
                            ),
                          if (status == 'delivered')
                            ElevatedButton.icon(
                              onPressed: () => _showReviewDialog(context, ref, o),
                              icon: const Icon(Icons.rate_review_outlined, size: 16),
                              label: const Text('Rate Product'),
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
}
