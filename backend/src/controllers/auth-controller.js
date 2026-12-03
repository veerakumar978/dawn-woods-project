function createAuthController(authService) {
  return {
    async register(req, res, next) {
      try {
        const result = await authService.register(req.body);
        return res.status(201).json({ data: result });
      } catch (error) {
        return next(error);
      }
    },

    async login(req, res, next) {
      try {
        const result = await authService.login(req.body);
        return res.status(200).json({ data: result });
      } catch (error) {
        return next(error);
      }
    },

    async refresh(req, res, next) {
      try {
        const result = await authService.refresh(req.body.refreshToken);
        return res.status(200).json({ data: result });
      } catch (error) {
        return next(error);
      }
    },

    async logout(req, res, next) {
      try {
        await authService.logout(req.body.refreshToken);
        return res.status(204).end();
      } catch (error) {
        return next(error);
      }
    },

    me(req, res) {
      return res.status(200).json({ data: { vendor: req.vendor.toJSON() } });
    },
  };
}

module.exports = { createAuthController };
