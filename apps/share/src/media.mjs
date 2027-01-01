export function audioInfo(codec) {
  const value = String(codec || "mp3").toLowerCase();
  if (value.includes("flac")) return { mime: "audio/flac", ext: "flac" };
  if (value.includes("aac") || value.includes("m4a")) {
    return { mime: "audio/mp4", ext: "m4a" };
  }
  return { mime: "audio/mpeg", ext: "mp3" };
}

export function downloadName(meta) {
  const base = [meta.artist, meta.title].filter(Boolean).join(" - ") || "track";
  const safe = base.replace(/[\\/:*?"<>|]+/g, "_").trim() || "track";
  return `${safe}.${audioInfo(meta.codec).ext}`;
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function formatBytes(value) {
  const bytes = Number(value) || 0;
  if (bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  const megabytes = bytes / (1024 * 1024);
  return `${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} МБ`;
}

export function sourceLink(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && /^music\.yandex\.(ru|by|kz|uz|com)$/.test(url.hostname)
      ? url.toString()
      : "";
  } catch {
    return "";
  }
}
