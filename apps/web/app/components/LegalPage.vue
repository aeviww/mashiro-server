<script setup>
const props = defineProps({ title: { type: String, required: true } })
useHead({ title: props.title + ' — mashiro' })
</script>

<template>
  <main class="container-site max-w-3xl py-12 sm:py-20">
    <article class="leading-7 text-muted [&_a]:text-accent [&_a:hover]:underline [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_p+p]:mt-4">
      <h1 class="mb-7 text-3xl font-bold tracking-tight text-white sm:text-5xl">{{ title }}</h1>
      <slot />
    </article>
  </main>
</template>
