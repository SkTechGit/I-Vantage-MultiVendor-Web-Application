/**
 * Periodic SLA escalation for unresponded marketplace leads.
 * Thresholds are based on the configured business-hours SLA: 100%, 150%, and 300%.
 */

import mongoose from "mongoose";
import env from "../config/env.config.js";
import MarketplaceLead from "../modules/marketplace-leads/lead.model.js";
import { createNotification, publishNotification } from "../modules/notifications/notification.service.js";
import realtimeHub from "../modules/realtime/realtime.hub.js";
import { addBusinessMinutes } from "../modules/marketplace-leads/leadRouting.service.js";

async function runSlaMonitor(now = new Date()) {
  const leads = await MarketplaceLead.find({
    firstResponseAt: null,
    status: { $nin: ["booking_confirmed", "lost"] },
    slaDueAt: { $lte: now },
    createdAt: { $lte: now },
  })
    .select("_id assignedConsultantId createdAt slaDueAt slaStage status")
    .lean();

  const result = { total: leads.length, reminded: 0, alerted: 0, critical: 0, runAt: now.toISOString() };
  const configuredMinutes = Math.max(1, Number(env.ivc?.leadSlaMinutes) || 15);

  for (const lead of leads) {
    const createdAt = new Date(lead.createdAt);
    const firstThreshold = lead.slaDueAt || addBusinessMinutes(createdAt, configuredMinutes);
    const secondThreshold = addBusinessMinutes(createdAt, configuredMinutes * 1.5);
    const criticalThreshold = addBusinessMinutes(createdAt, configuredMinutes * 3);
    const stage = now >= criticalThreshold
      ? "critical"
      : now >= secondThreshold
        ? "breached"
        : now >= firstThreshold
          ? "warning"
          : "ok";
    if (stage === lead.slaStage) continue;

    const session = await mongoose.startSession();
    const notifications = [];
    let updated = false;
    try {
      await session.withTransaction(async () => {
        notifications.length = 0;
        updated = false;
        const change = await MarketplaceLead.updateOne(
          { _id: lead._id, slaStage: lead.slaStage },
          { $set: { slaStage: stage } },
          { session },
        );
        if (!change.modifiedCount) return;
        updated = true;
        if (stage === "ok") return;

        const severity = "high";
        const title = stage === "critical" ? "Critical lead response SLA" : stage === "breached" ? "Lead response SLA breached" : "Lead response SLA reminder";
        const thresholdPercent = stage === "critical" ? 300 : stage === "breached" ? 150 : 100;
        const message = `Lead ${lead._id} has not received a first response (${thresholdPercent}% SLA threshold reached).`;
        if (lead.assignedConsultantId) {
          notifications.push(await createNotification({
            title,
            message,
            category: "lead",
            priority: severity,
            actionUrl: `/consultants/dashboard/leads/${lead._id}`,
            recipientId: lead.assignedConsultantId,
            audience: "consultant",
            metadata: { leadId: lead._id.toString(), slaStage: stage },
            session,
            broadcast: false,
          }));
        }
        if (stage !== "warning") {
          notifications.push(await createNotification({
            title,
            message,
            category: "lead",
            priority: severity,
            actionUrl: `/admin/crm?leadId=${lead._id}`,
            audience: "admin",
            metadata: { leadId: lead._id.toString(), slaStage: stage },
            session,
            broadcast: false,
          }));
        }
      });
    } finally {
      await session.endSession();
    }
    if (!updated) continue;

    if (stage === "warning") result.reminded += 1;
    if (stage === "breached") result.alerted += 1;
    if (stage === "critical") result.critical += 1;
    if (stage === "ok") continue;

    for (const notification of notifications) {
      try {
        await publishNotification(notification);
      } catch (error) {
        console.warn("[SlaMonitor] Notification publish failed:", error.message);
      }
    }
    try {
      realtimeHub.broadcastToRoles(["super_admin"], "leads", "SLA_BREACH", {
        leadId: lead._id.toString(),
        slaStage: stage,
        timestamp: Date.now(),
      });
    } catch (error) {
      console.warn("[SlaMonitor] Realtime broadcast failed:", error.message);
    }
  }
  return result;
}

if (process.env.RUN_SLA_MONITOR === "1") {
  (async () => {
    try {
      await mongoose.connect(env.mongoUri);
      console.log("[SlaMonitor] Done:", JSON.stringify(await runSlaMonitor()));
    } catch (error) {
      console.error("[SlaMonitor] Error:", error.message);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
    }
  })();
}

export { runSlaMonitor };
