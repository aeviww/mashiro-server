<script setup>
import { footerContent } from '../../../share/src/pages/footer.mjs'
import { dotWord } from '~/lib/dots'

const { public: { commit } } = useRuntimeConfig()
const word = ref()
let stop
onMounted(() => { stop = dotWord(word.value) })
onBeforeUnmount(() => stop?.())
</script>

<template>
  <div class="container-site overflow-hidden pt-10 sm:pt-16">
    <canvas ref="word" class="word block w-full" aria-hidden="true" />
  </div>
  <footer class="container-site site-footer" v-html="footerContent(commit)" />
</template>

<style scoped>
/* The height is known before the font is, so the page does not jump. */
.word { aspect-ratio: 4.4; touch-action: pan-y; -webkit-tap-highlight-color: transparent; }
</style>
