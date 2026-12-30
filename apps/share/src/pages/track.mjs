import { sourceLink } from "../media.mjs";
import { socialTags } from "./social.mjs";
import { readFileSync } from "node:fs";
import {
  audioInfo,
  formatBytes,
  formatDuration,
} from "../media.mjs";
import { escapeHtml, pageShell } from "./layout.mjs";

const visualizer = readFileSync(new URL("../player/visualizer.js", import.meta.url), "utf8");
const playback = readFileSync(new URL("../player/playback.js", import.meta.url), "utf8");
const styles = readFileSync(new URL("../styles/player.css", import.meta.url), "utf8");

function skipButton(seconds) {
  const label = seconds < 0 ? "Назад на 10 секунд" : "Вперёд на 10 секунд";
  return `<button data-skip="${seconds}" aria-label="${label}" title="${label}">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path transform="${seconds < 0 ? "translate(24 0) scale(-1 1)" : ""}" d="M15 2l3 3-3 3M18 5h-6a8.5 8.5 0 1 0 8.3 6.5"/>
      <text x="12" y="16.5" text-anchor="middle" stroke="none" fill="currentColor" font-size="9" font-weight="750">10</text>
    </svg>
  </button>`;
}

export function renderTrackPage(meta, base, nonce) {
  const path = meta.id ? `/share/t/${meta.id}` : "/share";
  const shareUrl = `${base}${path}`;
  const audio = audioInfo(meta.codec);
  const artist = meta.artist || "Неизвестный исполнитель";
  const title = meta.title || "Трек";

  const metaParts = [audio.ext.toUpperCase()];
  if (meta.duration) metaParts.push(formatDuration(meta.duration));
  if (meta.bytes) metaParts.push(formatBytes(meta.bytes));
  if (meta.createdAt) metaParts.push(new Date(meta.createdAt).toLocaleDateString("ru-RU"));

  const head = socialTags(shareUrl, title, artist, meta.album);
  const art = meta.cover
    ? `<img class="cover" src="${path}/cover" alt="Обложка трека">`
    : `<div class="cover fallback">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Нет обложки">
          <path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="3"/><ellipse cx="18" cy="16" rx="3" ry="3"/>
        </svg>
      </div>`;

  const source = sourceLink(meta.sourceUrl)
    ? `<a href="${escapeHtml(meta.sourceUrl)}" target="_blank" rel="noreferrer noopener">Яндекс Музыка ↗</a>`
    : "";

  const metaLine = [escapeHtml(metaParts.join(" · ")), source]
    .filter(Boolean)
    .join(" · ");

  const body = `
<main class="track">
  <div class="glow" aria-hidden="true"><div></div><div></div><div></div></div>
  <div class="stage">
    ${art}
  </div>
  <h1>${escapeHtml(title)}</h1>
  <p class="artist">${escapeHtml(artist)}${meta.album ? ` · ${escapeHtml(meta.album)}` : ""}</p>
  <div class="player">
    <div class="timeline">
      <span id="current-time">0:00</span>
      <div class="seek" id="seek" role="slider" tabindex="0" aria-label="Позиция воспроизведения" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-duration="${Math.round(Number(meta.duration) || 0)}">
        <div class="seek-track"><div class="seek-fill" id="fill"></div></div>
      </div>
      <span id="total-time">${formatDuration(meta.duration)}</span>
    </div>
    <div class="controls">
      <button id="copy" aria-label="Скопировать ссылку" title="Скопировать ссылку">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14l4-4m-5 0 4-4a4.25 4.25 0 0 1 6 6l-3 3m-1-1-4 4a4.25 4.25 0 0 1-6-6l3-3"/></svg>
      </button>
      ${skipButton(-10)}
      <button class="play" id="play" type="button" aria-label="Слушать">
        <svg class="play-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
        <svg class="pause-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>
      </button>
      ${skipButton(10)}
      <a class="download" href="${path}/download" aria-label="Скачать ${audio.ext.toUpperCase()}" title="Скачать ${audio.ext.toUpperCase()}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>
      </a>
    </div>
    <p class="meta">${metaLine}</p>
    <p id="copy-label" role="status"></p>
    <p class="player-status" id="player-status" role="status"></p>
  </div>
</main>
<audio class="audio" id="audio" preload="metadata" src="${path}/audio"></audio>
<script nonce="${nonce}">
${visualizer}
${playback}
</script>`;

  return pageShell({
    title: `${title} — ${artist}`,
    body,
    head,
    styles,
  });
}
