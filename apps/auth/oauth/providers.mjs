const providers = {
  yandex: {
    authorize: "https://oauth.yandex.ru/authorize",
    token: "https://oauth.yandex.ru/token",
    profile: "https://login.yandex.ru/info?format=json",
    scope: "login:info login:avatar",
    scheme: "OAuth",
    pkce: true,
    avatarUrl(profile) {
      const id = profile.default_avatar_id;
      if (profile.is_avatar_empty || !id) return null;
      return `https://avatars.yandex.net/get-yapic/${encodeURIComponent(id)}/islands-200`;
    },
    displayName: profile => profile.display_name || profile.login,
  },
  discord: {
    authorize: "https://discord.com/oauth2/authorize",
    token: "https://discord.com/api/oauth2/token",
    profile: "https://discord.com/api/v10/users/@me",
    scope: "identify",
    scheme: "Bearer",
    avatarUrl(profile) {
      if (!profile.avatar) return null;
      return `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png?size=256`;
    },
    displayName: profile => profile.global_name || profile.username,
  },
};

export function configuredProviders(env, origin) {
  const enabled = new Map();
  for (const [name, provider] of Object.entries(providers)) {
    const prefix = name.toUpperCase();
    const id = env[prefix + "_CLIENT_ID"];
    const secret = env[prefix + "_CLIENT_SECRET"];
    if (!id || !secret) continue;

    enabled.set(name, {
      ...provider,
      id,
      secret,
      name,
      callback: `${origin}/auth/${name}/callback`,
    });
  }
  return enabled;
}
