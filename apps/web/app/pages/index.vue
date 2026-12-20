<script setup>
useHead({
  title: 'mashiro - кастомный клиент Яндекс Музыки',
  meta: [{
    name: 'description',
    content: 'Неофициальный клиент Яндекс Музыки с темами, текстами песен и статистикой прослушиваний.',
  }],
})

const screens = [
  { title: 'Моя волна', image: '/screenshot_06.png', alt: 'Настройки волны и очередь треков' },
  { title: 'Тексты песен', image: '/screenshot_01.png', alt: 'Текст песни с подсветкой текущей строки' },
  { title: 'Статистика', image: '/screenshot_05.png', alt: 'График прослушиваний за неделю' },
]
const current = ref(screens[0])
</script>

<template>
  <main class="isolate overflow-hidden text-center">
    <section class="px-[5%] pt-[clamp(38px,6vh,85px)]">
      <h1 class="text-[clamp(28px,8.6vw,80px)] leading-[1.08] font-[750] tracking-[-.04em]">Кастомный клиент<br>Яндекс Музыки</h1>
      <p class="mx-auto my-6 max-w-[590px] text-[clamp(16px,1.6vw,19px)] text-balance text-muted">В mashiro можно настроить плеер под себя, читать тексты песен и смотреть статистику прослушиваний.</p>
      <a class="group inline-flex items-center gap-3 rounded-full bg-white px-7 py-3.5 font-semibold text-page hover:bg-accent" href="https://github.com/aeviww/yandex-music-client/releases/latest">
        <Icon name="tabler:download" size="21" class="motion-safe:transition-transform motion-safe:group-hover:translate-y-0.5" /> Скачать mashiro
      </a>
    </section>

    <section class="relative mx-auto mt-[clamp(44px,7vh,82px)] mb-[8vw] w-9/10 max-w-270" aria-label="Интерфейс mashiro">
      <div aria-hidden="true" class="absolute -top-1/4 -left-[30%] -z-10 h-[115%] w-[160%] -rotate-9 bg-[radial-gradient(ellipse,#b83b73,#82304588_39%,transparent_70%)]"></div>
      <div aria-hidden="true" class="absolute -top-[14%] -left-[30%] -z-10 h-[115%] w-[160%] -rotate-9 bg-[repeating-radial-gradient(ellipse_at_50%_100%,transparent_0_12px,#ffa1c94d_13px,transparent_14px)] mask-radial-to-70% motion-safe:animate-wave"></div>
      <div class="mb-5 inline-flex w-full rounded-full border border-white/10 bg-[#211e24] p-1 sm:w-auto">
        <button v-for="screen in screens" :key="screen.image"
          class="flex-auto rounded-full px-1 py-2 text-xs text-zinc-300 hover:text-white aria-pressed:bg-[#423c44] aria-pressed:text-white sm:px-5 sm:text-sm"
          :aria-pressed="current.image === screen.image" @click="current = screen">
          {{ screen.title }}
        </button>
      </div>
      <figure class="grid rounded-[2vw] bg-white/10 p-[clamp(4px,.7vw,10px)] shadow-[0_32px_80px_#0008]">
        <img v-for="screen in screens" :key="screen.image"
          :src="screen.image" :alt="screen.alt" :aria-hidden="current.image !== screen.image"
          class="col-start-1 row-start-1 w-full rounded-[1.4vw] aria-hidden:opacity-0 motion-safe:transition-opacity motion-safe:duration-300">
      </figure>
    </section>

  </main>
</template>
