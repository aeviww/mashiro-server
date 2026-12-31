<script setup>
const pageTransition = {
  mode: 'out-in',
  enterActiveClass: 'motion-safe:transition motion-safe:duration-300 motion-safe:ease-[cubic-bezier(.16,1,.3,1)]',
  enterFromClass: 'motion-safe:opacity-0 motion-safe:translate-y-2',
  leaveActiveClass: 'motion-safe:transition-opacity motion-safe:duration-75',
  leaveToClass: 'motion-safe:opacity-0',
}
</script>

<template>
  <p class="flex items-center justify-center gap-2 bg-accent/10 px-4 py-2 text-center text-sm text-accent">
    <Icon name="tabler:tools" size="16" aria-hidden="true" />
    Сайт в разработке
  </p>
  <header class="container-site flex flex-wrap items-center justify-between gap-y-4 py-5">
    <NuxtLink class="flex items-center gap-1 text-xl font-bold tracking-tight sm:gap-2 sm:text-2xl" to="/">
      <img src="/icon-128.png" class="size-7 sm:size-9" alt="">
      mashiro
    </NuxtLink>
    <nav class="order-last flex w-full items-center gap-6 text-sm text-zinc-300 sm:order-none sm:ml-auto sm:mr-8 sm:w-auto sm:gap-8 sm:text-base">
      <NuxtLink to="/updates" class="nav-link hover:text-accent" active-class="text-accent">Обновления</NuxtLink>
      <NuxtLink to="/status" class="nav-link hover:text-accent" active-class="text-accent">Статус</NuxtLink>
      <NuxtLink to="/theme" class="nav-link hover:text-accent" :class="{ 'text-accent': $route.path.startsWith('/theme') }">Темы</NuxtLink>
    </nav>
    <AccountMenu />
  </header>
  <NuxtPage :transition="pageTransition" />
  <SiteFooter />
</template>
