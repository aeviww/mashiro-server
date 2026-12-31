import { z } from "zod";

const rgb = z.array(z.int().min(0).max(255)).length(3);
const theme = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/).max(40),
  name: z.string().trim().min(1).max(24),
  description: z.string().trim().min(1).max(120),
  accent: rgb.optional(),
  volumeDisplay: z.enum(["slider", "percent", "both"]).optional(),
  palette: z.strictObject({
    background: rgb, surface: rgb, raised: rgb, hover: rgb, text: rgb,
  }),
});
export const submission = theme.omit({ id: true }).extend({ bio: z.string().trim().max(180).optional() });
export const themeCatalog = z.array(theme).max(100).refine(items => new Set(items.map(item => item.id)).size === items.length);
