<script setup>
useHead({ title: 'Каталог тем · mashiro' })
const { data, error, refresh } = await useThemeCatalog()
const source = ref('all')
const query = ref('')
const filters = { all: 'Все', official: 'От mashiro', community: 'Сообщество' }
const themes = computed(() => (data.value || []).filter(t => {
  const type = t.author ? 'community' : 'official'
  return (source.value === 'all' || source.value === type)
    && [t.name, t.author || 'mashiro'].join(' ').toLowerCase().includes(query.value.toLowerCase().trim())
}))
onMounted(() => {
  const id = location.hash.slice(1)
  if (data.value?.some(t => t.id === id)) navigateTo('/theme/' + id, { replace: true })
})
</script>

<template>
  <main class="theme-catalog container-site py-8 sm:py-12">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-bold tracking-tight sm:text-5xl">Каталог тем</h1>
      <div class="flex items-center gap-4 sm:gap-6">
        <NuxtLink to="/theme/docs" class="inline-flex items-center gap-2 text-sm text-muted hover:text-accent">
          <Icon name="tabler:book" size="18"/> Документация
        </NuxtLink>
        <NuxtLink to="/theme/create" class="flex items-center gap-1 rounded-full bg-white px-3 py-3 text-xs font-bold text-page hover:bg-accent sm:px-5 sm:text-base">
          <Icon name="tabler:plus"/> Создать тему
        </NuxtLink>
      </div>
    </div>
    <div class="my-6 flex flex-col-reverse justify-between gap-4 sm:flex-row">
      <nav class="flex flex-wrap gap-2" aria-label="Источник тем">
        <button v-for="(label,key) in filters" :key="key" class="rounded-full bg-control px-3 py-2 text-sm hover:bg-hover aria-pressed:bg-white aria-pressed:text-page sm:px-4"
          :aria-pressed="source===key" @click="source=key">{{ label }}</button>
      </nav>
      <label class="flex items-center gap-2 rounded-full bg-panel px-4 py-3 text-muted focus-within:ring-2 focus-within:ring-accent">
        <Icon name="tabler:search"/><input v-model="query" type="search" placeholder="Поиск по теме или автору" aria-label="Поиск по теме или автору" class="w-full text-sm text-white outline-none sm:w-54">
      </label>
    </div>
    <button v-if="error" @click="refresh()">Не удалось загрузить темы. Повторить</button>
    <p v-else-if="!themes.length" class="text-muted">Темы не найдены</p>
    <section class="grid gap-5 md:grid-cols-2 min-[72rem]:grid-cols-3">
      <ThemeCard v-for="theme in themes" :key="theme.id" :theme="theme"/>
    </section>
  </main>
</template>

<style>
#__nuxt:has(> .theme-catalog) > .container-site {
  max-width: 1690px;
}
</style>
