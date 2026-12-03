import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/customer_providers.dart';

class CheckoutScreen extends ConsumerStatefulWidget {
  const CheckoutScreen({super.key});

  @override
  ConsumerState<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends ConsumerState<CheckoutScreen> {
  String _paymentMethod = 'cod';
  final double _partialPct = 30;
  String _deliverySlot = '11:00 AM - 01:00 PM (White-Glove)';
  int _selectedAddrIdx = 0;
  bool _submitting = false;
  final _notesCtrl = TextEditingController();

  @override
  void dispose() {
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _showAddAddressDialog() async {
    final labelCtrl = TextEditingController(text: 'Home');
    final nameCtrl = TextEditingController(text: ref.read(authProvider).user?.name ?? '');
    final phoneCtrl = TextEditingController(text: ref.read(authProvider).user?.mobileNumber ?? '');
    final lineCtrl = TextEditingController();
    final cityCtrl = TextEditingController(text: 'Tirupati');
    final stateCtrl = TextEditingController(text: 'Andhra Pradesh');
    final pinCtrl = TextEditingController(text: '517501');

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add Delivery Address'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: labelCtrl, decoration: const InputDecoration(labelText: 'Label (Home/Office)')),
              const SizedBox(height: 8),
              TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Recipient Name')),
              const SizedBox(height: 8),
              TextField(controller: phoneCtrl, decoration: const InputDecoration(labelText: 'Phone')),
              const SizedBox(height: 8),
              TextField(controller: lineCtrl, decoration: const InputDecoration(labelText: 'Address Line')),
              const SizedBox(height: 8),
              TextField(controller: cityCtrl, decoration: const InputDecoration(labelText: 'City')),
              const SizedBox(height: 8),
              TextField(controller: stateCtrl, decoration: const InputDecoration(labelText: 'State')),
              const SizedBox(height: 8),
              TextField(controller: pinCtrl, decoration: const InputDecoration(labelText: 'PIN Code')),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              await ref.read(apiClientProvider).post('/customer/addresses', data: {
                'label': labelCtrl.text.trim(),
                'recipientName': nameCtrl.text.trim(),
                'phone': phoneCtrl.text.trim(),
                'addressLine': lineCtrl.text.trim(),
                'city': cityCtrl.text.trim(),
                'state': stateCtrl.text.trim(),
                'postalCode': pinCtrl.text.trim(),
                'isDefault': true,
              });
              if (ctx.mounted) Navigator.pop(ctx, true);
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (saved == true) ref.invalidate(customerAddressesProvider);
  }

  Future<void> _placeOrder(List<Map<String, dynamic>> addresses) async {
    if (addresses.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Please add a delivery address first.')));
      return;
    }
    final cart = ref.read(cartProvider);
    if (cart.items.isEmpty) return;
    final addr = addresses[_selectedAddrIdx.clamp(0, addresses.length - 1)];

    setState(() => _submitting = true);
    try {
      final data = await ref.read(apiClientProvider).post('/customer/checkout', data: {
        'items': cart.items.map((item) => {
              'productId': item.product.id,
              'quantity': item.quantity,
              if (item.selectedColor != null) 'selectedColor': item.selectedColor,
              if (item.isCustomized)
                'customSpecs': {
                  if (item.woodMaterial != null) 'woodMaterial': item.woodMaterial,
                  if (item.customDimensions != null) 'dimensions': item.customDimensions,
                  if (item.polishFinish != null) 'polishFinish': item.polishFinish,
                  if (item.fabric != null) 'fabric': item.fabric,
                  if (item.designNotes != null) 'designNotes': item.designNotes,
                },
            }).toList(),
        'deliveryAddress': {
          'label': addr['label'] ?? 'Home',
          'recipientName': addr['recipientName'],
          'phone': addr['phone'],
          'addressLine': addr['addressLine'],
          'city': addr['city'],
          'state': addr['state'],
          'postalCode': addr['postalCode'],
          if (addr['landmark'] != null) 'landmark': addr['landmark'],
        },
        'paymentMethod': _paymentMethod,
        if (_paymentMethod == 'partial') 'partialAdvancePercent': _partialPct,
        if (cart.couponCode != null) 'couponCode': cart.couponCode,
        'deliverySlot': _deliverySlot,
        if (_notesCtrl.text.trim().isNotEmpty) 'deliveryNotes': _notesCtrl.text.trim(),
      });

      final orders = ((data['orders'] as List?) ?? const [])
          .whereType<Map>()
          .map((e) => e.cast<String, dynamic>())
          .toList();

      ref.read(cartProvider.notifier).clear();
      ref.invalidate(customerOrdersProvider);
      ref.invalidate(productsProvider);

      if (!mounted) return;
      await showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (ctx) => AlertDialog(
          title: const Row(
            children: [
              Icon(Icons.check_circle, color: AppColors.success),
              SizedBox(width: 8),
              Text('Order Confirmed!'),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Checkout ID: ${data['checkoutId']}'),
              const SizedBox(height: 8),
              ...orders.map((o) => Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Text(
                      '• ${o['orderNumber']} (${o['vendorName']}) — OTP: ${o['deliveryOtp']}',
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  )),
              const SizedBox(height: 6),
              const Text(
                'Share the 4-digit OTP with your Delivery Partner at doorstep handover.',
                style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
              ),
            ],
          ),
          actions: [
            ElevatedButton(
              onPressed: () {
                Navigator.pop(ctx);
                Navigator.pop(context, true);
              },
              child: const Text('Track Orders'),
            ),
          ],
        ),
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cart = ref.watch(cartProvider);
    final addressesAsync = ref.watch(customerAddressesProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Checkout & Payment')),
      body: addressesAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text(e.toString())),
        data: (addresses) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text('1. Delivery Address', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                TextButton.icon(
                  onPressed: _showAddAddressDialog,
                  icon: const Icon(Icons.add_location_alt_outlined, size: 18),
                  label: const Text('Add New'),
                ),
              ],
            ),
            if (addresses.isEmpty)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: TextButton(onPressed: _showAddAddressDialog, child: const Text('Tap to add delivery address')),
                ),
              )
            else
              ...addresses.asMap().entries.map((entry) {
                final idx = entry.key;
                final a = entry.value;
                return Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: RadioListTile<int>(
                    value: idx,
                    groupValue: _selectedAddrIdx,
                    onChanged: (v) => setState(() => _selectedAddrIdx = v ?? 0),
                    title: Text('${a['label']} · ${a['recipientName']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text('${a['addressLine']}, ${a['city']}, ${a['state']} - ${a['postalCode']}'),
                  ),
                );
              }),
            const SizedBox(height: 14),

            const Text('2. Delivery Time Slot', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              value: _deliverySlot,
              items: const [
                '11:00 AM - 01:00 PM (White-Glove)',
                '02:00 PM - 04:00 PM (White-Glove)',
                '05:00 PM - 07:00 PM (Evening)',
              ].map((s) => DropdownMenuItem(value: s, child: Text(s))).toList(),
              onChanged: (v) => setState(() => _deliverySlot = v ?? _deliverySlot),
            ),
            const SizedBox(height: 14),

            const Text('3. Payment Method', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            Card(
              child: Column(
                children: [
                  RadioListTile<String>(
                    value: 'cod',
                    groupValue: _paymentMethod,
                    onChanged: (v) => setState(() => _paymentMethod = v!),
                    title: const Text('Cash on Delivery (COD)'),
                    subtitle: const Text('Pay upon inspection & OTP verification'),
                  ),
                  RadioListTile<String>(
                    value: 'upi',
                    groupValue: _paymentMethod,
                    onChanged: (v) => setState(() => _paymentMethod = v!),
                    title: const Text('UPI (Simulated Razorpay Test)'),
                    subtitle: const Text('GPay, PhonePe, BHIM, Paytm'),
                  ),
                  RadioListTile<String>(
                    value: 'card',
                    groupValue: _paymentMethod,
                    onChanged: (v) => setState(() => _paymentMethod = v!),
                    title: const Text('Debit / Credit Card (Simulated)'),
                  ),
                  RadioListTile<String>(
                    value: 'netbanking',
                    groupValue: _paymentMethod,
                    onChanged: (v) => setState(() => _paymentMethod = v!),
                    title: const Text('Net Banking (Simulated)'),
                  ),
                  RadioListTile<String>(
                    value: 'partial',
                    groupValue: _paymentMethod,
                    onChanged: (v) => setState(() => _paymentMethod = v!),
                    title: const Text('Partial Advance Payment'),
                    subtitle: Text('Pay ${_partialPct.round()}% now, balance on delivery'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _notesCtrl,
              decoration: const InputDecoration(labelText: 'Delivery Instructions (e.g. Service Lift / Gate Code)'),
            ),
            const SizedBox(height: 16),

            Card(
              color: AppColors.surfaceVariant,
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  children: [
                    _row('Items (${cart.itemCount})', formatInrRupees(cart.subtotal)),
                    if (cart.discountRupees > 0)
                      _row('Coupon (${cart.couponCode})', '- ${formatInrRupees(cart.discountRupees)}'),
                    _row('White-Glove Delivery', 'FREE'),
                    const Divider(),
                    _row('Total Payable', formatInrRupees(cart.total), bold: true),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 18),

            ElevatedButton(
              onPressed: _submitting ? null : () => _placeOrder(addresses),
              child: _submitting
                  ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : Text('Confirm Order · ${formatInrRupees(cart.total)}'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _row(String k, String v, {bool bold = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 3),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(k, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500)),
            Text(v, style: TextStyle(fontWeight: bold ? FontWeight.w900 : FontWeight.w700, fontSize: bold ? 17 : 14)),
          ],
        ),
      );
}
