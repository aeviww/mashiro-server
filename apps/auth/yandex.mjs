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

// The native client proves who it is with a Yandex Music token. The token is never stored.
export async function yandexAccount(authorization, send) {
  const response = await send("https://api.music.yandex.net/account/status", {
    redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { authorization, "X-Yandex-Music-Client": "YandexMusicAndroid/24023621" },
  });
  if (!response.ok) return null;
  const account = (await response.json()).result?.account;
  if (!Number.isSafeInteger(account?.uid) || account.uid <= 0) return null;
  const name = account.displayName || account.fullName || account.login;
  if (typeof name !== "string" || !name.trim()) return null;
  return {
    provider: "yandex", id: String(account.uid), name,
    avatarUrl: typeof account.avatarId === "string" && account.avatarId
      ? "https://avatars.yandex.net/get-yapic/" + encodeURIComponent(account.avatarId) + "/islands-200"
      : null,
  };
}
