import Notification from "./notification.model.js";
import { realtimeHub } from "../realtime/realtime.hub.js";
import mongoose from "mongoose";

/**
 * Creates and broadcasts a real-time notification
 */
export const createNotification = async ({
  title,
  message,
  category = "system",
  priority = "normal",
  actionUrl = "/admin/dashboard",
  recipientId = null,
  audience = "admin",
  metadata = {},
  session = null,
  broadcast = true,
}) => {
  const notificationFields = {
    title,
    message,
    category,
    priority,
    actionUrl,
    recipientId,
    audience,
    metadata,
    isRead: false,
  };
  const [notification] = await Notification.create([notificationFields], { session });
  if (!broadcast) return notification;

  await publishNotification(notification);
  return notification;
};

export const publishNotification = async (notification) => {
  const { audience, recipientId } = notification;
  if (audience === "consultant" && recipientId) {
    const unreadCount = await Notification.countDocuments({
      recipientId,
      audience: "consultant",
      isRead: false,
    });

    // F-03: Targeted per-user channel + IDs only (no PII fanout)
    realtimeHub.broadcastToUser(recipientId, "notifications", "NEW_NOTIFICATION", {
      notificationId: notification._id.toString(),
      unreadCount,
      timestamp: Date.now(),
    });
  } else {
    const unreadCount = await Notification.countDocuments({
      audience: "admin",
      isRead: false,
    });

    // F-03: Restrict admin notifications strictly to super_admin role & IDs only
    realtimeHub.broadcastToRoles(["super_admin"], "notifications", "NEW_NOTIFICATION", {
      notificationId: notification._id.toString(),
      unreadCount,
      timestamp: Date.now(),
    });
    realtimeHub.broadcastToRoles(["super_admin"], "dashboard", "METRIC_UPDATE", {
      unreadNotifications: unreadCount,
    });
  }
};

/**
 * Auto-seeds initial notifications from actual DB records if empty
 */
export const seedInitialNotifications = async () => {
  try {
    const count = await Notification.countDocuments();
    if (count > 0) return;

    const db = mongoose.connection?.db;
    if (!db) return;

    // 1. Fetch real recent leads from marketplace_leads
    const leadsCol = db.collection("marketplace_leads");
    const recentLeads = await leadsCol
      .find({})
      .sort({ createdAt: -1 })
      .limit(4)
      .toArray();

    for (const l of recentLeads) {
      const client = l.clientName || l.fullName || l.name || "Commercial Client";
      const property = l.propertyTitle || l.listingTitle || "Managed Workspace";
      const plan = l.workspaceType || l.plan || "Dedicated Office";
      await Notification.create({
        title: `New Commercial Enquiry: ${client}`,
        message: `${client} (${l.phone || l.email || "Verified Lead"}) enquired for ${property} • ${plan}.`,
        category: "lead",
        priority: "high",
        actionUrl: "/admin/leads",
        metadata: { leadId: l._id, email: l.email, phone: l.phone },
        isRead: false,
        createdAt: l.createdAt || new Date(),
      });
    }

    // 2. Fetch real vendor activity
    const usersCol = db.collection("marketplace_users");
    const vendors = await usersCol
      .find({ role: "vendor" })
      .sort({ lastLogin: -1 })
      .limit(2)
      .toArray();

    for (const v of vendors) {
      if (v.lastLogin) {
        await Notification.create({
          title: `Vendor Partner Live: ${v.businessName || v.name}`,
          message: `${v.businessName || v.name} (${v.email}) signed in from ${v.lastLoginIp || "127.0.0.1"}.`,
          category: "vendor",
          priority: "normal",
          actionUrl: "/admin/team",
          metadata: { vendorId: v._id, email: v.email },
          isRead: false,
          createdAt: v.lastLogin || new Date(),
        });
      }
    }

    // 3. System operational alert
    await Notification.create({
      title: "Database & Authentication Operational",
      message: "Live synchronization active across Cloudflare tunnel & dual-auth session cookies.",
      category: "system",
      priority: "low",
      actionUrl: "/admin/dashboard",
      isRead: false,
      createdAt: new Date(),
    });
  } catch (seedErr) {
    console.warn("[seedInitialNotifications] Warning:", seedErr.message);
  }
};

/**
 * Retrieves notifications with unread counts
 */
export const getNotifications = async ({
  limit = 30,
  category = "all",
  unreadOnly = false,
  recipientId = null,
  audience = "admin",
} = {}) => {
  if (audience === "admin") {
    await seedInitialNotifications();
  }

  const query = { audience };
  if (recipientId) {
    query.recipientId = recipientId;
  }
  if (category && category !== "all") {
    query.category = category;
  }
  if (unreadOnly) {
    query.isRead = false;
  }

  const unreadFilter = { audience, isRead: false };
  if (recipientId) {
    unreadFilter.recipientId = recipientId;
  }

  const [notifications, unreadCount, total] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(Number(limit) || 30)
      .lean(),
    Notification.countDocuments(unreadFilter),
    Notification.countDocuments(query),
  ]);

  return {
    notifications,
    unreadCount,
    total,
  };
};

/**
 * Marks a single notification as read
 */
export const markAsRead = async (notificationId, scopeFilter = {}) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, ...scopeFilter },
    { isRead: true, readAt: new Date() },
    { returnDocument: "after" }
  ).lean();

  if (!notification) {
    throw new Error("Notification not found.");
  }

  const unreadFilter = {
    audience: notification.audience || "admin",
    isRead: false,
  };
  if (notification.recipientId) {
    unreadFilter.recipientId = notification.recipientId;
  }
  const unreadCount = await Notification.countDocuments(unreadFilter);

  if (notification.audience === "consultant" && notification.recipientId) {
    realtimeHub.broadcastToUser(notification.recipientId, "notifications", "NOTIFICATION_READ", {
      notificationId,
      unreadCount,
      timestamp: Date.now(),
    });
  } else {
    realtimeHub.broadcastToRoles(["super_admin"], "notifications", "NOTIFICATION_READ", {
      notificationId,
      unreadCount,
      timestamp: Date.now(),
    });
  }

  return { notification, unreadCount };
};

/**
 * Marks all notifications as read
 */
export const markAllAsRead = async (scopeFilter = { audience: "admin" }) => {
  const result = await Notification.updateMany(
    { ...scopeFilter, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );

  if (scopeFilter.audience === "consultant" && scopeFilter.recipientId) {
    realtimeHub.broadcastToUser(scopeFilter.recipientId, "notifications", "NOTIFICATIONS_ALL_READ", {
      unreadCount: 0,
      timestamp: Date.now(),
    });
  } else {
    realtimeHub.broadcastToRoles(["super_admin"], "notifications", "NOTIFICATIONS_ALL_READ", {
      unreadCount: 0,
      timestamp: Date.now(),
    });
  }

  return {
    success: true,
    modifiedCount: result.modifiedCount,
    unreadCount: 0,
  };
};

/**
 * Deletes a single notification
 */
export const deleteNotification = async (notificationId) => {
  const deleted = await Notification.findByIdAndDelete(notificationId);
  const unreadCount = await Notification.countDocuments({ audience: "admin", isRead: false });

  realtimeHub.broadcastToRoles(["super_admin"], "notifications", "NOTIFICATION_DELETED", {
    notificationId,
    unreadCount,
    timestamp: Date.now(),
  });

  return { success: true, deleted, unreadCount };
};

/**
 * Deletes all notifications
 */
export const clearAllNotifications = async () => {
  await Notification.deleteMany({ audience: "admin" });
  realtimeHub.broadcastToRoles(["super_admin"], "notifications", "NOTIFICATIONS_ALL_READ", {
    unreadCount: 0,
    timestamp: Date.now(),
  });
  return { success: true, unreadCount: 0 };
};
