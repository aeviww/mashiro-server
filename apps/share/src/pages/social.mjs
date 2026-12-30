import { escapeHtml } from "./layout.mjs";
import { width, height } from "../preview.mjs";

export function socialTags(url, title, artist, album) {
  const description = [artist, album].filter(Boolean).join(" · ");
  const image = url + "/preview.jpg";
  const alt = title + " — " + artist;
  const tags = {
    "og:type": "music.song",
    "og:site_name": "mashiro",
    "og:title": title,
    "og:description": description,
    "og:url": url,
    "og:image": image,
    "og:image:type": "image/jpeg",
    "og:image:width": width,
    "og:image:height": height,
    "og:image:alt": alt,
    "og:audio": url + "/audio",
    "twitter:card": "summary_large_image",
    "twitter:title": title,
    "twitter:description": description,
    "twitter:image": image,
    "twitter:image:alt": alt,
  };
  return Object.entries(tags).map(([key, value]) =>
    `<meta ${key.startsWith("og:") ? "property" : "name"}="${key}" content="${escapeHtml(value)}">`
  ).join("\n");
}
