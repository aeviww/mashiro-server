<script setup>
useHead({
  title: 'mashiro - кастомный клиент Яндекс Музыки',
  meta: [{
    name: 'description',
    content: 'Неофициальный клиент Яндекс Музыки с темами, текстами песен и статистикой прослушиваний.',
  }],
})

const screens = [
  { title: 'Моя волна', image: 'wave-60', alt: 'Моя волна и компактный плеер' },
  { title: 'Плейлист', image: 'playlist-68', alt: 'Плейлист в клиенте mashiro' },
  { title: 'Очередь', image: 'queue-78', alt: 'Очередь воспроизведения' },
]
const current = ref(screens[0])
// The hidden screenshots wait until the page itself is ready.
const ready = ref(false)
onMounted(() => { ready.value = true })

const downloadButton = ref(null)
const offset = ref({ x: 0, y: 0 })
const target = { x: 0, y: 0 }
let frame = 0
let lastTime = 0

function resetPull() {
  target.x = 0
  target.y = 0
  schedule()
}

function schedule() {
  if (frame) return
  lastTime = performance.now()
  frame = requestAnimationFrame(tick)
}

function tick(time) {
  const dt = Math.min(time - lastTime, 32) / 1000
  lastTime = time
  const ease = 1 - Math.exp(-dt * 12)
  const x = offset.value.x + (target.x - offset.value.x) * ease
  const y = offset.value.y + (target.y - offset.value.y) * ease

  if (Math.abs(target.x - x) < 0.05 && Math.abs(target.y - y) < 0.05) {
    offset.value = { x: target.x, y: target.y }
    frame = 0
    return
  }

  offset.value = { x, y }
  frame = requestAnimationFrame(tick)
}

function onPointerMove(event) {
  if (event.pointerType !== 'mouse' || !downloadButton.value) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const rect = downloadButton.value.getBoundingClientRect()
  const centerX = rect.left - offset.value.x + rect.width / 2
  const centerY = rect.top - offset.value.y + rect.height / 2
  const dx = event.clientX - centerX
  const dy = event.clientY - centerY
  const edgeDistance = Math.hypot(
    Math.max(Math.abs(dx) - rect.width / 2, 0),
    Math.max(Math.abs(dy) - rect.height / 2, 0),
  )
  const radius = 140

  if (edgeDistance > radius) {
    resetPull()
    return
  }

  const strength = 0.14 * (1 - edgeDistance / radius)
  target.x = Math.max(-8, Math.min(8, dx * strength))
  target.y = Math.max(-5, Math.min(5, dy * strength))
  schedule()
}

onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame)
})
</script>

<template>
  <main class="isolate overflow-hidden text-center">
    <section class="px-[5%] pt-[clamp(38px,6vh,85px)]" @pointermove="onPointerMove" @pointerleave="resetPull">
      <h1 class="text-[clamp(28px,8.6vw,80px)] leading-[1.08] font-[750] tracking-[-.04em]">Кастомный клиент<br>Яндекс Музыки</h1>
      <p class="mx-auto my-6 max-w-[590px] text-[clamp(16px,1.6vw,19px)] text-balance text-muted">В mashiro можно настроить плеер под себя, читать тексты песен и смотреть статистику прослушиваний.</p>
      <a ref="downloadButton" class="group inline-flex items-center gap-3 rounded-full bg-white px-7 py-3.5 font-semibold text-page will-change-transform hover:bg-accent" :style="{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }" href="https://github.com/aeviww/yandex-music-client/releases/latest">
        <Icon name="tabler:download" size="21" class="motion-safe:transition-transform motion-safe:group-hover:translate-y-0.5" /> Скачать mashiro
      </a>
    </section>

    <section class="relative mx-auto mt-[clamp(44px,7vh,82px)] mb-[8vw] w-9/10 max-w-270" aria-label="Интерфейс mashiro">
      <div aria-hidden="true" class="absolute -top-1/4 -left-[30%] -z-10 h-[115%] w-[160%] -rotate-9 [background:var(--mashiro-glow)]"></div>
      <div class="mb-5 inline-flex w-full rounded-full border border-white/10 bg-(--mashiro-tabs) p-1 sm:w-auto">
        <button v-for="screen in screens" :key="screen.image"
          class="flex-auto rounded-full px-1 py-2 text-xs text-zinc-300 hover:text-white aria-pressed:bg-(--mashiro-active) aria-pressed:text-white sm:px-5 sm:text-sm"
          :aria-pressed="current.image === screen.image" @click="current = screen">
          {{ screen.title }}
        </button>
      </div>
      <figure class="grid rounded-[2vw] bg-white/10 p-[clamp(4px,.7vw,10px)] shadow-[0_32px_80px_#0008]">
        <img v-for="(screen, i) in ready ? screens : screens.slice(0, 1)" :key="screen.image"
          :src="`/themes/${screen.image}.webp?v=2`" :srcset="`/themes/small/${screen.image}.webp?v=2 900w, /themes/${screen.image}.webp?v=2 1800w`" sizes="(min-width: 1200px) 1080px, 90vw"
          width="1800" height="1200" :fetchpriority="i ? 'low' : 'high'" :alt="screen.alt" :aria-hidden="current.image !== screen.image"
          class="col-start-1 row-start-1 h-auto w-full rounded-[1.4vw] aria-hidden:opacity-0 motion-safe:transition-opacity motion-safe:duration-300">
      </figure>
    </section>

  </main>
</template>
