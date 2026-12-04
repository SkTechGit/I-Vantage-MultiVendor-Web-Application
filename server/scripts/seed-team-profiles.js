import mongoose from "mongoose";
import env from "../src/config/env.config.js";
import TeamMember from "../src/modules/team/team.model.js";

const starterProfiles = [
  {
    seedKey: "initial-saksham-agrawal",
    name: "Saksham Agrawal",
    slug: "saksham-agrawal",
    recognitionLabel: "DEVELOPED & MANAGED BY",
    isFeatured: true,
    status: "draft",
    cardStyle: "hanging-3d",
    cardAccentTheme: "blue",
  },
  {
    seedKey: "initial-team-draft-2",
    name: "",
    slug: "",
    status: "draft",
    cardStyle: "hanging-3d",
    cardAccentTheme: "blue",
  },
  {
    seedKey: "initial-team-draft-3",
    name: "",
    slug: "",
    status: "draft",
    cardStyle: "hanging-3d",
    cardAccentTheme: "blue",
  },
];

async function seedTeamProfiles() {
  if (!env.mongoUri) {
    throw new Error("MONGODB_URI is not configured.");
  }

  await mongoose.connect(env.mongoUri);
  await TeamMember.init();

  for (const profile of starterProfiles) {
    await TeamMember.updateOne(
      { seedKey: profile.seedKey },
      { $setOnInsert: profile },
      { upsert: true }
    );
  }

  console.log("Initial i-VANTAGE team profile drafts are ready.");
}

seedTeamProfiles()
  .catch((error) => {
    console.error("Team profile seed failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
