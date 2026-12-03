import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/customer_models.dart';
import '../data/customer_providers.dart';

class ProductDetailScreen extends ConsumerStatefulWidget {
  final ProductModel product;
  const ProductDetailScreen({super.key, required this.product});

  @override
  ConsumerState<ProductDetailScreen> createState() => _ProductDetailScreenState();
}

class _ProductDetailScreenState extends ConsumerState<ProductDetailScreen> {
  String? _selectedColor;
  bool _customizeMode = false;
  WoodMaterialModel? _selectedWood;
  String _polishFinish = 'Natural Matte';
  String _fabric = 'Belgian Linen';
  final _dimsCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();
  List<Map<String, dynamic>> _reviews = const [];

  @override
  void initState() {
    super.initState();
    if (widget.product.colors.isNotEmpty) {
      _selectedColor = widget.product.colors.first['name']?.toString();
    }
    _dimsCtrl.text = widget.product.dimensions;
    _loadReviews();
  }

  Future<void> _loadReviews() async {
    try {
      final data = await ref.read(apiClientProvider).get('/products/${widget.product.id}', skipAuth: true);
      if (mounted) {
        setState(() {
          _reviews = ((data['reviews'] as List?) ?? const [])
              .whereType<Map>()
              .map((e) => e.cast<String, dynamic>())
              .toList();
        });
      }
    } catch (_) {}
  }

  @override
  void dispose() {
    _dimsCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  double get _computedPrice {
    final mult = _customizeMode ? (_selectedWood?.multiplier ?? 1.0) : 1.0;
    return (widget.product.effectivePrice * mult).roundToDouble();
  }

  void _addToCart() {
    ref.read(cartProvider.notifier).addItem(
          CartItemModel(
            product: widget.product,
            quantity: 1,
            selectedColor: _selectedColor,
            woodMaterial: _customizeMode ? _selectedWood?.name : null,
            woodMultiplier: _customizeMode ? (_selectedWood?.multiplier ?? 1.0) : 1.0,
            customDimensions: _customizeMode ? _dimsCtrl.text.trim() : null,
            polishFinish: _customizeMode ? _polishFinish : null,
            fabric: _customizeMode ? _fabric : null,
            designNotes: _customizeMode ? _notesCtrl.text.trim() : null,
          ),
        );
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('${widget.product.title} added to cart (${formatInrRupees(_computedPrice)})'),
        backgroundColor: AppColors.primary,
      ),
    );
  }

  Future<void> _submitCustomQuote() async {
    try {
      await ref.read(apiClientProvider).post('/customer/custom-quotes', data: {
        'title': 'Custom ${widget.product.title}',
        'category': widget.product.categoryName,
        'woodMaterial': _selectedWood?.name ?? widget.product.material,
        'dimensions': _dimsCtrl.text.trim().isEmpty ? widget.product.dimensions : _dimsCtrl.text.trim(),
        'finish': _polishFinish,
        'fabric': _fabric,
        'notes': _notesCtrl.text.trim().isEmpty ? 'Requesting custom artisan quote' : _notesCtrl.text.trim(),
        'vendorId': widget.product.vendorId,
      });
      ref.invalidate(customerQuotesProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Custom quote request sent to artisan! Check Profile > Custom Quotes.')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.product;
    final woodsAsync = ref.watch(woodMaterialsProvider);

    return Scaffold(
      appBar: AppBar(title: Text(p.title, maxLines: 1, overflow: TextOverflow.ellipsis)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(18),
            child: p.imageUrl != null && p.imageUrl!.isNotEmpty
                ? Image.network(
                    p.imageUrl!,
                    height: 240,
                    width: double.infinity,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => _imagePlaceholder(),
                  )
                : _imagePlaceholder(),
          ),
          const SizedBox(height: 16),

          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: AppColors.primaryContainer, borderRadius: BorderRadius.circular(8)),
                child: Text(p.categoryName, style: const TextStyle(color: AppColors.primary, fontWeight: FontWeight.w700, fontSize: 12)),
              ),
              const Spacer(),
              const Icon(Icons.star_rounded, color: Colors.amber, size: 18),
              Text(' ${p.rating.toStringAsFixed(1)} (${p.reviewCount})', style: const TextStyle(fontWeight: FontWeight.w700)),
            ],
          ),
          const SizedBox(height: 10),

          Text(p.title, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
          const SizedBox(height: 4),
          Text('Crafted by ${p.vendorName}', style: const TextStyle(color: AppColors.secondary, fontWeight: FontWeight.w700)),
          const SizedBox(height: 12),

          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(formatInrRupees(_computedPrice), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: AppColors.primary)),
              if (p.discountPercent > 0 && !_customizeMode) ...[
                const SizedBox(width: 10),
                Text(formatInrRupees(p.price), style: const TextStyle(decoration: TextDecoration.lineThrough, color: AppColors.textMuted, fontSize: 15)),
                const SizedBox(width: 8),
                Text('${p.discountPercent}% OFF', style: const TextStyle(color: AppColors.success, fontWeight: FontWeight.w800)),
              ],
            ],
          ),
          const SizedBox(height: 12),
          Text(p.description, style: const TextStyle(color: AppColors.textSecondary, height: 1.45)),
          const SizedBox(height: 16),

          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _specRow('Material', p.material),
                  _specRow('Finish', p.finish),
                  _specRow('Dimensions', p.dimensions),
                  _specRow('Warranty', p.warranty),
                  _specRow('Delivery', p.deliveryEstimate),
                  _specRow('Stock', p.stockQuantity > 0 ? '${p.stockQuantity} units available' : 'Out of Stock'),
                ],
              ),
            ),
          ),

          if (p.colors.isNotEmpty) ...[
            const SizedBox(height: 16),
            const Text('Available Colors / Finishes', style: TextStyle(fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: p.colors.map((c) {
                final name = c['name']?.toString() ?? 'Standard';
                return ChoiceChip(
                  label: Text(name),
                  selected: _selectedColor == name,
                  onSelected: (_) => setState(() => _selectedColor = name),
                );
              }).toList(),
            ),
          ],

          if (p.customizable) ...[
            const SizedBox(height: 16),
            Card(
              color: AppColors.secondaryContainer.withValues(alpha: 0.45),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Custom Furniture Studio (Live Pricing)', style: TextStyle(fontWeight: FontWeight.w800)),
                      subtitle: const Text('Select certified wood species, dimensions & finish'),
                      value: _customizeMode,
                      onChanged: (v) => setState(() => _customizeMode = v),
                    ),
                    if (_customizeMode) ...[
                      const SizedBox(height: 8),
                      woodsAsync.when(
                        data: (woods) => DropdownButtonFormField<WoodMaterialModel>(
                          value: _selectedWood ?? (woods.isNotEmpty ? woods.first : null),
                          decoration: const InputDecoration(labelText: 'Wood Species & Multiplier'),
                          items: woods
                              .map((w) => DropdownMenuItem(value: w, child: Text('${w.name} (${w.multiplier}x)')))
                              .toList(),
                          onChanged: (w) => setState(() => _selectedWood = w),
                        ),
                        loading: () => const LinearProgressIndicator(),
                        error: (_, __) => const SizedBox.shrink(),
                      ),
                      const SizedBox(height: 10),
                      TextField(controller: _dimsCtrl, decoration: const InputDecoration(labelText: 'Custom Dimensions (L x W x H)')),
                      const SizedBox(height: 10),
                      DropdownButtonFormField<String>(
                        value: _polishFinish,
                        decoration: const InputDecoration(labelText: 'Polish & Finish'),
                        items: const ['Natural Matte', 'Heritage Honey Gloss', 'Dark Walnut PU', 'Raw Wax']
                            .map((f) => DropdownMenuItem(value: f, child: Text(f)))
                            .toList(),
                        onChanged: (v) => setState(() => _polishFinish = v ?? _polishFinish),
                      ),
                      const SizedBox(height: 10),
                      DropdownButtonFormField<String>(
                        value: _fabric,
                        decoration: const InputDecoration(labelText: 'Fabric / Upholstery (if applicable)'),
                        items: const ['Belgian Linen', 'Royal Velvet', 'Leatherette', 'Solid Wood Only']
                            .map((f) => DropdownMenuItem(value: f, child: Text(f)))
                            .toList(),
                        onChanged: (v) => setState(() => _fabric = v ?? _fabric),
                      ),
                      const SizedBox(height: 10),
                      TextField(controller: _notesCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Special Carpentry Instructions / Blueprint Notes')),
                      const SizedBox(height: 10),
                      OutlinedButton.icon(
                        onPressed: _submitCustomQuote,
                        icon: const Icon(Icons.request_quote_outlined),
                        label: const Text('Or Request Custom Quote from Artisan'),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ],

          const SizedBox(height: 18),
          Text('Verified Customer Reviews (${_reviews.length})', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          if (_reviews.isEmpty)
            const Text('No reviews yet. Be the first after delivery!', style: TextStyle(color: AppColors.textMuted))
          else
            ..._reviews.map((r) => Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    title: Text('${r['customerName']}  ·  ★ ${r['rating']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text(r['comment']?.toString() ?? ''),
                  ),
                )),
          const SizedBox(height: 80),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: ElevatedButton.icon(
            onPressed: p.stockQuantity > 0 ? _addToCart : null,
            icon: const Icon(Icons.shopping_cart_checkout),
            label: Text(p.stockQuantity > 0 ? 'Add to Cart · ${formatInrRupees(_computedPrice)}' : 'Out of Stock'),
          ),
        ),
      ),
    );
  }

  Widget _imagePlaceholder() => Container(
        height: 220,
        color: AppColors.surfaceVariant,
        child: const Center(child: Icon(Icons.chair_alt_rounded, size: 64, color: AppColors.primary)),
      );

  Widget _specRow(String k, String v) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          children: [
            SizedBox(width: 110, child: Text(k, style: const TextStyle(color: AppColors.textMuted, fontWeight: FontWeight.w600))),
            Expanded(child: Text(v, style: const TextStyle(fontWeight: FontWeight.w700))),
          ],
        ),
      );
}
