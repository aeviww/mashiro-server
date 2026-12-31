<script setup>
const props = defineProps({ track: { type: Object, required: true } })
const { cover, onCoverError } = useTrackCover(() => props.track)
</script>

<template>
  <span class="grid aspect-square shrink-0 place-items-center overflow-hidden bg-control text-muted" aria-hidden="true">
    <img v-if="cover" :key="cover" :src="cover" alt="" referrerpolicy="no-referrer" loading="lazy"
      class="size-full object-cover" @error="onCoverError">
    <Icon v-else name="tabler:music" size="24" />
  </span>
</template>
