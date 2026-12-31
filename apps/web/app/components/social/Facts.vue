<script setup>
const props = defineProps({ stats: { type: Object, required: true } })
const facts = computed(() => {
  const days = props.stats.days.filter(day => day.seconds > 0)
  if (!days.length) return []
  const total = days.reduce((sum, day) => sum + day.seconds, 0)
  const best = days.reduce((a, b) => b.seconds > a.seconds ? b : a)
  // The longest run of days in a row.
  let run = 1, longest = 1
  for (let i = 1; i < days.length; i++) {
    run = new Date(days[i].day) - new Date(days[i - 1].day) === 86400000 ? run + 1 : 1
    longest = Math.max(longest, run)
  }
  const date = new Date(best.day + 'T00:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })
  const share = props.stats.artists[0] && Math.round(props.stats.artists[0].seconds / total * 100)
  return [
    { value: duration(total), label: 'музыки за 30 дней' },
    { value: days.reduce((sum, day) => sum + day.plays, 0).toLocaleString('ru-RU'), label: 'треков дослушано' },
    { value: longest + ' ' + plural(longest, 'день', 'дня', 'дней'), label: 'подряд с музыкой' },
    { value: duration(best.seconds), label: 'рекорд, ' + date },
    ...(share ? [{ value: share + '%', label: 'времени с ' + props.stats.artists[0].artist }] : []),
  ].slice(0, 4)
})
function plural(n, one, few, many) {
  const tens = n % 100, ones = n % 10
  return tens > 10 && tens < 20 ? many : ones === 1 ? one : ones > 1 && ones < 5 ? few : many
}
</script>

<template>
  <dl v-if="facts.length" class="grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-white/8 lg:grid-cols-4">
    <div v-for="fact in facts" :key="fact.label" class="flex flex-col-reverse justify-end bg-panel p-4 sm:p-6">
      <dt class="mt-1 text-sm text-muted">{{ fact.label }}</dt>
      <dd class="text-2xl font-[750] tracking-tight tabular-nums sm:text-3xl">{{ fact.value }}</dd>
    </div>
  </dl>
</template>
