<script setup>
import { defaultAccent, hex } from '~/lib/theme/file'
const props = defineProps({ palette: { type: Object, required: true }, accent: Array })
const c = computed(() => Object.fromEntries(Object.entries(props.palette).map(([key, value]) => [key, hex(value)])))
</script>

<template>
  <svg viewBox="0 0 40 40" class="shrink-0" aria-hidden="true">
    <rect width="40" height="40" :fill="c.background" />
    <rect width="12" height="40" :fill="c.surface" />
    <rect x="3" y="6" width="6" height="2" rx="1" :fill="c.text" opacity=".7" />
    <rect x="3" y="11" width="6" height="2" rx="1" :fill="c.text" opacity=".35" />
    <rect x="16" y="6" width="20" height="13" rx="3" :fill="c.raised" />
    <circle cx="26" cy="29" r="5" :fill="hex(accent ?? defaultAccent)" />
  </svg>
</template>
