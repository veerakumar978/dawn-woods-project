const express = require('express');
const { z } = require('zod');
const { ApiError } = require('../../utils/api-error');
const { validateRequest } = require('../../middleware/validate-request');

const couponCheckSchema = z.object({
  code: z.string().trim().min(1).max(40),
  subtotalPaise: z.number().int().min(0),
});

function createCatalogRouter({
  categoryModel,
  woodMaterialModel,
  productModel,
  bannerModel,
  couponModel,
  reviewModel,
  userModel,
}) {
  const router = express.Router();

  router.get('/categories', async (_req, res, next) => {
    try {
      const categories = await categoryModel.find({ isActive: true }).sort({ sortOrder: 1, name: 1 });
      const counts = await productModel.aggregate([
        { $match: { approvalStatus: 'approved', isAvailable: true } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]);
      const countMap = Object.fromEntries(counts.map((c) => [c._id, c.count]));
      const enriched = categories.map((cat) => ({
        ...cat.toJSON(),
        productCount: countMap[cat.slug] || countMap[cat.name] || 0,
      }));
      return res.status(200).json({ data: { categories: enriched } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/wood-materials', async (_req, res, next) => {
    try {
      const materials = await woodMaterialModel.find({ isActive: true }).sort({ multiplier: 1 });
      return res.status(200).json({ data: { woodMaterials: materials } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/banners', async (_req, res, next) => {
    try {
      const banners = await bannerModel.find({ isActive: true }).sort({ sortOrder: 1 });
      return res.status(200).json({ data: { banners } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/products', async (req, res, next) => {
    try {
      const {
        category,
        search,
        minPrice,
        maxPrice,
        minRating,
        sortBy,
        featured,
        newArrival,
        bestSeller,
        customizable,
        page = 1,
        limit = 50,
      } = req.query;

      const activeVendors = await userModel.find({
        role: 'vendor',
        accountStatus: 'active',
      }).select('_id');
      const activeVendorIds = activeVendors.map((v) => v._id);

      const filter = {
        approvalStatus: 'approved',
        isAvailable: true,
        vendorId: { $in: activeVendorIds },
      };

      if (category && String(category).toLowerCase() !== 'all') {
        const catRegex = new RegExp(`^${String(category).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
        filter.$or = [{ category: catRegex }, { categoryName: catRegex }];
      }
      if (search && String(search).trim()) {
        const q = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        const searchOr = [
          { title: q },
          { description: q },
          { material: q },
          { categoryName: q },
          { vendorName: q },
        ];
        if (filter.$or) {
          filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
          delete filter.$or;
        } else {
          filter.$or = searchOr;
        }
      }
      if (minPrice !== undefined || maxPrice !== undefined) {
        filter.price = {};
        if (minPrice !== undefined) filter.price.$gte = Number(minPrice);
        if (maxPrice !== undefined) filter.price.$lte = Number(maxPrice);
      }
      if (minRating !== undefined) filter.rating = { $gte: Number(minRating) };
      if (featured === 'true') filter.isFeatured = true;
      if (newArrival === 'true') filter.isNewArrival = true;
      if (bestSeller === 'true') filter.isBestSeller = true;
      if (customizable === 'true') filter.customizable = true;

      let sort = { isFeatured: -1, createdAt: -1 };
      if (sortBy === 'price_asc') sort = { discountPrice: 1, price: 1 };
      else if (sortBy === 'price_desc') sort = { discountPrice: -1, price: -1 };
      else if (sortBy === 'rating') sort = { rating: -1, reviewCount: -1 };
      else if (sortBy === 'popular') sort = { reviewCount: -1, rating: -1 };

      const pageNum = Math.max(1, Number(page) || 1);
      const limitNum = Math.min(100, Math.max(1, Number(limit) || 50));
      const skip = (pageNum - 1) * limitNum;

      const [products, total] = await Promise.all([
        productModel.find(filter).sort(sort).skip(skip).limit(limitNum),
        productModel.countDocuments(filter),
      ]);

      return res.status(200).json({
        data: {
          products,
          pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            totalPages: Math.ceil(total / limitNum),
          },
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/products/:id', async (req, res, next) => {
    try {
      const product = await productModel.findById(req.params.id);
      if (!product || product.approvalStatus !== 'approved') {
        return next(new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.'));
      }
      const [reviews, vendor] = await Promise.all([
        reviewModel.find({ productId: product._id, status: 'approved' }).sort({ createdAt: -1 }).limit(30),
        userModel.findById(product.vendorId),
      ]);
      return res.status(200).json({
        data: {
          product,
          reviews,
          vendor: vendor ? {
            id: vendor._id,
            businessName: vendor.vendorProfile?.businessName || vendor.name,
            location: vendor.vendorProfile?.location || 'Tirupati, AP',
            rating: vendor.vendorProfile?.rating || 4.8,
          } : null,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/coupons/validate', validateRequest(couponCheckSchema), async (req, res, next) => {
    try {
      const code = req.body.code.trim().toUpperCase();
      const coupon = await couponModel.findOne({ code, isActive: true });
      if (!coupon) {
        return next(new ApiError(404, 'COUPON_NOT_FOUND', 'Coupon code is invalid or inactive.'));
      }
      if (coupon.expiresAt < new Date() || coupon.usageCount >= coupon.usageLimit) {
        return next(new ApiError(400, 'COUPON_EXPIRED', 'Coupon has expired or reached its usage limit.'));
      }
      if (req.body.subtotalPaise < coupon.minOrderPaise) {
        return next(new ApiError(
          400,
          'MIN_ORDER_NOT_MET',
          `Minimum order of ₹${Math.round(coupon.minOrderPaise / 100)} required for ${coupon.code}.`,
        ));
      }
      let discountPaise = coupon.discountType === 'percentage'
        ? Math.round((req.body.subtotalPaise * coupon.discountValue) / 100)
        : coupon.discountValue * 100;
      discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise, req.body.subtotalPaise);

      return res.status(200).json({
        data: {
          coupon: {
            code: coupon.code,
            discountType: coupon.discountType,
            discountValue: coupon.discountValue,
            discountPaise,
          },
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { createCatalogRouter };
