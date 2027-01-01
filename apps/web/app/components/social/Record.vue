<script setup>
defineProps({ track: { type: Object, required: true } })
</script>

<template>
  <a :href="trackUrl(track)" target="_blank" rel="noopener" class="group flex items-center gap-5 rounded-3xl bg-panel p-4 hover:bg-control sm:gap-8 sm:p-6">
    <SocialTrackCover :track="track" class="w-24 rounded-xl sm:w-36" />
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-2 text-sm text-accent"><SocialEqualizer /> Слушает сейчас</span>
      <span class="mt-1.5 line-clamp-2 text-xl font-bold tracking-tight wrap-anywhere group-hover:text-accent sm:text-3xl">{{ track.title }}</span>
      <span class="mt-1 block truncate text-muted sm:text-lg">{{ track.artist }}</span>
    </span>
  </a>
</template>
