function publicOrder(order) {
  if (order && typeof order.toJSON === 'function') return order.toJSON();
  if (!order || typeof order !== 'object') return order;
  const { customerId, idempotencyKey, requestHash, ...safeOrder } = order;
  return safeOrder;
}

function createOrderController(orderService) {
  return {
    async list(req, res, next) {
      try {
        const result = await orderService.list(
          req.vendor._id,
          req.validatedOrderQuery,
        );
        return res.status(200).json({
          data: {
            ...result,
            orders: result.orders.map(publicOrder),
          },
        });
      } catch (error) {
        return next(error);
      }
    },

    async get(req, res, next) {
      try {
        const order = await orderService.get(req.vendor._id, req.params.id);
        return res.status(200).json({ data: { order: publicOrder(order) } });
      } catch (error) {
        return next(error);
      }
    },

    async summary(req, res, next) {
      try {
        const result = await orderService.summary(req.vendor._id);
        return res.status(200).json({
          data: {
            ...result,
            recentOrders: result.recentOrders.map(publicOrder),
          },
        });
      } catch (error) {
        return next(error);
      }
    },

    async updateStatus(req, res, next) {
      try {
        const order = await orderService.updateStatus(
          req.vendor._id,
          req.params.id,
          req.body,
        );
        return res.status(200).json({ data: { order: publicOrder(order) } });
      } catch (error) {
        return next(error);
      }
    },
  };
}

module.exports = { createOrderController, publicOrder };
