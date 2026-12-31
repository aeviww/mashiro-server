import { z } from "zod";

const rgb = z.array(z.int().min(0).max(255)).length(3);
const theme = z.strictObject({
  author: z.literal("aevi").default("aevi"),
  id: z.string().regex(/^[a-z0-9-]+$/).max(40),
  name: z.string().trim().min(1).max(24),
  description: z.string().trim().min(1).max(120),
  accent: rgb.optional(),
  design: z.record(z.string(), z.json()).optional(),
  playerHeight: z.int().min(60).max(140).optional(),
  volumeDisplay: z.enum(["slider", "percent", "both"]).optional(),
  palette: z.strictObject({
    background: rgb, surface: rgb, raised: rgb, hover: rgb, text: rgb,
  }),
});
const maxImages = 8 * 1024 * 1024;
const image = z.string().max(Math.ceil(maxImages / 3) * 4).refine(value => {
  const bytes = Buffer.from(value, "base64");
  if (bytes.length < 12 || bytes.toString("base64") !== value) return false;
  const header = bytes.subarray(0, 12).toString("latin1");
  return header.startsWith("\x89PNG\r\n\x1a\n") || header.startsWith("\xff\xd8\xff")
    || /^GIF8[79]a/.test(header) || (header.startsWith("RIFF") && header.endsWith("WEBP"));
});
const slots = ["wallpaper", "play", "knob", "search", "volume", "logo"];
const images = z.strictObject(Object.fromEntries(slots.map(key => [key, image.nullish()])))
  .refine(values => Object.values(values).reduce((n, v) => n + (v ? Buffer.byteLength(v, "base64") : 0), 0) <= maxImages);
const design = z.record(z.string(), z.unknown()).refine(value => {
  try { return Buffer.byteLength(JSON.stringify(value)) <= 65536; } catch { return false; }
});
export const submission = theme.omit({ id: true, author: true, design: true }).extend({
  bio: z.string().trim().max(180).optional(),
  bundle: z.strictObject({ design: design.optional(), images: images.optional() }).optional(),
});
export const statuses = ["pending", "approved", "rejected"];
export const decision = z.strictObject({
  status: z.enum(["approved", "rejected"]), note: z.string().trim().max(300).default(""),
});
export const themeCatalog = z.array(theme).max(100).refine(items => new Set(items.map(item => item.id)).size === items.length);
