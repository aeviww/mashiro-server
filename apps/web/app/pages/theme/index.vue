<script setup>
useHead({ title: 'Каталог тем · mashiro' })
const { data, error, refresh } = await useThemeCatalog()
const query = ref('')
const themes = computed(() => (data.value || []).filter(t =>
  [t.name, t.author || 'aevi', t.description].join(' ').toLowerCase().includes(query.value.toLowerCase().trim())
))
onMounted(() => {
  const id = location.hash.slice(1)
  if (data.value?.some(t => t.id === id)) navigateTo('/theme/' + id, { replace: true })
})
</script>

<template>
  <main class="pb-24">
    <div class="container-site">
    <PageHero title="Темы для mashiro" lead="Выберите тему с удобным меню, расположением плеера и цветами.">
      <NuxtLink to="/theme/create" class="pill-white"><Icon name="tabler:upload" size="20"/> Загрузить JSON</NuxtLink>
      <NuxtLink to="/theme/docs" class="pill-quiet"><Icon name="tabler:book" size="18"/> Документация</NuxtLink>
    </PageHero>
    <ThemeMine />
    <div class="mb-6 flex">
      <label class="flex w-full items-center gap-2 rounded-full border border-white/10 bg-(--mashiro-tabs) px-4 py-3 text-muted focus-within:border-accent sm:w-auto">
        <Icon name="tabler:search"/><input v-model="query" type="search" placeholder="Поиск по теме или автору" aria-label="Поиск по теме или автору" class="w-full bg-transparent text-sm text-white outline-none sm:w-54">
      </label>
    </div>
    <button v-if="error" @click="refresh()">Не удалось загрузить темы. Повторить</button>
    <p v-else-if="!themes.length" class="text-muted">Темы не найдены</p>
    <TransitionGroup tag="section" name="list" class="relative grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      <ThemeCard v-for="theme in themes" :key="theme.id" :theme="theme"/>
    </TransitionGroup>
    </div>
  </main>
</template>
