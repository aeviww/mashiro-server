import { readFileSync } from "node:fs";

import { footerContent, REPO } from "./footer.mjs";

const layoutStyles = readFileSync(new URL("../styles/layout.css", import.meta.url), "utf8");
const footerStyles = readFileSync(new URL("../../public/footer.css", import.meta.url), "utf8");
const palette = readFileSync(new URL("../../public/palette.css", import.meta.url), "utf8");

const RELEASES = `${REPO}/releases`;

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

const shareHelp = `<details>
      <summary>Как поделиться?</summary>
      <p>В меню трека в mashiro выберите «Поделиться MP3». Вставьте ссылку в сообщение и отправьте друзьям.
        <a href="${RELEASES}/latest">Скачать mashiro</a>
      </p>
    </details>`;

export function pageShell({ title, body, head = "", styles = "", header = shareHelp }) {
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="icon" type="image/png" href="/icon.png">
<link rel="apple-touch-icon" href="/icon.png">
${head}
<meta name="theme-color" content="#0c0b0e">
<style>
${palette}
${layoutStyles}
${footerStyles}
${styles}
</style>
</head>
<body>
  <header>
    <a class="brand" href="/" aria-label="mashiro — на главную"><img src="/icon.png" alt="">mashiro</a>
    ${header}
  </header>
  ${body}
  <footer class="site-footer">${footerContent(process.env.NUXT_PUBLIC_COMMIT)}</footer>
</body>
</html>`;
}
