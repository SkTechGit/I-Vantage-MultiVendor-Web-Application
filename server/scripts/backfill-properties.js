import "dotenv/config";
import dns from "node:dns";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import env from "../src/config/env.config.js";
import Listing from "../src/modules/listings/listing.model.js";
import Property from "../src/modules/properties/property.model.js";
import "../src/modules/users/user.model.js";

function normalizeKeyPart(val) {
  return String(val || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.,;]+$/, "");
}

function derivePropertyName(groupListings) {
  const first = groupListings[0];
  const rawTitle = String(first?.title || "").trim();
  const area = String(first?.location?.area || "").trim();
  const address = String(first?.location?.address || "").trim();
  if (groupListings.length === 1 && rawTitle) {
    return rawTitle;
  }
  const vendorName =
    first?.vendorId?.businessName ||
    first?.vendorId?.name ||
    first?.vendorId?.fullName;
  if (vendorName && area) {
    return `${vendorName} - ${area}`;
  }
  return address || rawTitle || "i-VANTAGE Managed Property";
}

/**
 * Dynamically groups existing listings without `propertyId` by (vendorId + city + address)
 * and creates `Property` records with `status: "unassigned"`, `consultantId: null`,
 * and `manualReviewRequired: true`.
 * Completely idempotent: skips any listing that already has a `propertyId`.
 */
export async function backfillProperties({ commit = false, log = console.log } = {}) {
  const unlinkedListings = await Listing.find({ propertyId: null })
    .populate("vendorId", "name fullName businessName email phone")
    .lean();

  const groupsMap = new Map();
  for (const listing of unlinkedListings) {
    const vendorIdStr = listing.vendorId?._id?.toString() || listing.vendorId?.toString?.() || "unassigned-vendor";
    const cityNorm = normalizeKeyPart(listing.location?.city || "gurugram");
    const addrNorm = normalizeKeyPart(listing.location?.address || listing.location?.area || listing.slug);
    const groupKey = `${vendorIdStr}::${cityNorm}::${addrNorm}`;

    if (!groupsMap.has(groupKey)) {
      groupsMap.set(groupKey, []);
    }
    groupsMap.get(groupKey).push(listing);
  }

  const groups = [];
  for (const [groupKey, groupListings] of groupsMap.entries()) {
    const first = groupListings[0];
    const vendor = typeof first.vendorId === "object" && first.vendorId?._id ? first.vendorId : null;
    groups.push({
      groupKey,
      name: derivePropertyName(groupListings),
      address: String(first.location?.address || first.location?.area || "Address Pending").trim(),
      city: normalizeKeyPart(first.location?.city || "gurugram"),
      area: String(first.location?.area || first.location?.city || "Sector").trim(),
      geo: {
        lat: typeof first.location?.lat === "number" ? first.location.lat : null,
        lng: typeof first.location?.lng === "number" ? first.location.lng : null,
      },
      partner: {
        name: vendor?.businessName || vendor?.name || vendor?.fullName || "",
        phone: vendor?.phone || "",
        email: vendor?.email || "",
        vendorUserId: vendor?._id || (mongoose.Types.ObjectId.isValid(first.vendorId) ? first.vendorId : null),
      },
      listingIds: groupListings.map((l) => l._id),
      listingTitles: groupListings.map((l) => l.title),
    });
  }

  const summary = {
    mode: commit ? "commit" : "dry-run",
    unlinkedListingsCount: unlinkedListings.length,
    propertyGroupsCount: groups.length,
    propertiesCreated: 0,
    listingsLinked: 0,
    groups: groups.map((g) => ({
      name: g.name,
      city: g.city,
      area: g.area,
      listingCount: g.listingIds.length,
    })),
  };

  if (!commit || groups.length === 0) {
    log(
      `[BackfillProperties] (${summary.mode}) Found ${summary.unlinkedListingsCount} unlinked listing(s) across ${summary.propertyGroupsCount} property group(s).`
    );
    return summary;
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      for (const group of groups) {
        const stillUnlinkedCount = await Listing.countDocuments({
          _id: { $in: group.listingIds },
          propertyId: null,
        }).session(session);

        if (stillUnlinkedCount === 0) {
          continue;
        }

        const [propertyDoc] = await Property.create(
          [
            {
              name: group.name,
              address: group.address,
              city: group.city,
              area: group.area,
              geo: group.geo,
              partner: group.partner,
              consultantId: null,
              status: "unassigned",
              manualReviewRequired: true,
              notes: `Backfilled automatically from ${stillUnlinkedCount} listing(s).`,
            },
          ],
          { session }
        );

        const updateRes = await Listing.updateMany(
          { _id: { $in: group.listingIds }, propertyId: null },
          { $set: { propertyId: propertyDoc._id } },
          { session }
        );

        summary.propertiesCreated += 1;
        summary.listingsLinked += updateRes.modifiedCount || 0;
      }
    });
  } finally {
    await session.endSession();
  }

  log(
    `[BackfillProperties] Committed ${summary.propertiesCreated} property record(s) and linked ${summary.listingsLinked} listing(s).`
  );
  return summary;
}

async function runCli() {
  const args = process.argv.slice(2);
  const commit = args.includes("--commit");

  if (!env.mongoUri) {
    console.error("[BackfillProperties] MONGO_URI is not configured.");
    process.exit(1);
  }

  if (env.mongoUri.startsWith("mongodb+srv://")) {
    dns.setServers(["1.1.1.1", "8.8.8.8"]);
  }

  await mongoose.connect(env.mongoUri);
  try {
    const result = await backfillProperties({ commit });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error("[BackfillProperties] Fatal error:", err);
    process.exit(1);
  });
}
