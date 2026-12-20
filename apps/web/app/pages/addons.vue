<script setup>
useHead({ title: 'Каталог аддонов · mashiro' })
const { public: { apiBase } } = useRuntimeConfig()
const { data, error, status, refresh } = await useFetch('/api/v1/addons', { baseURL: apiBase })
const types = { all: 'Все', theme: 'Темы', preset: 'Пресеты' }
const selected = ref('all')
const visible = computed(() => (data.value ?? []).filter(
  item => selected.value === 'all' || item.type === selected.value
))
</script>

<template>
  <main class="container-site py-12 text-muted">
    <h1 class="mb-6 text-4xl font-bold tracking-tight text-white sm:text-5xl">Каталог аддонов</h1>
    <nav class="mb-7 flex gap-2" v-if="data?.length" aria-label="Тип аддона">
      <button class="rounded-full bg-control px-4 py-2 text-sm hover:bg-hover aria-pressed:bg-white aria-pressed:text-page" v-for="(label, key) in types" :key="key"
        :aria-pressed="selected === key" @click="selected = key">{{ label }}</button>
    </nav>
    <p v-if="status === 'pending'" role="status">Загружаем каталог…</p>
    <div v-else-if="error" role="alert">
      <p>Не удалось загрузить каталог.</p>
      <button class="text-accent" @click="refresh()">Повторить</button>
    </div>
    <p v-else-if="!visible.length">Здесь появятся темы и пресеты для mashiro.</p>
    <section v-else class="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      <article class="overflow-hidden rounded-2xl bg-panel pb-5" v-for="item in visible" :key="item.id">
        <div v-if="item.type === 'theme'" class="mb-5 flex h-36 items-center justify-center gap-5" aria-hidden="true"
          :style="{ background: item.values.customBackground, color: item.values.accent }">
          <div class="grid size-20 place-items-center rounded-full bg-[repeating-radial-gradient(transparent_0_3px,#0003_4px_5px)] after:size-7 after:rounded-full after:bg-current" :style="{ backgroundColor: item.values.customSurface }"></div>
          <div class="space-y-3" :style="{ color: item.values.customText }">
            <i class="block h-2 w-25 rounded-full bg-current"></i>
            <i class="block h-2 w-16 rounded-full bg-current" :style="{ color: item.values.accent }"></i>
          </div>
        </div>
        <div v-else class="mb-5 flex h-36 items-center justify-center overflow-hidden bg-[#25232e]" aria-hidden="true"
          :style="{ gap: item.values.cardSize / 15 + 'px' }">
          <i class="aspect-square flex-none bg-linear-to-br from-indigo-300 to-indigo-900 even:from-pink-400 even:to-orange-200 nth-3n:from-teal-200 nth-3n:to-cyan-800" v-for="n in 7" :key="n" :style="{
            width: item.values.cardSize / 2.4 + 'px',
            borderRadius: item.values.radius / 2 + 'px'
          }"></i>
        </div>
        <small class="mx-5 text-accent">{{ item.type === 'theme' ? 'Тема' : 'Пресет' }}</small>
        <h2 class="mx-5 my-1 text-xl font-bold text-white">{{ item.name }}</h2>
        <p class="mx-5 text-sm">{{ item.description }}</p>
      </article>
    </section>
  </main>
</template>
