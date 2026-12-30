<script setup>
defineProps({ theme: Object })
</script>

<template>
  <article class="relative overflow-hidden rounded-2xl bg-panel" :data-id="theme.id">
    <NuxtLink class="group block focus-visible:outline-offset-[-3px]" :to="'/theme/'+theme.id">
      <div class="flex aspect-[2/1] items-center overflow-hidden"><ThemeCover :palette="theme.palette" class="shrink-0 motion-safe:transition-transform group-hover:scale-105"/></div>
      <div class="py-4 pr-34 pl-5">
        <h2 class="truncate text-xl font-bold tracking-tight group-hover:text-accent">{{ theme.name }}</h2>
        <p class="truncate text-sm text-muted">{{ theme.author || 'mashiro' }}</p>
      </div>
    </NuxtLink>
    <ThemeInstall :id="theme.id" class="absolute right-4 bottom-5"/>
  </article>
</template>
