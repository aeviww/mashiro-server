import { hash } from "../tokens.mjs";

export function authorizationUrl(client, state, verifier) {
  const url = new URL(client.authorize);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: client.id,
    redirect_uri: client.callback,
    scope: client.scope,
    state,
  }).toString();

  if (client.pkce) {
    url.searchParams.set("code_challenge", hash(verifier));
    url.searchParams.set("code_challenge_method", "S256");
  }
  return url.href;
}

export async function fetchProfile(client, code, verifier, send) {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: client.id,
    client_secret: client.secret,
    redirect_uri: client.callback,
  });
  if (client.pkce) body.set("code_verifier", verifier);

  const request = { redirect: "error", signal: AbortSignal.timeout(10000) };
  const token = await send(client.token, { ...request, method: "POST", body });
  if (!token.ok) return null;

  const { access_token } = await token.json();
  if (!access_token) return null;

  const response = await send(client.profile, {
    ...request,
    headers: { authorization: client.scheme + " " + access_token },
  });
  if (!response.ok) return null;

  const profile = await response.json();
  if (!profile?.id) return null;
  const name = client.displayName(profile);
  if (typeof name !== "string" || !name.trim()) return null;
  return { provider: client.name, id: String(profile.id), name, avatarUrl: client.avatarUrl(profile) };
}
