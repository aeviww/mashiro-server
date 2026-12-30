export const REPO = "https://github.com/aeviww/yandex-music-client";
const SERVER = "https://github.com/aeviww/mashiro-server";
const CONTACT_EMAIL = "hey@aevi.lol";

// Shared by Nuxt and the standalone Fastify pages. Only interpolate Git hashes.
export function footerContent(commit = "") {
  const revision = /^[0-9a-f]{7,64}$/i.test(commit) ? `
    <a class="site-revision" href="${SERVER}/commit/${commit}"
       aria-label="Коммит сайта ${commit.slice(0, 7)}" title="Открыть коммит ${commit} на GitHub">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <circle cx="12" cy="12" r="4"/><path d="M3 12h5m8 0h5"/>
      </svg>${commit.slice(0, 7)}
    </a>` : "";

  return `
    <div class="site-sources">
      <a class="site-logo" href="/"><img src="/icon.png" width="30" height="30" alt="">mashiro</a>
      <nav aria-label="Открытый исходный код на GitHub">
        Исходный код:
        <a href="${REPO}">клиент</a>,
        <a href="${SERVER}">сайт и API</a>,
        <a href="https://github.com/aeviww/mashiro-together">релейный сервер</a>
      </nav>
    </div>
    <div class="site-info">
      <div>
        <p>Автор - <a href="https://github.com/aeviww">aeviww</a>. Проект не связан с Яндексом.</p>
        <p>DMCA · <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>
      </div>
      <nav aria-label="О проекте">
        <a href="/theme">Темы</a>
        <a href="/updates">Обновления</a>
        <a href="/status">Статус сервисов</a>
        <a href="/privacy">Политика конфиденциальности</a>
        <a href="/terms">Пользовательское соглашение</a>
        ${revision}
        <a href="https://www.gnu.org/licenses/agpl-3.0.html">aGPL-3.0</a>
        <a href="${REPO}/issues">Сообщить об ошибке</a>
      </nav>
    </div>`;
}
