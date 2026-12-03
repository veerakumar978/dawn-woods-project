const mongoose = require('mongoose');

let lastConnectOptions = null;
let connectPromise = null;
let reconnectTimer = null;

mongoose.connection.on('disconnected', () => {
  console.error('MongoDB connection lost; health endpoint will report disconnected.');
  if (lastConnectOptions && !reconnectTimer) {
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (lastConnectOptions && mongoose.connection.readyState === 0) {
        connectDatabase(lastConnectOptions).catch((err) => {
          console.error(`MongoDB reconnect failed (${err.name}): ${err.message}`);
        });
      }
    }, 5000);
    if (reconnectTimer.unref) reconnectTimer.unref();
  }
});

mongoose.connection.on('error', (error) => {
  const errorType =
    typeof error.name === 'string' && /^[A-Za-z]+$/.test(error.name)
      ? error.name
      : 'ConnectionError';
  console.error(`MongoDB connection error (${errorType}); details redacted.`);
});

async function connectDatabase({ uri, serverSelectionTimeoutMS = 15000, dbName }) {
  lastConnectOptions = { uri, serverSelectionTimeoutMS, dbName };
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (connectPromise) return connectPromise;

  connectPromise = mongoose.connect(uri, {
    serverSelectionTimeoutMS: Math.max(serverSelectionTimeoutMS, 15000),
    connectTimeoutMS: 15000,
    socketTimeoutMS: 45000,
    heartbeatFrequencyMS: 10000,
    retryWrites: true,
    retryReads: true,
    ...(dbName ? { dbName } : {}),
  }).then(() => {
    console.info('MongoDB connection established successfully.');
    return mongoose.connection;
  }).finally(() => {
    connectPromise = null;
  });

  return connectPromise;
}

async function disconnectDatabase() {
  lastConnectOptions = null;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

function getDatabaseStatus() {
  return mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
}

module.exports = { connectDatabase, disconnectDatabase, getDatabaseStatus };
