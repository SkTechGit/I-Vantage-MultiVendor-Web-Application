import { Router } from "express";
import { authenticate, authorize } from "../auth/auth.middleware.js";
import { authRateLimiter } from "../../middlewares/rateLimit.middleware.js";
import {
  subscribe,
  unsubscribe,
  getSubscribers,
} from "./subscriber.controller.js";

const router = Router();
const superAdminOnly = [authenticate, authorize(["super_admin"])];
const subscribeLimiter = authRateLimiter(5, 15 * 60 * 1000, "newsletter_subscribe");

// Public endpoints
router.post("/subscribe", subscribeLimiter, subscribe);
router.post("/unsubscribe", unsubscribe);

// Admin-only management endpoint
router.get("/subscribers", superAdminOnly, getSubscribers);

export default router;
