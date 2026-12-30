import tailwindcss from "@tailwindcss/vite";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const envPath = new URL("../../.env", import.meta.url);
const settings = existsSync(envPath) ? parseEnv(readFileSync(envPath, "utf8")) : {};
const authPort = process.env.AUTH_PORT || settings.AUTH_PORT || 3002;
const apiPort = process.env.API_PORT || settings.API_PORT || 3001;

const core = `http://127.0.0.1:${apiPort}`;

export default defineNuxtConfig({
  devServer: { port: Number(process.env.NUXT_PORT || settings.NUXT_PORT || 3000) },
  compatibilityDate: "2026-01-01",
  modules: ["@nuxt/icon"],
  css: ["@fontsource-variable/manrope", "~/assets/main.css"],
  vite: { plugins: [tailwindcss()] },
  icon: { serverBundle: { collections: ["tabler", "fa6-brands"] } },
  routeRules: {
    "/**": {
      headers: {
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        "Content-Security-Policy": "base-uri 'self'; frame-ancestors 'none'; object-src 'none'; form-action 'self'",
        ...((process.env.WEB_ORIGIN || settings.WEB_ORIGIN || "").startsWith("https://")
          ? { "Strict-Transport-Security": "max-age=31536000" } : {}),
      },
    },
    "/api/health": { proxy: `${core}/api/health` },
    "/api/v1/addons": { proxy: `${core}/api/v1/addons` },
    "/api/v1/themes": { proxy: `${core}/api/v1/themes` },
    "/share": { proxy: `${core}/share` },
    "/share/api/tracks": { proxy: `${core}/api/tracks` },
    "/share/api/tracks/**": { proxy: `${core}/api/tracks/**` },
    "/share/**": { proxy: `${core}/share/**` },
    "/t/**": { proxy: `${core}/t/**` },
    "/api/tracks": { proxy: `${core}/api/tracks` },
    "/api/tracks/**": { proxy: `${core}/api/tracks/**` },
    "/auth/themes/publish": { proxy: `${core}/auth/themes/publish` },
    "/auth/**": {
      proxy: {
        to: `http://127.0.0.1:${authPort}/auth/**`,
        fetchOptions: { redirect: "manual" },
      },
    },
  },
  devtools: { enabled: false },
  telemetry: false,
  app: { head: { htmlAttrs: { lang: "ru" }, link: [{ rel: "icon", href: "/icon.png" }] } },
  runtimeConfig: {
    apiPort: Number(apiPort), authPort: Number(authPort),
    public: { commit: "", apiBase: process.env.NUXT_PUBLIC_API_BASE || settings.NUXT_PUBLIC_API_BASE || "" },
  },
});
