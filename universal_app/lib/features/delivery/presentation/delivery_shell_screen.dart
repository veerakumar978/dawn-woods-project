import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/delivery_providers.dart';

class DeliveryShellScreen extends ConsumerStatefulWidget {
  const DeliveryShellScreen({super.key});

  @override
  ConsumerState<DeliveryShellScreen> createState() => _DeliveryShellScreenState();
}

class _DeliveryShellScreenState extends ConsumerState<DeliveryShellScreen> {
  int _tab = 0;

  void _refreshAll() {
    ref.invalidate(deliveryOrdersProvider);
    ref.invalidate(deliveryEarningsProvider);
    ref.read(authProvider.notifier).refreshProfile();
  }

  Future<void> _launchMaps(Map<String, dynamic>? navigation) async {
    if (navigation == null) return;
    final androidUrl = navigation['androidIntentUrl']?.toString();
    final universalUrl = navigation['universalUrl']?.toString();

    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android && androidUrl != null) {
      final uri = Uri.parse(androidUrl);
      if (await canLaunchUrl(uri)) {
        await launchUrl(uri, mode: LaunchMode.externalApplication);
        return;
      }
    }
    if (universalUrl != null) {
      await launchUrl(Uri.parse(universalUrl), mode: LaunchMode.externalApplication);
    }
  }

  Future<void> _startTransit(String orderId) async {
    try {
      await ref.read(apiClientProvider).put('/delivery/orders/$orderId/out-for-delivery');
      _refreshAll();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _verifyOtpDialog(String orderId, String orderNumber, int codDuePaise) async {
    final otpCtrl = TextEditingController();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Verify Delivery OTP ($orderNumber)'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (codDuePaise > 0)
              Container(
                padding: const EdgeInsets.all(10),
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(color: AppColors.warningBg, borderRadius: BorderRadius.circular(8)),
                child: Text(
                  'Collect COD Balance: ${formatInrPaise(codDuePaise)} before entering OTP!',
                  style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF92400E)),
                ),
              ),
            TextField(
              controller: otpCtrl,
              keyboardType: TextInputType.number,
              maxLength: 4,
              decoration: const InputDecoration(labelText: '4-Digit Customer OTP'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ref.read(apiClientProvider).post('/delivery/orders/$orderId/verify-otp', data: {
                  'otp': otpCtrl.text.trim(),
                });
                _refreshAll();
                if (ctx.mounted) Navigator.pop(ctx);
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Delivered & Wallet Credited!'), backgroundColor: AppColors.success),
                  );
                }
              } catch (e) {
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
                }
              }
            },
            child: const Text('Confirm Delivery'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final dp = user?.deliveryProfile ?? {};
    final isOnline = dp['isOnline'] == true;

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('DAWN WOODS · FLEET', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900)),
            Text('${user?.name ?? 'Partner'} · ${dp['vehicleType'] ?? ''}', style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
          ],
        ),
        actions: [
          FilterChip(
            label: Text(isOnline ? 'ON DUTY' : 'OFFLINE', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: isOnline ? AppColors.success : AppColors.textSecondary)),
            selected: isOnline,
            onSelected: (_) async {
              await ref.read(apiClientProvider).put('/delivery/toggle-status');
              ref.read(authProvider.notifier).refreshProfile();
            },
          ),
          IconButton(icon: const Icon(Icons.refresh), onPressed: _refreshAll),
        ],
      ),
      body: IndexedStack(
        index: _tab,
        children: [
          _buildOrdersTab(),
          _buildEarningsTab(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.local_shipping_outlined), selectedIcon: Icon(Icons.local_shipping), label: 'Assigned Deliveries'),
          NavigationDestination(icon: Icon(Icons.account_balance_wallet_outlined), selectedIcon: Icon(Icons.account_balance_wallet), label: 'Earnings & Profile'),
        ],
      ),
    );
  }

  Widget _buildOrdersTab() {
    final ordersAsync = ref.watch(deliveryOrdersProvider);
    return RefreshIndicator(
      onRefresh: () async => _refreshAll(),
      child: ordersAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text(e.toString())),
        data: (orders) {
          if (orders.isEmpty) {
            return ListView(
              children: const [
                SizedBox(height: 120),
                Center(child: Icon(Icons.local_shipping_outlined, size: 56, color: AppColors.textMuted)),
                SizedBox(height: 10),
                Center(child: Text('No deliveries assigned yet. Admin assigns orders from Web Portal.')),
              ],
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: orders.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (_, idx) {
              final o = orders[idx];
              final status = o['status']?.toString() ?? '';
              final addr = (o['deliveryAddressSnapshot'] as Map?) ?? {};
              final cust = (o['customerSnapshot'] as Map?) ?? {};
              final items = ((o['items'] as List?) ?? const []).whereType<Map>().toList();
              final nav = (o['navigation'] as Map?)?.cast<String, dynamic>();
              final codDue = (o['balanceDuePaise'] as num?)?.toInt() ?? 0;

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
                      const SizedBox(height: 6),
                      Text('Customer: ${cust['name'] ?? ''} (${cust['phone'] ?? ''})', style: const TextStyle(fontWeight: FontWeight.w700)),
                      Text('📍 ${addr['addressLine'] ?? ''}, ${addr['city'] ?? ''} - ${addr['postalCode'] ?? ''}', style: const TextStyle(fontSize: 12.5, color: AppColors.textSecondary)),
                      const SizedBox(height: 6),
                      ...items.map((it) => Text('• ${it['quantity']}x ${it['productName']} (${it['weightKg'] ?? 25} kg)', style: const TextStyle(fontSize: 12))),
                      if (codDue > 0) ...[
                        const SizedBox(height: 6),
                        Text('COD to Collect: ${formatInrPaise(codDue)}', style: const TextStyle(color: AppColors.warning, fontWeight: FontWeight.w900)),
                      ],
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(backgroundColor: AppColors.mapsBlue),
                            onPressed: () => _launchMaps(nav),
                            icon: const Icon(Icons.navigation_outlined, size: 18),
                            label: const Text('Maps Nav'),
                          ),
                          if ((cust['phone']?.toString() ?? '').isNotEmpty)
                            OutlinedButton.icon(
                              onPressed: () => launchUrl(Uri.parse('tel:${cust['phone']}')),
                              icon: const Icon(Icons.call_outlined, size: 18),
                              label: const Text('Call'),
                            ),
                          if (['received_by_admin', 'ready_for_pickup'].contains(status))
                            ElevatedButton(
                              onPressed: () => _startTransit(o['_id'].toString()),
                              child: const Text('Start Delivery'),
                            ),
                          if (status == 'out_for_delivery')
                            ElevatedButton.icon(
                              style: ElevatedButton.styleFrom(backgroundColor: AppColors.success),
                              onPressed: () => _verifyOtpDialog(o['_id'].toString(), o['orderNumber'].toString(), codDue),
                              icon: const Icon(Icons.verified_outlined, size: 18),
                              label: const Text('Enter 4-Digit OTP'),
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

  Widget _buildEarningsTab() {
    final earnAsync = ref.watch(deliveryEarningsProvider);
    final user = ref.watch(authProvider).user;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        earnAsync.when(
          data: (data) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Card(
                color: AppColors.primary,
                child: Padding(
                  padding: const EdgeInsets.all(18),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Wallet Balance', style: TextStyle(color: Color(0xFFD9E6DE))),
                      const SizedBox(height: 4),
                      Text(formatInrPaise((data['walletBalancePaise'] as num?)?.toInt() ?? 0), style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 8),
                      Text('Today: ${formatInrPaise((data['todayEarningsPaise'] as num?)?.toInt() ?? 0)} · Total Deliveries: ${data['totalDeliveries'] ?? 0}', style: const TextStyle(color: AppColors.goldAccent, fontWeight: FontWeight.w700)),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              const Text('Completed Deliveries', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
              const SizedBox(height: 8),
              ...((data['deliveries'] as List?) ?? const []).whereType<Map>().map((d) => Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      title: Text('${d['orderNumber']} · ${d['customerName']}'),
                      trailing: Text(formatInrPaise((d['payoutPaise'] as num?)?.toInt() ?? 0), style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.success)),
                    ),
                  )),
            ],
          ),
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (e, _) => Text(e.toString()),
        ),
        const SizedBox(height: 16),
        Card(
          child: ListTile(
            title: Text(user?.name ?? ''),
            subtitle: Text('${user?.email ?? ''} · ${user?.deliveryProfile['vehicleNumber'] ?? ''}'),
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
  }
}
