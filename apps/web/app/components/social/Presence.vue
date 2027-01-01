<script setup>
defineProps({ user: { type: Object, required: true } })
</script>

<template>
  <span v-if="user.track" class="inline-flex min-w-0 items-center gap-2 text-accent">
    <SocialEqualizer />
    <span class="truncate">{{ user.track.artist }} — {{ user.track.title }}</span>
  </span>
  <span v-else-if="user.online" class="inline-flex items-center gap-2 text-emerald-300">
    <span class="size-2 rounded-full bg-current" aria-hidden="true" /> В сети
  </span>
  <span v-else-if="user.seenAt" class="text-muted">Последний раз в сети {{ ago(user.seenAt) }}</span>
</template>
