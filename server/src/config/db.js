const mongoose = require('mongoose');

let mongodInstance = null;

module.exports = async function connectDB() {
  const uri = process.env.MONGODB_URI;
  const isProd = process.env.NODE_ENV === 'production';

  if (uri) {
    const isLocal = uri.includes('localhost') || uri.includes('127.0.0.1');
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: isLocal ? 2000 : 5000 });
      console.log(`MongoDB connected (${isLocal ? 'local' : 'remote'})`);
      return;
    } catch (err) {
      if (isProd) throw err;
      console.warn('MongoDB connection failed (' + err.message + '). Falling back to in-memory dev database...');
    }
  }

  if (isProd) {
    throw new Error('MONGODB_URI is required in production.');
  }

  // Automatic fallback for development using MongoMemoryServer
  try {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mongodInstance = await MongoMemoryServer.create();
    const memUri = mongodInstance.getUri();
    await mongoose.connect(memUri);
    console.log('MongoDB connected (in-memory dev database at ' + memUri + ')');
  } catch (err) {
    throw new Error('Failed to connect to MongoDB: ' + err.message);
  }
};

