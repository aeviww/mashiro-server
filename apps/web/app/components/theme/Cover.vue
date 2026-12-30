<script setup>
import { hex } from '~/lib/theme/file'
const props = defineProps({ palette: Object })
const uid = useId()
const colors = computed(() => Object.values(props.palette).map(hex))
const seed = computed(() => props.palette.hover.reduce((sum, n) => sum + n, 0))
const variant = computed(() => seed.value % 4)
</script>

<template>
  <svg viewBox="0 0 600 400" class="block w-full" aria-label="Обложка из цветов темы" role="img">
    <defs>
      <linearGradient :id="uid+'base'" x2=".8" y2="1">
        <stop :stop-color="colors[4]"/><stop offset=".48" :stop-color="colors[3]"/><stop offset="1" :stop-color="colors[0]"/>
      </linearGradient>
      <linearGradient :id="uid+'fold'" x1=".2" y1=".1" x2=".8" y2=".9">
        <stop :stop-color="colors[4]"/><stop offset=".3" :stop-color="colors[3]"/>
        <stop offset=".64" :stop-color="colors[1]"/><stop offset=".86" :stop-color="colors[2]"/>
        <stop offset="1" :stop-color="colors[4]"/>
      </linearGradient>
    </defs>
    <rect width="600" height="400" :fill="'url(#'+uid+'base)'"/>
    <g :transform="'rotate('+ (variant * 90 + seed % 42 - 20) +' 300 200)'">
      <ellipse v-for="i in 8" :key="i" cx="300" :cy="440 - i*12" rx="480" :ry="122 + i*5"
        :transform="'rotate('+(-65 + i * (10 + variant))+' 300 200)'"
        :fill="'url(#'+uid+'fold)'" :stroke="colors[4]" stroke-opacity=".28"/>
    </g>
  </svg>
</template>
