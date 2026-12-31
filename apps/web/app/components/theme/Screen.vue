<script setup>
import { draw } from '~/lib/theme/preview'
const props = defineProps({ palette: Object, accent: Array, screen: { type: String, default: 'wave' }, themeId: String, playerHeight: Number, large: Boolean })
const captures = import.meta.glob('../../assets/themes/**/*.webp', { eager: true, import: 'default' })
const capture = computed(() => {
  if (!props.themeId) return
  const prefix = props.screen === 'wave' ? '' : props.screen + '-'
  const [small, full] = ['small/', ''].map(size => captures['../../assets/themes/' + size + prefix + props.themeId + '.webp'])
  // Cards and thumbnails never need the full screenshot.
  if (full) return props.large ? { src: full, srcset: `${small} 800w, ${full} 1800w`, sizes: '(min-width: 1024px) 60vw, 95vw' } : { src: small }
})
const titles = { wave: 'Моя волна', playlist: 'Плейлист', queue: 'Очередь' }
const size = computed(() => props.playerHeight < 64 ? 60 : props.playerHeight < 73 ? 68 : 78)
const canvas = ref()
const failed = ref(false)
let frame
function render() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(async () => {
    if (!canvas.value) return
    failed.value = false
    try { await draw(canvas.value, props.palette, props.screen, props.accent, size.value) }
    catch { failed.value = true }
  })
}
onMounted(render)
watch(props, render, { deep: true })
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <img v-if="capture" v-bind="capture" width="1800" height="1200" :loading="large ? 'eager' : 'lazy'" decoding="async" class="block aspect-[3/2] h-auto w-full" :alt="titles[screen] + ' в клиенте mashiro'">
  <canvas v-else v-show="!failed" ref="canvas" class="block aspect-[3/2] w-full" aria-label="Предпросмотр клиента"/>
  <span v-if="failed && !capture">Не удалось загрузить скриншот</span>
</template>
