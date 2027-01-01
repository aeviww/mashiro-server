<script setup>
const props = defineProps({ stats: { type: Object, required: true } })
const active = ref(null)
// Days without music are part of the picture, so the server list is spread over 30 days.
const days = computed(() => {
  const known = new Map(props.stats.days.map(day => [day.day, day]))
  const today = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Moscow' }) + 'T00:00:00Z')
  return Array.from({ length: 30 }, (_, i) => {
    const date = new Date(today - (29 - i) * 86400000).toISOString().slice(0, 10)
    return known.get(date) ?? { day: date, seconds: 0, plays: 0 }
  })
})
const peak = computed(() => Math.max(...days.value.map(day => day.seconds), 1))
const total = computed(() => days.value.reduce((sum, day) => sum + day.seconds, 0))
const label = day => new Date(day.day + 'T00:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const top = computed(() => props.stats.artists[0]?.seconds || 1)
</script>

<template>
  <div v-if="total">
    <p class="flex items-baseline justify-between gap-3">
      <span class="text-3xl font-[750] tracking-tight tabular-nums">{{ duration(active ? active.seconds : total) }}</span>
      <span class="text-sm text-muted">{{ active ? label(active) : 'за 30 дней' }}</span>
    </p>
    <div class="mt-5 flex h-28 items-end border-b border-white/15" role="img"
      :aria-label="`Прослушивания по дням, всего ${duration(total)} за 30 дней`" @pointerleave="active = null">
      <span v-for="(day, i) in days" :key="day.day" class="group flex h-full flex-1 items-end px-px sm:px-[1.5px]" @pointerenter="active = day">
        <i class="bar block w-full rounded-t-[3px] bg-accent/75 group-hover:bg-accent" :style="{ height: day.seconds ? Math.max(day.seconds / peak * 100, 3) + '%' : 0, animationDelay: i * 12 + 'ms' }" />
      </span>
    </div>
    <p class="mt-2 flex justify-between text-xs text-muted"><span>{{ label(days[0]) }}</span><span>Сегодня</span></p>
    <ol class="mt-7 space-y-3.5">
      <li v-for="item in stats.artists" :key="item.artist">
        <span class="flex justify-between gap-4 text-sm">
          <b class="truncate font-semibold">{{ item.artist }}</b>
          <span class="shrink-0 text-muted tabular-nums">{{ duration(item.seconds) }}</span>
        </span>
        <span class="mt-1.5 block h-1 rounded-full bg-white/10" aria-hidden="true">
          <i class="share block h-full rounded-full bg-accent" :style="{ width: Math.max(item.seconds / top * 100, 2) + '%' }" />
        </span>
      </li>
    </ol>
  </div>
  <p v-else class="text-muted">За последние 30 дней прослушиваний ещё нет.</p>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .bar { transform-origin: bottom; transition: height .5s cubic-bezier(.16, 1, .3, 1), background-color .15s; animation: grow .6s cubic-bezier(.16, 1, .3, 1) backwards; }
  .share { transform-origin: left; transition: width .5s; animation: stretch .8s .15s cubic-bezier(.16, 1, .3, 1) backwards; }
}
</style>
