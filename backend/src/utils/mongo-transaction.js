const mongoose = require('mongoose');

async function runMongoTransaction(work) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

function inSession(query, session) {
  return session ? query.session(session) : query;
}

module.exports = { inSession, runMongoTransaction };
