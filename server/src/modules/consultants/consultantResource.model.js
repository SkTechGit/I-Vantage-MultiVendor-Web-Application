import mongoose from "mongoose";

const consultantResourceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, default: "", maxlength: 500 },
    category: {
      type: String,
      enum: ["onboarding", "compliance", "sales", "operations"],
      default: "onboarding",
      required: true,
    },
    publicId: { type: String, required: true, unique: true, immutable: true },
    resourceType: { type: String, enum: ["raw"], default: "raw", immutable: true },
    format: { type: String, enum: ["pdf"], default: "pdf", immutable: true },
    bytes: { type: Number, min: 1, required: true },
    active: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Auth", required: true },
  },
  { timestamps: true, collection: "ivc_resources" }
);

consultantResourceSchema.index({ active: 1, category: 1, createdAt: -1 });

const ConsultantResource =
  mongoose.models.ConsultantResource ||
  mongoose.model("ConsultantResource", consultantResourceSchema);

export default ConsultantResource;
