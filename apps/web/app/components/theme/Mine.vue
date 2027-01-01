<script setup>
const { data: session } = useSession()
const { data: themes, refresh } = useMyThemes()
watch(() => session.value?.user?.id, id => { if (id) refresh() })
</script>

<template>
  <section v-if="session?.user && themes?.length" class="mb-10" aria-labelledby="my-themes">
    <h2 id="my-themes" class="mb-4 text-xl font-bold tracking-tight">Мои темы</h2>
    <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <li v-for="theme in themes" :key="theme.id" class="flex gap-4 rounded-2xl bg-panel p-3">
        <ThemeSwatch :palette="theme.palette" :accent="theme.accent" class="size-14 rounded-xl" />
        <div class="min-w-0 flex-1 self-center">
          <NuxtLink v-if="theme.status === 'approved'" :to="'/theme/' + theme.id" class="block truncate font-semibold hover:text-accent">{{ theme.name }}</NuxtLink>
          <b v-else class="block truncate font-semibold">{{ theme.name }}</b>
          <span class="flex items-center gap-1.5 text-sm" :class="themeStatus[theme.status].color">
            <Icon :name="themeStatus[theme.status].icon" size="16" /> {{ themeStatus[theme.status].title }}
          </span>
          <p v-if="theme.note" class="mt-1 text-sm text-muted wrap-anywhere">{{ theme.note }}</p>
        </div>
      </li>
    </ul>
  </section>
</template>
