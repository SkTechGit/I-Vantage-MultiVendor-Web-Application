import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

export const DEFAULT_DOCUMENT_GENERATION_WEBHOOK_URL =
  "https://ai.assetsense.in/webhook/be8b8374-61a3-4bdb-93b8-254753a4b654";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const env = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || "development",

  mongoUri: process.env.MONGODB_URI,
  mongoDnsServers: (process.env.MONGODB_DNS_SERVERS || "")
    .split(",")
    .map((server) => server.trim())
    .filter(Boolean),
  clientUrl: process.env.CLIENT_URL,
  contactFormWebhookUrl: process.env.CONTACT_FORM_WEBHOOK_URL || "",
  documentGenerationWebhookUrl:
    process.env.DOCUMENT_GENERATION_WEBHOOK_URL ||
    DEFAULT_DOCUMENT_GENERATION_WEBHOOK_URL,
  trustProxyHops: Number(process.env.TRUST_PROXY_HOPS || 1),
  internalServiceKey: process.env.INTERNAL_SERVICE_KEY || "",

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpires: process.env.ACCESS_TOKEN_EXPIRES || "15m",
    refreshExpires: process.env.REFRESH_TOKEN_EXPIRES || "7d",
  },

  ivc: {
    enabled: process.env.IVC_ENABLED !== "false",
    resourceLinkTtlSeconds: Number(process.env.IVC_RESOURCE_MAX_LINK_TTL_SECONDS || 300),
    emailVerifyTtlHours: Number(process.env.EMAIL_VERIFY_TTL_HOURS || 24),
    appRetentionDays: Number(process.env.APP_RETENTION_DAYS || 90),
    leadSlaMinutes: Number(process.env.LEAD_SLA_MINUTES || 15),
    businessHours: process.env.BUSINESS_HOURS || "Mon-Sat 10:00-19:00 IST",
    consultantCapacityTarget: Number(process.env.CONSULTANT_CAPACITY_TARGET || 10),
    companyDefaultPhone: process.env.COMPANY_DEFAULT_PHONE || "+91 99078 00600",
    companyDefaultEmail: process.env.COMPANY_DEFAULT_EMAIL || "info@i-vantage.in",
  },
};

export default env;
