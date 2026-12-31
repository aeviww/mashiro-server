<script setup>
const props = defineProps({ palette: Object, accent: Array, initial: Number })
const slides = [
  { title: 'Обложка' },
  { title: 'Моя волна', screen: '06' },
  { title: 'Статистика', screen: '05' },
  { title: 'Текст песни', screen: '01' },
]
const active = ref(props.initial || 0)
function step(by) { active.value = (active.value + by + slides.length) % slides.length }
let start
function swipe(event) {
  const change = event.changedTouches[0].clientX - start
  if (Math.abs(change) > 60) step(change < 0 ? 1 : -1)
}
</script>

<template>
  <section aria-label="Галерея темы" @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)">
    <div class="relative overflow-hidden rounded-2xl bg-panel" @touchstart.passive="start=$event.touches[0].clientX" @touchend.passive="swipe">
      <ThemeCover v-if="!active" :palette="palette"/>
      <ThemeScreen v-else :palette="palette" :accent="accent" :screen="slides[active].screen"/>
      <button v-for="direction in [-1,1]" :key="direction" class="absolute top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white hover:bg-black/80"
        :class="direction < 0 ? 'left-3' : 'right-3'" :aria-label="direction < 0 ? 'Назад' : 'Далее'" @click="step(direction)">
        <Icon :name="direction < 0 ? 'tabler:chevron-left' : 'tabler:chevron-right'" size="21"/>
      </button>
    </div>
    <div class="mx-auto mt-4 grid max-w-lg grid-cols-4 gap-2 sm:gap-4">
      <button v-for="(slide,i) in slides" :key="slide.title" :aria-pressed="active===i" class="text-xs text-muted aria-pressed:text-accent sm:text-sm" @click="active=i">
        <span class="mb-2 block overflow-hidden rounded-lg" :class="{ 'ring-2 ring-accent ring-offset-2 ring-offset-page': active===i }">
          <ThemeScreen v-if="slide.screen" :screen="slide.screen" :palette="palette" :accent="accent"/>
          <ThemeCover v-else :palette="palette"/>
        </span>
        {{ slide.title }}
      </button>
    </div>
  </section>
</template>
