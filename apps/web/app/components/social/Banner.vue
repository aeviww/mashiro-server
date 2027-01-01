<script setup>
// Everybody gets their own pattern: it grows from the handle and moves when music plays.
const props = defineProps({ user: { type: Object, required: true } })
const seed = computed(() => {
  let value = 2166136261
  for (const letter of props.user.handle) value = Math.imul(value ^ letter.charCodeAt(0), 16777619) >>> 0
  return value
})
const pick = shift => ((seed.value >>> shift) & 255) / 255
const hue = computed(() => Math.round(pick(0) * 360))
const { cover, onCoverError } = useTrackCover(() => props.user.track ?? props.user.history?.[0]?.track)
const columns = 72, rows = 13
const dots = computed(() => {
  const [a, b, c, d] = [0, 8, 16, 24].map(pick)
  const list = []
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    const wave = Math.sin(x * (.10 + a * .16) + y * (.12 + b * .5) + c * 6)
      + Math.sin(x * (.05 + d * .09) - y * (.16 + a * .34) + b * 6)
    const r = Math.max(0, (wave + 1.1) / 3.1) * .46
    if (r > .05) list.push(`M${(x + .5 - r).toFixed(2)} ${y + .5}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(r * 2).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-r * 2).toFixed(2)} 0`)
  }
  return list.join('')
})
</script>

<template>
  <div class="banner relative isolate h-36 overflow-hidden rounded-[clamp(18px,2vw,28px)] sm:h-52" :style="{ '--hue': hue }" aria-hidden="true">
    <Transition name="fade">
      <img v-if="cover" :key="cover" :src="cover" alt="" referrerpolicy="no-referrer" class="absolute inset-0 -z-10 size-full scale-125 object-cover opacity-60 blur-3xl saturate-150" @error="onCoverError">
    </Transition>
    <svg :viewBox="`0 0 ${columns} ${rows}`" preserveAspectRatio="xMidYMid slice" class="size-full" :class="{ live: user.track }"><path :d="dots" /></svg>
  </div>
</template>

<style scoped>
.banner { background: linear-gradient(105deg, hsl(var(--hue) 42% 20%), hsl(calc(var(--hue) + 48) 46% 30%)); }
.banner::after { content: ''; position: absolute; inset: 0; background: linear-gradient(to top, #0006, transparent 60%); }
path { fill: hsl(calc(var(--hue) + 28) 90% 84% / .5); }
@media (prefers-reduced-motion: no-preference) {
  .live { animation: drift 9s ease-in-out infinite alternate; }
}
@keyframes drift { from { transform: scale(1.06) translateX(-1.5%); } to { transform: scale(1.12) translateX(1.5%); } }
</style>
