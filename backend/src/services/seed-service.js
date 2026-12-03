const bcrypt = require('bcrypt');

const INITIAL_CATEGORIES = [
  { name: 'Wooden Furniture', slug: 'wooden-furniture', icon: '🛋️', sortOrder: 1, description: 'Royal Teak cots, sofas, dining tables, wardrobes, TV consoles, study desks' },
  { name: 'Wooden Kitchen Products', slug: 'wooden-kitchen', icon: '🥣', sortOrder: 2, description: 'Handcrafted cutting boards, wooden cutlery, spice boxes, salad bowls, trays' },
  { name: 'Wooden God Idols & Statues', slug: 'god-idols-statues', icon: '🛕', sortOrder: 3, description: 'Temple-grade carved deities, pooja mandirs, sacred shrines' },
  { name: 'Wooden Toys & Baby Dolls', slug: 'wooden-toys-dolls', icon: '🧸', sortOrder: 4, description: 'Traditional Kondapalli toys, eco-friendly Montessori wooden toys & dolls' },
  { name: 'Wooden Home Decor', slug: 'wooden-home-decor', icon: '✨', sortOrder: 5, description: 'Carved wall panels, artistic mirrors, wooden clocks, candle holders' },
  { name: 'Wooden Doors & Interior Products', slug: 'doors-interior', icon: '🚪', sortOrder: 6, description: 'Carved main entrance doors, pooja room doors, CNC interior jali panels' },
  { name: 'Wooden Handicrafts', slug: 'wooden-handicrafts', icon: '🪵', sortOrder: 7, description: 'Intricate artisanal souvenirs, hand-carved heritage gifts' },
  { name: 'Wooden Office Furniture', slug: 'office-furniture', icon: '💼', sortOrder: 8, description: 'Ergonomic executive desks, conference tables, storage credenzas' },
  { name: 'Customized Wooden Products', slug: 'customized-furniture', icon: '📐', sortOrder: 9, description: 'Bespoke made-to-measure furniture built to customer blueprints' },
  { name: 'Wooden & Bronze Combination', slug: 'wood-bronze-combination', icon: '🏺', sortOrder: 10, description: 'Heritage products combining seasoned wood with brass and bronze inlay' },
];

const INITIAL_WOOD_MATERIALS = [
  { name: 'Burma Teak (Grade A)', multiplier: 1.85, durability: '50+ Years', termiteResistant: true, stockStatus: 'High Demand' },
  { name: 'Nilambur Malabar Teak', multiplier: 1.65, durability: '40+ Years', termiteResistant: true, stockStatus: 'Available' },
  { name: 'Rosewood / Sissoo', multiplier: 2.10, durability: '60+ Years', termiteResistant: true, stockStatus: 'Premium Reserved' },
  { name: 'Indian Sheesham', multiplier: 1.40, durability: '30+ Years', termiteResistant: true, stockStatus: 'In Stock' },
  { name: 'Acacia / Babool Wood', multiplier: 1.15, durability: '20+ Years', termiteResistant: true, stockStatus: 'In Stock' },
  { name: 'White American Oak', multiplier: 1.55, durability: '35+ Years', termiteResistant: true, stockStatus: 'Imported Stock' },
  { name: 'High-Density Engineered Wood', multiplier: 0.90, durability: '12+ Years', termiteResistant: false, stockStatus: 'Factory Direct' },
];

function buildStarterProducts(vendor) {
  const vendorName = vendor.vendorProfile?.businessName || vendor.name;
  return [
    {
      vendorId: vendor._id,
      vendorName,
      title: 'Royal Tirupati Burma Teak King Size Cot',
      category: 'wooden-furniture',
      categoryName: 'Wooden Furniture',
      description: 'Hand-carved solid Grade A Burma Teakwood king storage bed with hydraulic lift and 10-year termite guarantee.',
      price: 58000,
      discountPrice: 49999,
      stockQuantity: 10,
      lowStockThreshold: 2,
      material: 'Burma Teak (Grade A)',
      finish: 'Heritage Honey Gloss',
      dimensions: '84" L x 72" W x 42" H',
      weightKg: 85,
      warranty: '10 Years Termite & Structural Warranty',
      colors: [
        { name: 'Heritage Honey', colorHex: '#9A6324' },
        { name: 'Dark Walnut', colorHex: '#4A3121' },
      ],
      imageUrl: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=900&q=80',
      customizable: true,
      isFeatured: true,
      isBestSeller: true,
      approvalStatus: 'approved',
      rating: 0,
      reviewCount: 0,
    },
    {
      vendorId: vendor._id,
      vendorName,
      title: 'Haven 3-Seater Seasoned Teak Luxury Sofa',
      category: 'wooden-furniture',
      categoryName: 'Wooden Furniture',
      description: 'Masterfully crafted seasoned teakwood frame with pocket spring seating and breathable Belgian linen upholstery.',
      price: 49999,
      discountPrice: 42999,
      stockQuantity: 10,
      lowStockThreshold: 3,
      material: 'Nilambur Malabar Teak',
      finish: 'Warm Walnut Matt',
      dimensions: '84" L x 36" W x 34" H',
      weightKg: 65,
      colors: [
        { name: 'Sand Beige', colorHex: '#D6C5B3' },
        { name: 'Forest Olive', colorHex: '#4A5D4E' },
        { name: 'Cognac Tan', colorHex: '#8C4A2F' },
      ],
      imageUrl: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=900&q=80',
      customizable: true,
      isFeatured: true,
      isBestSeller: true,
      approvalStatus: 'approved',
      rating: 0,
      reviewCount: 0,
    },
    {
      vendorId: vendor._id,
      vendorName,
      title: 'Imperial 6-Seater Sheesham Dining Set',
      category: 'wooden-furniture',
      categoryName: 'Wooden Furniture',
      description: 'Solid Indian Rosewood dining table with 6 ergonomic cushioned chairs, finished in water-resistant matte PU.',
      price: 46500,
      discountPrice: 39500,
      stockQuantity: 8,
      lowStockThreshold: 2,
      material: 'Indian Sheesham',
      finish: 'Natural Matte PU',
      dimensions: '72" L x 36" W x 30" H',
      weightKg: 95,
      colors: [
        { name: 'Warm Sheesham', colorHex: '#7A4B2A' },
        { name: 'Espresso', colorHex: '#3B2316' },
      ],
      imageUrl: 'https://images.unsplash.com/photo-1617806118233-18e1de247200?auto=format&fit=crop&w=900&q=80',
      customizable: true,
      isNewArrival: true,
      approvalStatus: 'approved',
      rating: 0,
      reviewCount: 0,
    },
    {
      vendorId: vendor._id,
      vendorName,
      title: 'Tirupati Hand-Carved Wooden Pooja Mandir',
      category: 'god-idols-statues',
      categoryName: 'Wooden God Idols & Statues',
      description: 'Temple-grade carved teakwood pooja mandir with sacred brass bell accents and drawer storage.',
      price: 24500,
      discountPrice: 19999,
      stockQuantity: 12,
      lowStockThreshold: 3,
      material: 'Burma Teak (Grade A)',
      finish: 'Traditional Temple Polish',
      dimensions: '36" L x 18" W x 54" H',
      weightKg: 32,
      imageUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=900&q=80',
      customizable: true,
      isFeatured: true,
      approvalStatus: 'approved',
      rating: 0,
      reviewCount: 0,
    },
    {
      vendorId: vendor._id,
      vendorName,
      title: 'Kondapalli Heritage Wooden Toy Gift Box',
      category: 'wooden-toys-dolls',
      categoryName: 'Wooden Toys & Baby Dolls',
      description: 'Authentic hand-painted non-toxic softwood Kondapalli village ensemble crafted by traditional artisans.',
      price: 3499,
      discountPrice: 2799,
      stockQuantity: 25,
      lowStockThreshold: 5,
      material: 'Tella Poniki Softwood',
      finish: 'Organic Vegetable Dye',
      dimensions: '14" x 10" x 8" Box',
      weightKg: 3,
      imageUrl: 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?auto=format&fit=crop&w=900&q=80',
      customizable: false,
      isNewArrival: true,
      approvalStatus: 'approved',
      rating: 0,
      reviewCount: 0,
    },
    {
      vendorId: vendor._id,
      vendorName,
      title: 'Handcrafted Acacia Spice Box & Kitchen Set',
      category: 'wooden-kitchen',
      categoryName: 'Wooden Kitchen Products',
      description: 'Food-safe oiled acacia wood masala box, chopping board, and serving bowls.',
      price: 2999,
      discountPrice: 2299,
      stockQuantity: 30,
      lowStockThreshold: 5,
      material: 'Acacia / Babool Wood',
      finish: 'Food-Safe Beeswax',
      dimensions: '12" x 12" x 4"',
      weightKg: 4,
      imageUrl: 'https://images.unsplash.com/photo-1610701596007-11502861dcfa?auto=format&fit=crop&w=900&q=80',
      customizable: false,
      approvalStatus: 'approved',
      rating: 0,
      reviewCount: 0,
    },
    {
      vendorId: vendor._id,
      vendorName,
      title: 'Oak & Pure Brass Inlay Center Coffee Table',
      category: 'wood-bronze-combination',
      categoryName: 'Wooden & Bronze Combination',
      description: 'American White Oak coffee table inlaid with hand-hammered pure brass geometric stripes.',
      price: 28000,
      discountPrice: 23999,
      stockQuantity: 6,
      lowStockThreshold: 2,
      material: 'White American Oak',
      finish: 'Natural Satin Wax',
      dimensions: '44" L x 24" W x 18" H',
      weightKg: 28,
      imageUrl: 'https://images.unsplash.com/photo-1533090481720-856c6e3c1fdc?auto=format&fit=crop&w=900&q=80',
      customizable: true,
      isBestSeller: true,
      approvalStatus: 'approved',
      rating: 0,
      reviewCount: 0,
    },
    {
      vendorId: vendor._id,
      vendorName,
      title: 'Executive Rosewood Study & Office Desk',
      category: 'office-furniture',
      categoryName: 'Wooden Office Furniture',
      description: 'Spacious solid wood work desk with concealed cable tray and soft-close file drawers.',
      price: 36000,
      discountPrice: 31500,
      stockQuantity: 5,
      lowStockThreshold: 2,
      material: 'Rosewood / Sissoo',
      finish: 'Deep Walnut Matte',
      dimensions: '60" L x 30" W x 30" H',
      weightKg: 54,
      imageUrl: 'https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?auto=format&fit=crop&w=900&q=80',
      customizable: true,
      approvalStatus: 'approved',
      rating: 0,
      reviewCount: 0,
    },
    {
      vendorId: vendor._id,
      vendorName,
      title: 'Carved Entrance Main Teak Door',
      category: 'doors-interior',
      categoryName: 'Wooden Doors & Interior Products',
      description: 'Double-panel temple-style carved solid Burma teak main entrance door.',
      price: 68000,
      discountPrice: 62000,
      stockQuantity: 4,
      lowStockThreshold: 1,
      material: 'Burma Teak (Grade A)',
      finish: 'Natural Gloss',
      dimensions: '84" H x 42" W x 2" Thick',
      weightKg: 78,
      imageUrl: 'https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=900&q=80',
      customizable: true,
      approvalStatus: 'approved',
      rating: 0,
      reviewCount: 0,
    },
  ];
}

async function seedUnifiedDatabase({
  userModel,
  categoryModel,
  woodMaterialModel,
  productModel,
  couponModel,
  bannerModel,
}) {
  if ((await categoryModel.countDocuments()) === 0) {
    await categoryModel.insertMany(INITIAL_CATEGORIES);
  }

  if ((await woodMaterialModel.countDocuments()) === 0) {
    await woodMaterialModel.insertMany(INITIAL_WOOD_MATERIALS);
  }

  let admin = await userModel.findOne({ email: 'admin@dawnwoods.com' });
  let customer = await userModel.findOne({ email: 'user@dawnwoods.com' });
  let vendor = await userModel.findOne({ email: 'vendor@dawnwoods.com' });
  let driver = await userModel.findOne({ email: 'driver@dawnwoods.com' });

  const adminPass = (!admin) ? await bcrypt.hash('Admin@123', 10) : null;
  const demoPass = (!customer || !vendor || !driver) ? await bcrypt.hash('Password@123', 10) : null;

  if (!admin) {
    admin = await userModel.create({
      name: 'Super Admin',
      email: 'admin@dawnwoods.com',
      mobileNumber: '+919666317749',
      passwordHash: adminPass,
      role: 'admin',
      accountStatus: 'active',
    });
  }

  if (!customer) {
    customer = await userModel.create({
      name: 'Demo Customer',
      email: 'user@dawnwoods.com',
      mobileNumber: '+919876543210',
      passwordHash: demoPass,
      role: 'customer',
      accountStatus: 'active',
      customerProfile: {
        membershipTier: 'Standard',
        rewardPoints: 0,
        addresses: [
          {
            label: 'Home',
            recipientName: 'Demo Customer',
            phone: '+919876543210',
            addressLine: 'Flat 402, Tirumala Bypass Towers, KT Road',
            city: 'Tirupati',
            state: 'Andhra Pradesh',
            postalCode: '517501',
            landmark: 'Near Sri Padmavathi Park',
            lat: 13.6288,
            lng: 79.4192,
            isDefault: true,
          },
        ],
      },
    });
  }

  if (!vendor) {
    vendor = await userModel.create({
      name: 'Demo Vendor',
      email: 'vendor@dawnwoods.com',
      mobileNumber: '+919848012345',
      passwordHash: demoPass,
      role: 'vendor',
      accountStatus: 'active',
      vendorProfile: {
        businessName: 'Dawn Woods Artisan Workshop',
        businessType: 'Master Carpentry & Woodcraft',
        specialty: 'Teak Furniture, Doors, Idols & Custom Studio',
        location: 'Tirupati, Andhra Pradesh',
        address: {
          addressLine: 'Plot 24, Renigunta Road Industrial Area',
          city: 'Tirupati',
          state: 'Andhra Pradesh',
          pinCode: '517506',
        },
        gstNumber: '37AAAAA0000A1Z5',
        panNumber: 'ABCDE1234F',
        kycDocuments: {
          aadhaarDoc: 'verified-aadhaar.pdf',
          panDoc: 'verified-pan.pdf',
          gstDoc: 'verified-gst.pdf',
          workshopPhoto: 'workshop.jpg',
        },
        kycStatus: 'approved',
        commissionRate: 15,
        qualityScore: 100,
        rating: 5.0,
      },
    });
  }

  if (!driver) {
    driver = await userModel.create({
      name: 'Demo Delivery Partner',
      email: 'driver@dawnwoods.com',
      mobileNumber: '+919876500111',
      passwordHash: demoPass,
      role: 'delivery',
      accountStatus: 'active',
      deliveryProfile: {
        vehicleType: 'Tata Ace Mini Truck',
        vehicleNumber: 'AP 03 DW 4492',
        drivingLicenseNumber: 'AP0320200011223',
        capacity: '750 kg Heavy Furniture',
        coverageRegion: 'Tirupati & Surrounding Hubs',
        isOnline: true,
        rating: 5.0,
        totalDeliveries: 0,
        todayEarningsPaise: 0,
        walletBalancePaise: 0,
      },
    });
  }

  if ((await productModel.countDocuments()) === 0) {
    await productModel.insertMany(buildStarterProducts(vendor));
  }

  if ((await couponModel.countDocuments()) === 0) {
    await couponModel.insertMany([
      {
        code: 'TIRUPATI10',
        discountType: 'percentage',
        discountValue: 10,
        minOrderPaise: 1000000,
        maxDiscountPaise: 500000,
        expiresAt: new Date('2027-12-31T23:59:59Z'),
        usageLimit: 1000,
        usageCount: 0,
        isActive: true,
      },
      {
        code: 'DAWN500',
        discountType: 'fixed',
        discountValue: 500,
        minOrderPaise: 250000,
        maxDiscountPaise: 50000,
        expiresAt: new Date('2027-12-31T23:59:59Z'),
        usageLimit: 500,
        usageCount: 0,
        isActive: true,
      },
    ]);
  }

  if ((await bannerModel.countDocuments()) === 0) {
    await bannerModel.insertMany([
      {
        title: 'Dawn Woods Heritage Collection',
        subtitle: 'Flat 10% Off on Royal Teak Furniture with code TIRUPATI10',
        badge: 'OFFER',
        couponCode: 'TIRUPATI10',
        gradientStart: '#173D2E',
        gradientEnd: '#2B5B46',
        sortOrder: 1,
        isActive: true,
      },
      {
        title: 'Custom Furniture Studio',
        subtitle: 'Choose Wood, Dimensions & Calculate Instant Price',
        badge: 'CUSTOM',
        couponCode: 'DAWN500',
        gradientStart: '#2A1D15',
        gradientEnd: '#946F38',
        sortOrder: 2,
        isActive: true,
      },
      {
        title: 'Kondapalli & Temple Woodcrafts',
        subtitle: 'Authentic Handcrafted Deities, Toys & Home Decor',
        badge: 'ARTISAN',
        gradientStart: '#141916',
        gradientEnd: '#173D2E',
        sortOrder: 3,
        isActive: true,
      },
    ]);
  }
}

module.exports = {
  seedUnifiedDatabase,
  buildStarterProducts,
  INITIAL_CATEGORIES,
  INITIAL_WOOD_MATERIALS,
};
