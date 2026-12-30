import { readFile, stat } from "node:fs/promises";
import sharp from "sharp";

export const width = 1200;
export const height = 630;

async function render(path) {
  const bytes = await readFile(path);
  // Only decode raster uploads, regardless of the supplied Content-Type.
  if (!/^\xff\xd8\xff|^\x89PNG\r\n\x1a\n|^GIF8[79]a|^RIFF....WEBP/s.test(bytes.toString("latin1", 0, 12))) {
    throw new Error("Unsupported cover");
  }
  const cover = await sharp(bytes, { limitInputPixels: 25_000_000 })
    .rotate().resize(height, height, { fit: "inside" })
    .flatten({ background: "#100d14" }).png().toBuffer();
  return sharp(cover).resize(width, height).blur(42).modulate({ brightness: 0.58 })
    .composite([{ input: cover, gravity: "centre" }]).jpeg({ quality: 87 }).toBuffer();
}

export function previewRenderer(fallback) {
  const cache = new Map();
  async function cached(path) {
    const key = path + ":" + (await stat(path)).mtimeMs;
    if (!cache.has(key)) {
      if (cache.size >= 32) cache.delete(cache.keys().next().value);
      cache.set(key, render(path).catch(error => {
        cache.delete(key);
        throw error;
      }));
    }
    return cache.get(key);
  }
  return path => path ? cached(path).catch(() => cached(fallback)) : cached(fallback);
}
