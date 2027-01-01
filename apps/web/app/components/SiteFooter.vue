<script setup>
import { dotWord } from '~/lib/dots'

const { public: { commit } } = useRuntimeConfig()
const word = useTemplateRef('word')

watch(word, (canvas, _previous, onCleanup) => {
  if (!canvas) return
  const stop = dotWord(canvas)
  if (stop) onCleanup(stop)
}, { flush: 'post' })
</script>

<template>
  <div class="container-site overflow-hidden pt-10 sm:pt-16">
    <canvas ref="word" class="word block w-full" aria-hidden="true" />
  </div>
  <footer class="container-site space-y-5 border-t border-white/15 pt-7 pb-9 text-sm text-subtle [&_a:hover]:text-accent">
    <div class="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
      <NuxtLink class="flex items-center gap-2 text-xl font-bold tracking-tight text-white" to="/">
        <img src="/icon.png" width="30" height="30" alt="">
        mashiro
      </NuxtLink>
      <nav class="leading-7 [&_a]:whitespace-nowrap [&_a]:text-zinc-50" aria-label="Открытый исходный код на GitHub">
        Исходный код:
        <a href="https://github.com/aeviww/yandex-music-client">клиент</a>,
        <a href="https://github.com/aeviww/mashiro-server">сайт и API</a>,
        <a href="https://github.com/aeviww/mashiro-together">релейный сервер</a>
      </nav>
    </div>
    <div class="flex flex-col justify-between gap-4 text-[13px] md:flex-row">
      <p>Автор - <a class="text-zinc-200" href="https://github.com/aeviww">aeviww</a>. Проект не связан с Яндексом.</p>
      <nav class="flex flex-wrap gap-x-5 gap-y-2" aria-label="О проекте">
        <a v-if="commit" :href="'https://github.com/aeviww/mashiro-server/commit/' + commit"
          class="inline-flex items-center gap-1 font-mono" :aria-label="'Коммит сайта ' + commit.slice(0, 7)"
          :title="'Открыть коммит ' + commit + ' на GitHub'">
          <Icon name="tabler:git-commit" size="16" />{{ commit.slice(0, 7) }}
        </a>
        <a href="https://www.gnu.org/licenses/agpl-3.0.html">aGPL-3.0</a>
        <a href="https://github.com/aeviww/yandex-music-client/issues">Сообщить об ошибке</a>
      </nav>
    </div>
  </footer>
</template>

<style scoped>
.word { aspect-ratio: 4.4; touch-action: pan-y; -webkit-tap-highlight-color: transparent; }
</style>
