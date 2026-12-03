const express = require('express');
const { z } = require('zod');
const { ApiError } = require('../../utils/api-error');
const { validateRequest } = require('../../middleware/validate-request');
const { createRequireUser, requireRole } = require('../../middleware/require-role');
const { createUnifiedAuthService } = require('../../services/unified-auth-service');

function buildGoogleMapsLinks(lat = 13.6288, lng = 79.4192) {
  return {
    universalUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`,
    androidIntentUrl: `google.navigation:q=${lat},${lng}&mode=d`,
    appleMapsUrl: `http://maps.apple.com/?daddr=${lat},${lng}&dirflg=d`,
    coordinates: { lat, lng },
  };
}

const verifyOtpSchema = z.object({
  otp: z.string().trim().min(4).max(8),
  deliveryProofUrl: z.string().trim().max(2048).optional(),
});

function createDeliveryRouter({ config, userModel, orderModel, notificationModel }) {
  const router = express.Router();
  const authService = createUnifiedAuthService({ config, userModel });
  router.use(createRequireUser(authService), requireRole('delivery'));

  router.get('/profile', (req, res) => {
    return res.status(200).json({ data: { partner: req.user.toJSON() } });
  });

  router.put('/toggle-status', async (req, res, next) => {
    try {
      req.user.deliveryProfile.isOnline = !req.user.deliveryProfile.isOnline;
      await req.user.save();
      return res.status(200).json({
        data: {
          isOnline: req.user.deliveryProfile.isOnline,
          partner: req.user.toJSON(),
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/orders', async (req, res, next) => {
    try {
      const filter = { deliveryPartnerId: req.user._id };
      if (req.query.status) filter.status = req.query.status;
      const orders = await orderModel.find(filter).sort({ updatedAt: -1 });
      const enriched = orders.map((o) => {
        const obj = o.toJSON();
        return {
          ...obj,
          navigation: buildGoogleMapsLinks(
            obj.deliveryAddressSnapshot?.lat,
            obj.deliveryAddressSnapshot?.lng,
          ),
          pickupNavigation: buildGoogleMapsLinks(obj.pickupHub?.lat, obj.pickupHub?.lng),
        };
      });
      return res.status(200).json({ data: { orders: enriched } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/orders/:id', async (req, res, next) => {
    try {
      const order = await orderModel.findOne({ _id: req.params.id, deliveryPartnerId: req.user._id });
      if (!order) return next(new ApiError(404, 'ORDER_NOT_FOUND', 'Assigned order not found.'));
      const obj = order.toJSON();
      return res.status(200).json({
        data: {
          order: {
            ...obj,
            navigation: buildGoogleMapsLinks(
              obj.deliveryAddressSnapshot?.lat,
              obj.deliveryAddressSnapshot?.lng,
            ),
            pickupNavigation: buildGoogleMapsLinks(obj.pickupHub?.lat, obj.pickupHub?.lng),
          },
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.put('/orders/:id/out-for-delivery', async (req, res, next) => {
    try {
      const order = await orderModel.findOne({ _id: req.params.id, deliveryPartnerId: req.user._id });
      if (!order) return next(new ApiError(404, 'ORDER_NOT_FOUND', 'Assigned order not found.'));
      if (!['received_by_admin', 'ready_for_pickup'].includes(order.status)) {
        return next(new ApiError(409, 'INVALID_STATUS_TRANSITION', `Order is currently ${order.status}.`));
      }
      const prev = order.status;
      order.status = 'out_for_delivery';
      order.version += 1;
      order.statusHistory.push({
        fromStatus: prev,
        toStatus: 'out_for_delivery',
        actorType: 'delivery',
        actorId: req.user._id,
        actorName: req.user.name,
        note: 'Picked up from hub and out for delivery',
      });
      await order.save();

      await notificationModel.create({
        userId: order.customerId,
        role: 'customer',
        title: `Order ${order.orderNumber} Out for Delivery`,
        body: `${req.user.name} is on the way! Share OTP ${order.deliveryOtp} on arrival.`,
        type: 'delivery',
        referenceId: String(order._id),
      });

      return res.status(200).json({
        data: {
          order,
          navigation: buildGoogleMapsLinks(
            order.deliveryAddressSnapshot?.lat,
            order.deliveryAddressSnapshot?.lng,
          ),
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/orders/:id/verify-otp', validateRequest(verifyOtpSchema), async (req, res, next) => {
    try {
      const order = await orderModel.findOne({ _id: req.params.id, deliveryPartnerId: req.user._id });
      if (!order) return next(new ApiError(404, 'ORDER_NOT_FOUND', 'Assigned order not found.'));
      if (order.status === 'delivered') {
        return res.status(200).json({ data: { order, alreadyDelivered: true } });
      }
      if (order.deliveryOtp !== req.body.otp) {
        return next(new ApiError(400, 'INVALID_OTP', 'Incorrect 4-digit delivery OTP. Check with customer.'));
      }

      const prev = order.status;
      order.status = 'delivered';
      order.deliveredAt = new Date();
      order.version += 1;
      if (req.body.deliveryProofUrl) order.deliveryProofUrl = req.body.deliveryProofUrl;
      if (order.payment?.method === 'cod' || order.balanceDuePaise > 0) {
        order.paidPaise = order.totalPaise;
        order.balanceDuePaise = 0;
        order.payment.status = 'paid';
      }
      order.statusHistory.push({
        fromStatus: prev,
        toStatus: 'delivered',
        actorType: 'delivery',
        actorId: req.user._id,
        actorName: req.user.name,
        note: 'Delivered & verified via 4-digit customer OTP',
      });
      await order.save();

      const earnedPaise = order.deliveryPayout?.totalPaise || 60000;
      req.user.deliveryProfile.totalDeliveries = (req.user.deliveryProfile.totalDeliveries || 0) + 1;
      req.user.deliveryProfile.todayEarningsPaise = (req.user.deliveryProfile.todayEarningsPaise || 0) + earnedPaise;
      req.user.deliveryProfile.walletBalancePaise = (req.user.deliveryProfile.walletBalancePaise || 0) + earnedPaise;
      await req.user.save();

      await notificationModel.create([
        {
          userId: order.customerId,
          role: 'customer',
          title: `Order ${order.orderNumber} Delivered!`,
          body: 'Thank you for shopping with Dawn Woods.',
          type: 'delivery',
          referenceId: String(order._id),
        },
        {
          userId: order.vendorId,
          role: 'vendor',
          title: `Order ${order.orderNumber} Delivered`,
          body: `Settlement of ₹${Math.round(order.vendorPayoutPaise / 100)} unlocked.`,
          type: 'order',
          referenceId: String(order._id),
        },
      ]);

      return res.status(200).json({
        data: {
          order,
          earnedPaise,
          walletBalancePaise: req.user.deliveryProfile.walletBalancePaise,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/earnings', async (req, res, next) => {
    try {
      const deliveredOrders = await orderModel.find({
        deliveryPartnerId: req.user._id,
        status: 'delivered',
      }).sort({ deliveredAt: -1 });
      return res.status(200).json({
        data: {
          todayEarningsPaise: req.user.deliveryProfile?.todayEarningsPaise || 0,
          walletBalancePaise: req.user.deliveryProfile?.walletBalancePaise || 0,
          totalDeliveries: req.user.deliveryProfile?.totalDeliveries || 0,
          deliveries: deliveredOrders.map((o) => ({
            orderId: o._id,
            orderNumber: o.orderNumber,
            deliveredAt: o.deliveredAt || o.updatedAt,
            customerName: o.customerSnapshot?.name,
            payoutPaise: o.deliveryPayout?.totalPaise || 60000,
          })),
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { createDeliveryRouter };
