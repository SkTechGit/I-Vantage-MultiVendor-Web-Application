import { z } from "zod";

export const consultantResourceCreateSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(""),
  category: z.enum(["onboarding", "compliance", "sales", "operations"]).default("onboarding"),
}).strict();
