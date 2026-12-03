class CategoryModel {
  final String id;
  final String name;
  final String slug;
  final String icon;
  final String description;
  final int productCount;

  const CategoryModel({
    required this.id,
    required this.name,
    required this.slug,
    required this.icon,
    required this.description,
    this.productCount = 0,
  });

  factory CategoryModel.fromJson(Map<String, dynamic> j) => CategoryModel(
        id: (j['_id'] ?? j['id'] ?? '').toString(),
        name: (j['name'] ?? '').toString(),
        slug: (j['slug'] ?? '').toString(),
        icon: (j['icon'] ?? '🪵').toString(),
        description: (j['description'] ?? '').toString(),
        productCount: (j['productCount'] as num?)?.toInt() ?? 0,
      );
}

class WoodMaterialModel {
  final String id;
  final String name;
  final double multiplier;
  final String durability;
  final bool termiteResistant;

  const WoodMaterialModel({
    required this.id,
    required this.name,
    required this.multiplier,
    required this.durability,
    required this.termiteResistant,
  });

  factory WoodMaterialModel.fromJson(Map<String, dynamic> j) => WoodMaterialModel(
        id: (j['_id'] ?? j['id'] ?? '').toString(),
        name: (j['name'] ?? '').toString(),
        multiplier: (j['multiplier'] as num?)?.toDouble() ?? 1.0,
        durability: (j['durability'] ?? '').toString(),
        termiteResistant: j['termiteResistant'] != false,
      );
}

class BannerModel {
  final String id;
  final String title;
  final String subtitle;
  final String badge;
  final String? couponCode;

  const BannerModel({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.badge,
    this.couponCode,
  });

  factory BannerModel.fromJson(Map<String, dynamic> j) => BannerModel(
        id: (j['_id'] ?? j['id'] ?? '').toString(),
        title: (j['title'] ?? '').toString(),
        subtitle: (j['subtitle'] ?? '').toString(),
        badge: (j['badge'] ?? 'OFFER').toString(),
        couponCode: j['couponCode']?.toString(),
      );
}

class ProductModel {
  final String id;
  final String vendorId;
  final String vendorName;
  final String title;
  final String category;
  final String categoryName;
  final String description;
  final double price;
  final double? discountPrice;
  final int stockQuantity;
  final String material;
  final String finish;
  final String dimensions;
  final String warranty;
  final String deliveryEstimate;
  final String? imageUrl;
  final bool customizable;
  final bool isFeatured;
  final double rating;
  final int reviewCount;
  final List<Map<String, dynamic>> colors;

  const ProductModel({
    required this.id,
    required this.vendorId,
    required this.vendorName,
    required this.title,
    required this.category,
    required this.categoryName,
    required this.description,
    required this.price,
    this.discountPrice,
    required this.stockQuantity,
    required this.material,
    required this.finish,
    required this.dimensions,
    required this.warranty,
    required this.deliveryEstimate,
    this.imageUrl,
    this.customizable = true,
    this.isFeatured = false,
    this.rating = 4.8,
    this.reviewCount = 0,
    this.colors = const [],
  });

  double get effectivePrice => discountPrice ?? price;

  int get discountPercent =>
      (discountPrice != null && price > 0 && discountPrice! < price)
          ? (((price - discountPrice!) / price) * 100).round()
          : 0;

  factory ProductModel.fromJson(Map<String, dynamic> j) => ProductModel(
        id: (j['_id'] ?? j['id'] ?? '').toString(),
        vendorId: (j['vendorId'] ?? '').toString(),
        vendorName: (j['vendorName'] ?? 'Dawn Woods Artisan').toString(),
        title: (j['title'] ?? '').toString(),
        category: (j['category'] ?? '').toString(),
        categoryName: (j['categoryName'] ?? j['category'] ?? '').toString(),
        description: (j['description'] ?? '').toString(),
        price: (j['price'] as num?)?.toDouble() ?? 0,
        discountPrice: (j['discountPrice'] as num?)?.toDouble(),
        stockQuantity: (j['stockQuantity'] as num?)?.toInt() ?? 0,
        material: (j['material'] ?? 'Seasoned Teakwood').toString(),
        finish: (j['finish'] ?? 'Natural Matte').toString(),
        dimensions: (j['dimensions'] ?? 'Standard').toString(),
        warranty: (j['warranty'] ?? '5 Years Warranty').toString(),
        deliveryEstimate: (j['deliveryEstimate'] ?? '3 - 5 business days').toString(),
        imageUrl: j['imageUrl']?.toString(),
        customizable: j['customizable'] != false,
        isFeatured: j['isFeatured'] == true,
        rating: (j['rating'] as num?)?.toDouble() ?? 4.8,
        reviewCount: (j['reviewCount'] as num?)?.toInt() ?? 0,
        colors: ((j['colors'] as List?) ?? const [])
            .whereType<Map>()
            .map((e) => e.cast<String, dynamic>())
            .toList(),
      );
}

class CartItemModel {
  final ProductModel product;
  final int quantity;
  final String? selectedColor;
  final String? woodMaterial;
  final double woodMultiplier;
  final String? customDimensions;
  final String? polishFinish;
  final String? fabric;
  final String? designNotes;

  const CartItemModel({
    required this.product,
    this.quantity = 1,
    this.selectedColor,
    this.woodMaterial,
    this.woodMultiplier = 1.0,
    this.customDimensions,
    this.polishFinish,
    this.fabric,
    this.designNotes,
  });

  double get unitPrice => (product.effectivePrice * woodMultiplier).roundToDouble();
  double get lineTotal => unitPrice * quantity;

  bool get isCustomized =>
      woodMaterial != null ||
      (customDimensions != null && customDimensions!.isNotEmpty) ||
      (designNotes != null && designNotes!.isNotEmpty);

  CartItemModel copyWith({int? quantity}) => CartItemModel(
        product: product,
        quantity: quantity ?? this.quantity,
        selectedColor: selectedColor,
        woodMaterial: woodMaterial,
        woodMultiplier: woodMultiplier,
        customDimensions: customDimensions,
        polishFinish: polishFinish,
        fabric: fabric,
        designNotes: designNotes,
      );
}
