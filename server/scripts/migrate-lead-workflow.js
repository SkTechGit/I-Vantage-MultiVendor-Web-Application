import mongoose from "mongoose";
import env from "../src/config/env.config.js";
import { computeSlaDue } from "../src/modules/marketplace-leads/leadRouting.service.js";

const LEGACY_STATUS_MAP = {
  assigned: "new",
  follow_up: "contacted",
  site_visit_done: "site_visit_completed",
  negotiating: "negotiation",
  converted: "booking_confirmed",
  junk: "lost",
};

async function migrateLeadWorkflow() {
  const commit = process.argv.includes("--commit");
  await mongoose.connect(env.mongoUri);
  const collection = mongoose.connection.collection("marketplace_leads");
  const counts = {};

  for (const [legacyStatus, targetStatus] of Object.entries(LEGACY_STATUS_MAP)) {
    const filter = { status: legacyStatus };
    const count = await collection.countDocuments(filter);
    counts[legacyStatus] = { targetStatus, count };
    if (commit && count) {
      await collection.updateMany(filter, { $set: { status: targetStatus } });
    }
  }

  const missingSlaFilter = {
    firstResponseAt: null,
    status: { $nin: ["booking_confirmed", "lost"] },
    createdAt: { $exists: true },
    $or: [{ slaDueAt: null }, { slaDueAt: { $exists: false } }],
  };
  const missingSlaDueCount = await collection.countDocuments(missingSlaFilter);
  if (commit && missingSlaDueCount) {
    const cursor = collection.find(missingSlaFilter).project({ _id: 1, createdAt: 1 });
    const operations = [];
    for await (const lead of cursor) {
      operations.push({
        updateOne: {
          filter: { _id: lead._id, $or: [{ slaDueAt: null }, { slaDueAt: { $exists: false } }] },
          update: { $set: { slaDueAt: computeSlaDue(new Date(lead.createdAt)) } },
        },
      });
    }
    if (operations.length) await collection.bulkWrite(operations, { ordered: false });
  }

  console.log(JSON.stringify({
    mode: commit ? "commit" : "dry-run",
    migrated: commit,
    statuses: counts,
    slaDueDates: { missingBeforeMigration: missingSlaDueCount },
  }, null, 2));
}

migrateLeadWorkflow()
  .catch((error) => {
    console.error("[LeadWorkflowMigration] Failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState) await mongoose.disconnect();
  });
