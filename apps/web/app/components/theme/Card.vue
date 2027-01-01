<script setup>
defineProps({ theme: Object })
</script>

<template>
  <article class="relative rounded-3xl bg-white/10 p-1.5 hover:bg-white/15 motion-safe:transition-colors motion-safe:duration-300" :data-id="theme.id">
    <NuxtLink class="group block focus-visible:outline-offset-[-3px]" :to="'/theme/'+theme.id">
      <div class="flex aspect-[3/2] items-center overflow-hidden rounded-t-[18px]"><ThemeScreen :theme-id="theme.id" :player-height="theme.playerHeight" :accent="theme.accent" :palette="theme.palette"/></div>
      <div class="rounded-b-[18px] bg-panel py-4 pr-34 pl-5">
        <h2 class="truncate text-xl font-bold tracking-tight group-hover:text-accent">{{ theme.name }}</h2>
        <p class="truncate text-sm text-muted">{{ theme.author || 'aevi' }}</p>
      </div>
    </NuxtLink>
    <ThemeInstall :id="theme.id" class="absolute right-4 bottom-5"/>
  </article>
</template>
