export function useTrackCover(track) {
  const failed = ref(null)
  const cover = computed(() => {
    const url = track()?.cover
    return url && url !== failed.value ? url : null
  })
  function onCoverError(event) {
    failed.value = event.currentTarget.getAttribute('src')
  }
  return { cover, onCoverError }
}
