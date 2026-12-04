import { setServers } from "node:dns";
import mongoose from "mongoose";
import env from "./env.config.js";
import { seedProfessionals } from "../modules/professionals/professionals.seed.js";
import { seedMarketplaceCategories } from "../modules/marketplace-categories/category.seed.js";

const connectDB = async () => {
  if (env.nodeEnv === "test") {
    return;
  }

  const uri = env.mongoUri;
  if (!uri) {
    const error = new Error("MONGODB_URI is not defined in environment configuration.");
    console.error(error.message);
    throw error;
  }

  if (env.mongoDnsServers.length > 0) {
    try {
      setServers(env.mongoDnsServers);
    } catch (error) {
      throw new Error(`Invalid MONGODB_DNS_SERVERS configuration: ${error.message}`);
    }
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log("MongoDB connected successfully");
    seedMarketplaceCategories().catch((err) =>
      console.error("Categories seed error:", err.message)
    );
    seedProfessionals().catch((err) =>
      console.error("Professionals seed error:", err.message)
    );
  } catch (err) {
    console.error("Error connecting to MongoDB:", err.message || err);
    throw err;
  }
};

export default connectDB;
