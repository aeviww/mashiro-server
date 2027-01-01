<script setup>
const props = defineProps({ title: { type: String, required: true } })
useHead({ title: props.title + ' · mashiro' })
</script>

<template>
  <main class="container-site pb-24">
    <PageHero :title="title"/>
    <article class="max-w-[74ch] leading-7 text-muted [&_a]:text-accent [&_a:hover]:underline [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:tracking-tight [&_h2]:font-bold [&_h2]:text-white [&_p+p]:mt-4">
      <slot />
    </article>
  </main>
</template>
