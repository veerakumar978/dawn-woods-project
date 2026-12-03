const { createHealthService } = require('../services/health-service');

function createHealthController(getDatabaseStatus) {
  const getHealth = createHealthService(getDatabaseStatus);
  return function health(req, res) {
    return res.status(200).json({ data: getHealth() });
  };
}

module.exports = { createHealthController };
