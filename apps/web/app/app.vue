<script setup>
const pageTransition = {
  mode: 'out-in',
  enterActiveClass: 'motion-safe:transition motion-safe:duration-200 motion-safe:ease-out',
  enterFromClass: 'motion-safe:opacity-0 motion-safe:translate-y-2',
  leaveActiveClass: 'motion-safe:transition-opacity motion-safe:duration-100 motion-safe:ease-in',
  leaveToClass: 'motion-safe:opacity-0',
}
</script>

<template>
  <p class="flex items-center justify-center gap-2 bg-accent/10 px-4 py-2 text-center text-sm text-accent">
    <Icon name="tabler:tools" size="16" aria-hidden="true" />
    Сайт в разработке
  </p>
  <header class="container-site flex items-center justify-between py-5">
    <NuxtLink class="flex items-center gap-1 text-xl font-bold tracking-tight sm:gap-2 sm:text-2xl" to="/">
      <img src="/icon.png" class="size-7 sm:size-9" alt="">
      mashiro
    </NuxtLink>
    <nav class="flex items-center gap-3 text-sm text-zinc-300 sm:gap-8 sm:text-base">
      <NuxtLink to="/addons" class="hover:text-accent" active-class="text-accent">Аддоны</NuxtLink>
      <AccountMenu />
    </nav>
  </header>
  <NuxtPage :transition="pageTransition" />
  <SiteFooter />
</template>
