const { ApiError } = require('../utils/api-error');
const { inSession, runMongoTransaction } = require('../utils/mongo-transaction');

const ORDER_STATUS_TRANSITIONS = Object.freeze({
  pending: ['accepted', 'rejected', 'cancelled'],
  accepted: ['inProduction', 'cancelled'],
  inProduction: ['readyForDelivery'],
  readyForDelivery: ['completed'],
  completed: [],
  rejected: [],
  cancelled: [],
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function orderNotFound() {
  return new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found.');
}

function versionConflict() {
  return new ApiError(
    409,
    'VERSION_CONFLICT',
    'The order changed. Refresh it before trying again.',
  );
}

function createOrderService({
  orderModel,
  productModel,
  transactionRunner = runMongoTransaction,
}) {
  async function list(vendorId, query) {
    const filter = { vendorId };
    if (query.status) filter.status = query.status;
    if (query.search) {
      const search = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [
        { orderNumber: search },
        { 'customerSnapshot.name': search },
        { 'items.productName': search },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [orders, total] = await Promise.all([
      orderModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
      orderModel.countDocuments(filter),
    ]);

    return {
      orders,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async function get(vendorId, orderId) {
    const order = await orderModel.findOne({ _id: orderId, vendorId });
    if (!order) throw orderNotFound();
    return order;
  }

  async function summary(vendorId) {
    const statuses = Object.keys(ORDER_STATUS_TRANSITIONS);
    const counts = await Promise.all(statuses.map(async (status) => [
      status,
      await orderModel.countDocuments({ vendorId, status }),
    ]));
    const recentOrders = await orderModel.find({ vendorId })
      .sort({ createdAt: -1 })
      .limit(5);
    const byStatus = Object.fromEntries(counts);

    return {
      counts: byStatus,
      pendingCount: byStatus.pending,
      activeCount:
        byStatus.accepted + byStatus.inProduction + byStatus.readyForDelivery,
      recentOrders,
    };
  }

  async function updateStatus(vendorId, orderId, input) {
    return transactionRunner(async (session) => {
      const filter = { _id: orderId, vendorId };
      const existing = await inSession(orderModel.findOne(filter), session);
      if (!existing) throw orderNotFound();

      if (existing.status === input.status) return existing;
      if (existing.version !== input.expectedVersion) throw versionConflict();

      const allowed = ORDER_STATUS_TRANSITIONS[existing.status] || [];
      if (!allowed.includes(input.status)) {
        throw new ApiError(
          409,
          'INVALID_STATUS_TRANSITION',
          `Cannot change order status from ${existing.status} to ${input.status}.`,
        );
      }

      const shouldRestock =
        (input.status === 'rejected' || input.status === 'cancelled') &&
        (existing.status === 'pending' || existing.status === 'accepted');
      const items = (existing.items || []).map((item) => {
        if (shouldRestock && item.inventoryState === 'reserved') {
          return { ...item, inventoryState: 'restocked' };
        }
        return item;
      });

      if (shouldRestock) {
        for (const item of existing.items || []) {
          if (item.inventoryState !== 'reserved') continue;
          const product = await productModel.findOneAndUpdate(
            { _id: item.productId, vendorId },
            { $inc: { stockQuantity: item.quantity } },
            { new: true, runValidators: true, ...(session ? { session } : {}) },
          );
          if (!product) {
            throw new ApiError(
              409,
              'INVENTORY_RESTOCK_FAILED',
              'Order stock could not be restored. Please retry.',
            );
          }
        }
      }

      const statusHistory = [
        ...(existing.statusHistory || []),
        {
          fromStatus: existing.status,
          toStatus: input.status,
          actorType: 'vendor',
          actorId: vendorId,
          ...(input.reason ? { reason: input.reason } : {}),
          changedAt: new Date(),
        },
      ];
      const updated = await orderModel.findOneAndUpdate(
        {
          ...filter,
          status: existing.status,
          version: input.expectedVersion,
        },
        {
          $set: { status: input.status, statusHistory, items },
          $inc: { version: 1 },
        },
        {
          new: true,
          runValidators: true,
          ...(session ? { session } : {}),
        },
      );
      if (!updated) throw versionConflict();
      return updated;
    });
  }

  return { get, list, summary, updateStatus };
}

module.exports = { createOrderService, ORDER_STATUS_TRANSITIONS };
