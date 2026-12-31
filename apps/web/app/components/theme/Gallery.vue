<script setup>
import { builtinWallpaper } from '~/lib/theme/file'

const props = defineProps({ palette: Object, accent: Array, themeId: String, playerHeight: Number })
const wallpaper = computed(() => builtinWallpaper(props.themeId))
const slides = computed(() => [
  { title: 'Моя волна', screen: 'wave' },
  { title: 'Плейлист', screen: 'playlist' },
  { title: 'Очередь', screen: 'queue' },
  ...(wallpaper.value ? [{ title: 'Обои', screen: 'wallpaper' }] : []),
])
const active = ref(0)
const playing = ref(false)
const animated = computed(() => active.value === 0 && Boolean(wallpaper.value))
watch(() => props.themeId, () => { active.value = 0 })
onMounted(() => { playing.value = !window.matchMedia('(prefers-reduced-motion: reduce)').matches })
function step(by) { active.value = (active.value + by + slides.value.length) % slides.value.length }
let start
function swipe(event) {
  const change = event.changedTouches[0].clientX - start
  if (Math.abs(change) > 60) step(change < 0 ? 1 : -1)
}
</script>

<template>
  <section aria-label="Галерея темы" @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)">
    <div class="frame"><div class="relative overflow-hidden bg-panel" @touchstart.passive="start=$event.touches[0].clientX" @touchend.passive="swipe">
      <div class="grid *:col-start-1 *:row-start-1">
        <Transition name="fade"><div :key="active">
          <img v-if="slides[active].screen === 'wallpaper'" :src="wallpaper" alt="Обои темы" class="block aspect-[3/2] w-full object-contain">
          <ThemeScreen v-else :theme-id="themeId" :player-height="playerHeight" :palette="palette" :accent="accent" :screen="slides[active].screen" large/>
        </div></Transition>
      </div>
      <video v-if="animated && playing" class="pointer-events-none absolute inset-0 h-full w-full" :src="'/themes/'+themeId+'.mp4'" autoplay muted loop playsinline aria-hidden="true" @error="playing=false"/>
      <button v-if="animated" class="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-black/50 text-white hover:bg-black/80"
        :aria-label="playing ? 'Остановить анимацию' : 'Включить анимацию'" @click="playing=!playing">
        <Icon :name="playing ? 'tabler:player-pause' : 'tabler:player-play'" size="18"/>
      </button>
      <button v-for="direction in [-1,1]" :key="direction" class="absolute top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white hover:bg-black/80"
        :class="direction < 0 ? 'left-3' : 'right-3'" :aria-label="direction < 0 ? 'Назад' : 'Далее'" @click="step(direction)">
        <Icon :name="direction < 0 ? 'tabler:chevron-left' : 'tabler:chevron-right'" size="21"/>
      </button>
    </div></div>
    <div class="mt-5 grid max-w-lg gap-2 sm:gap-4" :class="wallpaper ? 'grid-cols-4' : 'grid-cols-3'">
      <button v-for="(slide,i) in slides" :key="slide.title" :aria-label="slide.title" :aria-pressed="active===i" class="text-xs text-muted aria-pressed:text-accent sm:text-sm" @click="active=i">
        <span class="mb-2 block overflow-hidden rounded-lg" :class="{ 'ring-2 ring-accent ring-offset-2 ring-offset-page': active===i }">
          <img v-if="slide.screen === 'wallpaper'" :src="wallpaper" alt="" class="block aspect-[3/2] w-full object-cover" loading="lazy">
          <ThemeScreen v-else :theme-id="themeId" :player-height="playerHeight" :screen="slide.screen" :palette="palette" :accent="accent"/>
        </span>
        {{ slide.title }}
      </button>
    </div>
  </section>
</template>
