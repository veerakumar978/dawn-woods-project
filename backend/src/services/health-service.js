function createHealthService(getDatabaseStatus) {
  return function getHealth() {
    return {
      status: 'ok',
      database: getDatabaseStatus(),
      timestamp: new Date().toISOString(),
    };
  };
}

module.exports = { createHealthService };
