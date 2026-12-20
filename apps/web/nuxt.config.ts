import tailwindcss from "@tailwindcss/vite";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const envPath = new URL("../../.env", import.meta.url);
const settings = existsSync(envPath) ? parseEnv(readFileSync(envPath, "utf8")) : {};
const authPort = process.env.AUTH_PORT || settings.AUTH_PORT || 3002;
const apiPort = process.env.API_PORT || settings.API_PORT || 3001;

export default defineNuxtConfig({
  devServer: { port: Number(process.env.NUXT_PORT || settings.NUXT_PORT || 3000) },
  compatibilityDate: "2026-01-01",
  modules: ["@nuxt/icon"],
  css: ["@fontsource-variable/manrope", "~/assets/main.css"],
  vite: { plugins: [tailwindcss()] },
  icon: { serverBundle: { collections: ["tabler", "fa6-brands"] } },
  routeRules: {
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
    public: { commit: "", apiBase: process.env.NUXT_PUBLIC_API_BASE || settings.NUXT_PUBLIC_API_BASE || `http://127.0.0.1:${apiPort}` },
  },
});
