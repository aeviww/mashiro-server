const coverHosts = new Set(["avatars.yandex.net", "avatars.mds.yandex.net",
  "music-avatars.music.yandex.net"]);

export function trackCoverUrl(value) {
  if (typeof value !== "string") return null;
  const uri = value.trim().replaceAll("%%", "200x200");
  try {
    const url = new URL(uri.includes("://") ? uri : "https://" + uri.replace(/^\/\//, ""));
    if (url.protocol !== "https:" || !coverHosts.has(url.host) || url.username || url.password ||
      url.pathname === "/" || url.href.length >= 400) return null;
    return url.href;
  } catch {
    return null;
  }
}
