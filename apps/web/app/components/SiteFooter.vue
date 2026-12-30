<script setup>
import { footerContent } from '../../../share/src/pages/footer.mjs'

const { public: { commit } } = useRuntimeConfig()
</script>

<template>
  <footer class="container-site site-footer" v-html="footerContent(commit)" />
</template>
