import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

let localReplSet = null;

/**
 * Connects Mongoose to the global in-memory MongoDB Replica Set (or creates one if invoked standalone).
 */
export async function startTestDb() {
  process.env.NODE_ENV = "test";
  process.env.JWT_ACCESS_SECRET =
    process.env.JWT_ACCESS_SECRET || "test_access_secret_ivc_32_chars_minimum";
  process.env.JWT_REFRESH_SECRET =
    process.env.JWT_REFRESH_SECRET || "test_refresh_secret_ivc_32_chars_min";
  process.env.ACCESS_TOKEN_EXPIRES = process.env.ACCESS_TOKEN_EXPIRES || "15m";
  process.env.REFRESH_TOKEN_EXPIRES = process.env.REFRESH_TOKEN_EXPIRES || "7d";
  process.env.INTERNAL_SERVICE_KEY =
    process.env.INTERNAL_SERVICE_KEY || "test_internal_service_key_secret";

  if (!process.env.MONGODB_URI) {
    localReplSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: "wiredTiger" },
      instanceOpts: [{ launchTimeout: 45000 }],
    });
    process.env.MONGODB_URI = localReplSet.getUri();
  }

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI);
  }
  return process.env.MONGODB_URI;
}

export async function clearTestDb() {
  if (mongoose.connection.readyState !== 1) return;
  const collections = await mongoose.connection.db.collections();
  for (const col of collections) {
    await col.deleteMany({});
  }
}

export async function stopTestDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (localReplSet) {
    await localReplSet.stop({ force: true });
    localReplSet = null;
  }
}
