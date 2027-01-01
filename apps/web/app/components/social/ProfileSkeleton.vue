<template>
  <div role="status" aria-label="Загружаем профиль" class="pt-6">
    <div class="skeleton h-36 rounded-[clamp(18px,2vw,28px)]! sm:h-52" />
    <div class="flex items-end gap-6 px-1 sm:px-7">
      <div class="-mt-12 shrink-0 rounded-full bg-page p-1.5 sm:-mt-16"><div class="skeleton size-24 rounded-full! sm:size-36" /></div>
      <div class="flex-1 space-y-3 pt-3"><div class="skeleton h-10 w-3/5 max-w-80" /><div class="skeleton h-5 w-2/5 max-w-48" /></div>
    </div>
    <div class="skeleton mt-8 h-32 rounded-3xl! sm:h-44" />
    <div class="mt-12 grid gap-12 md:grid-cols-2 md:gap-16">
      <div class="skeleton h-64" />
      <div class="space-y-4"><div v-for="n in 4" :key="n" class="skeleton h-13" /></div>
    </div>
  </div>
</template>
