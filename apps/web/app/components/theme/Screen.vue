<script setup>
import { draw } from '~/lib/theme/preview'
const props = defineProps({ palette: Object, accent: Array, screen: String })
const canvas = ref()
const failed = ref(false)
let frame
function render() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(async () => {
    if (!canvas.value) return
    failed.value = false
    try { await draw(canvas.value, props.palette, props.screen, props.accent) }
    catch { failed.value = true }
  })
}
onMounted(render)
watch(props, render)
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <canvas v-show="!failed" ref="canvas" class="block aspect-[3/2] w-full" aria-label="Предпросмотр клиента"/>
  <span v-if="failed">Не удалось загрузить скриншот</span>
</template>
