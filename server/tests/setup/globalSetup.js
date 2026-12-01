import { MongoMemoryReplSet } from "mongodb-memory-server";

let replSet = null;

export async function setup() {
  process.env.NODE_ENV = "test";
  process.env.JWT_ACCESS_SECRET =
    process.env.JWT_ACCESS_SECRET || "test_access_secret_ivc_32_chars_minimum";
  process.env.JWT_REFRESH_SECRET =
    process.env.JWT_REFRESH_SECRET || "test_refresh_secret_ivc_32_chars_min";
  process.env.ACCESS_TOKEN_EXPIRES = process.env.ACCESS_TOKEN_EXPIRES || "15m";
  process.env.REFRESH_TOKEN_EXPIRES = process.env.REFRESH_TOKEN_EXPIRES || "7d";
  process.env.INTERNAL_SERVICE_KEY =
    process.env.INTERNAL_SERVICE_KEY || "test_internal_service_key_secret";

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [{ launchTimeout: 45000 }],
  });

  process.env.MONGODB_URI = replSet.getUri();
}

export async function teardown() {
  if (replSet) {
    await replSet.stop({ force: true });
    replSet = null;
  }
}
