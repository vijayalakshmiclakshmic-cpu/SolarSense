const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const DEFAULT_URI = 'mongodb://127.0.0.1:27017/solarsense';
let memoryServer = null;

/**
 * Connects to MongoDB.
 *  1. MONGO_URI from .env (Atlas or local MongoDB), default mongodb://127.0.0.1:27017/solarsense
 *  2. If that is unreachable and we are NOT in production, start a built-in MongoDB
 *     (mongodb-memory-server) that stores its files in backend/.data so nothing is lost on restart.
 *     This means "npm run dev" works even if MongoDB is not installed.
 */
async function connectDB(uri) {
  const target = uri || DEFAULT_URI;
  try {
    await mongoose.connect(target, { serverSelectionTimeoutMS: 5000 });
    console.log(`MongoDB connected → ${target.replace(/\/\/([^@/]+)@/, '//***@')}`);
    return 'mongodb';
  } catch (err) {
    console.error(`\n✖ Could not reach MongoDB at ${target.replace(/\/\/([^@/]+)@/, '//***@')}\n  Reason: ${err.message}`);
    if (process.env.NODE_ENV === 'production' || process.env.MEMORY_DB_FALLBACK === 'false') throw err;
  }

  console.log('→ Starting the built-in MongoDB instead (data saved in backend/.data)…');
  try {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const dbPath = path.join(__dirname, '..', '..', '.data');
    fs.mkdirSync(dbPath, { recursive: true });
    memoryServer = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger' } });
    await mongoose.connect(memoryServer.getUri('solarsense'));
    console.log('Built-in MongoDB connected.');
    return 'embedded';
  } catch (e) {
    console.error('✖ The built-in MongoDB could not start:', e.message);
    console.error('  Fix: install MongoDB Community Server (https://www.mongodb.com/try/download/community) and start it,\n' +
      '       or put a MongoDB Atlas connection string in backend/.env as MONGO_URI.');
    throw e;
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}

module.exports = connectDB;
module.exports.disconnectDB = disconnectDB;
