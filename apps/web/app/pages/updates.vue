<script setup>
import { releaseNotes } from '~/lib/releaseNotes.mjs'

const route = useRoute()
const { data, error, refresh, status } = await useFetch('/api/releases', { retry: 0 })
const branch = computed(() => route.query.branch === 'v2' ? 'v2' : 'noweb')
const versions = computed(() => data.value?.items?.filter(v => v.branch === branch.value) || [])
const release = computed(() => versions.value.find(v => v.tag === route.query.version) || versions.value[0])
const version = tag => tag.replace(/^(noweb|v2)-v/, '')
const date = iso => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const target = (channel, tag) => ({ path: '/updates', query: { branch: channel, version: tag } })
const notes = computed(() => releaseNotes(release.value?.notes || ''))
const platforms = computed(() => ['Windows', 'macOS', 'Linux', 'Другое'].filter(p => release.value?.files.some(f => f.platform === p)))
const files = ref(false)
const copied = ref(false)
const sharing = ref(false)
watch(release, () => { files.value = copied.value = sharing.value = false })
useHead({ title: () => 'Обновления · ' + (release.value?.tag || branch.value) + ' · mashiro' })
async function share() {
  const link = document.querySelector('#version-link').href
  try {
    await navigator.clipboard.writeText(link)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2500)
  } catch { sharing.value = true }
}
let retry
onMounted(() => {
  if (!data.value?.items?.length && !data.value?.stale) retry = setTimeout(() => refresh(), 7500)
})
onUnmounted(() => clearTimeout(retry))
</script>

<template>
  <main class="container-site py-6 sm:py-12">
    <div class="mb-8 flex flex-wrap items-center justify-between gap-5">
      <h1 class="text-4xl font-extrabold tracking-tight sm:text-5xl">Обновления</h1>
      <nav class="flex rounded-full bg-panel p-1" aria-label="Ветка релизов">
        <NuxtLink v-for="name in ['noweb', 'v2']" :key="name" :to="target(name)"
          :aria-current="branch === name ? 'page' : undefined"
          class="flex items-center gap-2 rounded-full px-5 py-2 text-sm font-bold text-muted hover:text-white aria-[current=page]:bg-control aria-[current=page]:text-accent">
          <Icon name="tabler:git-branch" size="17" />{{ name }}
        </NuxtLink>
      </nav>
    </div>

    <div v-if="error || data?.stale || !release" class="mb-6 flex flex-wrap items-center gap-4 rounded-2xl bg-panel p-5 text-muted" role="status">
      <span v-if="data?.stale && release">GitHub недоступен. Сохранённая копия от {{ date(data.at) }}</span>
      <span v-else-if="error || data?.stale">Не удалось загрузить версии из GitHub.</span>
      <span v-else-if="!data?.items.length">Получаем список релизов…</span>
      <span v-else>В этой ветке пока нет релизов.</span>
      <button class="text-accent" :disabled="status === 'pending'" @click="refresh()">Обновить</button>
      <a class="text-accent" href="https://github.com/aeviww/yandex-music-client/releases">Релизы на GitHub <Icon name="tabler:arrow-up-right"/></a>
    </div>

    <div v-if="release" class="grid min-w-0 items-start gap-5 md:grid-cols-[215px_minmax(0,1fr)] md:gap-10">
      <nav aria-label="Выбрать версию" class="flex min-w-0 gap-2 overflow-x-auto pb-2 md:flex-col">
        <NuxtLink v-for="(v,i) in versions" :key="v.tag" :to="target(branch,v.tag)" :aria-current="v === release ? 'true' : undefined"
          class="shrink-0 rounded-2xl px-4 py-3 hover:bg-panel aria-[current=true]:bg-control">
          <div class="flex items-center gap-2 font-bold">
            <Icon name="tabler:tag" :class="v === release ? 'text-accent' : 'text-muted'" />{{ version(v.tag) }}
            <span v-if="!i" class="text-xs text-accent">Новая</span>
          </div>
          <time class="mt-1 block whitespace-nowrap text-xs text-muted md:pl-6" :datetime="v.date">{{ date(v.date) }}</time>
        </NuxtLink>
      </nav>
      <article class="min-w-0">
        <p v-if="route.query.version && route.query.version !== release.tag" class="mb-4 text-muted">Версия не найдена. Открыт последний выпуск ветки.</p>
        <div class="release-cover relative isolate overflow-hidden rounded-3xl bg-panel p-6 sm:p-9" :class="{ violet: branch === 'v2' }">
          <svg class="absolute inset-y-0 right-0 -z-10 h-full w-[56%] opacity-40 sm:opacity-95" viewBox="0 0 450 250" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
            <g fill="none" stroke="currentColor" stroke-width="1.25">
              <path v-for="i in 46" :key="i" :opacity="0.22 + i/70"
                :d="'M 0 210 C 150 ' + (175-i*5) + ' 180 ' + (390-i*6) + ' 305 ' + (125-i*1.6) + ' S 440 ' + (55+i*5) + ' 520 45'" />
            </g>
          </svg>
          <div class="flex items-center gap-2 text-sm font-semibold text-zinc-200">
            {{ branch }} <span aria-hidden="true">·</span> {{ date(release.date) }}
          </div>
          <div class="my-4 flex flex-wrap items-center gap-3">
            <h2 class="text-4xl font-extrabold tracking-tight sm:text-6xl">{{ version(release.tag) }}</h2>
            <span v-if="release.preview" class="rounded-full bg-black/40 px-3 py-1 text-xs font-semibold text-accent">Предрелиз</span>
          </div>
          <div class="flex items-center gap-2 sm:gap-3">
            <button v-if="release.files.length" class="flex items-center gap-2 rounded-full bg-white px-4 py-3 text-sm font-bold text-page hover:bg-accent" :aria-expanded="files" @click="files = !files">
              <Icon name="tabler:download" size="18" />Скачать<Icon :name="files ? 'tabler:chevron-up' : 'tabler:chevron-down'" />
            </button>
            <a class="tool" :href="release.url" title="Открыть на GitHub" aria-label="Открыть на GitHub"><Icon name="fa6-brands:github" size="19"/></a>
            <button class="tool" title="Копировать ссылку" aria-label="Копировать ссылку" @click="share"><Icon :name="copied ? 'tabler:check' : 'tabler:link'" size="20"/></button>
          </div>
          <NuxtLink id="version-link" :to="target(branch,release.tag)" :class="sharing ? 'mt-3 block text-white underline' : 'hidden'">Ссылка на релиз</NuxtLink>
          <span class="sr-only" aria-live="polite">{{ copied ? 'Ссылка скопирована' : '' }}</span>
        </div>
        <div v-if="files" class="mt-3 grid gap-5 rounded-2xl bg-panel p-5">
          <section v-for="platform in platforms" :key="platform">
            <h3 class="mb-1 font-bold">{{ platform }}</h3>
            <a v-for="file in release.files.filter(f => f.platform === platform)" :key="file.url" :href="file.url"
              class="flex items-center gap-2 py-2 text-sm text-accent hover:underline">
              <Icon name="tabler:download" class="shrink-0"/><span class="break-all">{{ file.name }}</span>
              <span class="ml-auto shrink-0 text-xs text-muted">{{ (file.size / 1048576).toFixed(1) }} МБ</span>
            </a>
          </section>
        </div>
        <div class="mt-8 max-w-[74ch] space-y-7 leading-7 text-zinc-300 [overflow-wrap:anywhere]">
          <section v-for="(group,i) in notes" :key="i" class="space-y-2">
            <h3 v-if="group.title" class="mb-3 text-xl font-bold text-white first-letter:uppercase">{{ group.title }}</h3>
            <p v-for="(line,n) in group.lines" :key="n" :class="{ point: line.bullet }">{{ line.text }}</p>
          </section>
          <a class="inline-flex items-center gap-2 text-accent" :href="release.url">Оригинал на GitHub <Icon name="tabler:arrow-up-right"/></a>
        </div>
      </article>
    </div>
  </main>
</template>

<style scoped>
.release-cover { color: #ff9dcc; background-image: radial-gradient(ellipse at 82% 115%, #b03675, transparent 62%), linear-gradient(110deg,#211c24,#37172c) }
.violet { color: #cdb3ff; background-image: radial-gradient(ellipse at 82% 115%, #6545c0, transparent 62%), linear-gradient(110deg,#201e28,#2a1c40) }
h2 { color: white }
.tool { display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:#100c1677;color:white }
.tool:hover { background:#151318 }
.point { position:relative;padding-left:1.35rem }
.point::before { content:'';position:absolute;left:0;top:.72rem;width:6px;height:6px;border-radius:50%;background:var(--mashiro-accent) }
</style>
