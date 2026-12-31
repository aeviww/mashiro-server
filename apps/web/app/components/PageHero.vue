<script setup>
defineProps({ title: { type: String, required: true }, lead: String })
</script>

<template>
  <header class="pt-7 pb-8 sm:pt-11 sm:pb-10">
    <slot name="before" />
    <div class="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
      <div class="min-w-0">
        <h1 class="page-title wrap-anywhere">{{ title }}</h1>
        <p v-if="lead" class="mt-3 max-w-[62ch] text-muted sm:text-lg">{{ lead }}</p>
      </div>
      <div v-if="$slots.default" class="flex flex-wrap items-center gap-3"><slot /></div>
    </div>
  </header>
</template>
