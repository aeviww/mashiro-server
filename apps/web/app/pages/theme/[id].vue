<script setup>
import { volumeModes, labels, hex, downloadTheme } from '~/lib/theme/file'
definePageMeta({ key: route => route.path })
const route = useRoute()
const { data, error } = await useThemeCatalog()
if (error.value) throw createError({ statusCode: 503, statusMessage: 'Catalog unavailable' })
const theme = data.value.find(t => t.id === route.params.id)
if (!theme) throw createError({ statusCode: 404, statusMessage: 'Theme not found' })
const author = theme.author || 'mashiro'
const others = data.value.filter(t => t.authorKey === theme.authorKey && t.id !== theme.id)
useHead({ title: theme.name + ' · Темы mashiro' })
const copied = ref(false)
async function share() {
  try {
    await navigator.clipboard.writeText(location.href)
    copied.value = true
  } catch { window.prompt('Ссылка на тему', location.href) }
}
</script>

<template>
  <main class="theme-page-wide container-site py-8">
    <NuxtLink class="mb-6 inline-flex items-center gap-1 text-muted hover:text-accent" to="/theme"><Icon name="tabler:arrow-left"/> Все темы</NuxtLink>
    <h1 class="mb-6 text-4xl font-bold tracking-tight wrap-anywhere sm:text-5xl">{{ theme.name }}</h1>
    <ThemeGallery :palette="theme.palette" :accent="theme.accent" class="mx-auto max-w-[1280px]"/>
    <div class="mt-8 grid items-start gap-8 border-t border-white/10 pt-8 md:grid-cols-2 md:gap-16">
      <section class="min-w-0 wrap-anywhere">
        <h2 class="text-xl font-bold">О теме</h2>
        <p class="mt-3 text-muted">{{ theme.description }}</p>
        <div class="my-6 flex flex-wrap items-center gap-3">
          <ThemeInstall :id="theme.id" class="!bg-accent !px-6 !py-3 !text-base !text-page hover:!bg-white"/>
          <button class="flex items-center gap-1 rounded-full bg-control px-4 py-3 text-sm hover:bg-hover" @click="share">
            <Icon name="tabler:link"/>{{ copied ? 'Скопировано' : 'Поделиться' }}
          </button>
        </div>
        <section class="border-t border-white/10 pt-5">
          <div class="flex items-center gap-3">
            <span v-if="theme.author" class="grid size-12 place-items-center rounded-full bg-control text-xl">{{ author[0].toUpperCase() }}</span>
            <img v-else src="/icon.png" alt="" class="size-12">
            <div><h2 class="text-lg font-bold">{{ author }}</h2>
              <p class="text-sm text-muted">{{ theme.author ? 'Автор сообщества' : 'Команда mashiro' }} · Тем в каталоге — {{ others.length+1 }}</p>
            </div>
          </div>
          <p v-if="theme.bio" class="mt-3 text-sm text-muted">{{ theme.bio }}</p>
          <a v-if="!theme.author" class="mt-3 inline-block text-sm text-accent" href="https://github.com/aeviww/yandex-music-client">Проект на GitHub ↗</a>
        </section>
      </section>
      <section>
        <h2 class="mb-3 text-xl font-bold">Палитра</h2>
        <div v-for="(label,key) in labels" :key="key" class="flex items-center gap-3 py-1 text-sm">
          <span class="size-6 rounded-full border border-white/15" :style="{ background: hex(theme.palette[key]) }"/>
          {{ label }}<code class="ml-auto text-muted">{{ hex(theme.palette[key]) }}</code>
        </div>
        <div v-if="theme.accent" class="flex items-center gap-3 py-1 text-sm">
          <span class="size-6 rounded-full border border-white/15" :style="{ background: hex(theme.accent) }"/>
          Акцент<code class="ml-auto text-muted">{{ hex(theme.accent) }}</code>
        </div>
        <p v-if="theme.volumeDisplay" class="mt-4">Громкость: {{ volumeModes[theme.volumeDisplay].toLowerCase() }}</p>
        <button class="mt-5 inline-flex items-center gap-2 text-sm text-accent" @click="downloadTheme(theme)"><Icon name="tabler:download"/> Скачать тему в JSON</button>
      </section>
    </div>
    <section v-if="others.length" class="my-12">
      <h2 class="mb-5 text-2xl font-bold">Другие темы автора</h2>
      <div class="grid gap-5 md:grid-cols-2">
        <ThemeCard v-for="item in others" :key="item.id" :theme="item"/>
      </div>
    </section>
  </main>
</template>
