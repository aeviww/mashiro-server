<script setup>
const props = defineProps({ user: { type: Object, required: true } })
const failed = ref(false)
watch(() => props.user.avatarUrl, () => { failed.value = false })
</script>

<template>
  <span class="inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-accent/15 font-semibold text-accent" aria-hidden="true">
    <img v-if="user.avatarUrl && !failed" :src="user.avatarUrl" alt="" referrerpolicy="no-referrer"
      class="size-full object-cover" @error="failed = true">
    <span v-else>{{ user.name.trim().charAt(0).toUpperCase() }}</span>
  </span>
</template>
