export function useTrackCover(track) {
  const fallback = computed(() => {
    const id = track()?.id
    return /^\d{1,20}$/.test(id) ? '/auth/track-cover/' + id : null
  })
  const failed = ref(new Set())
  watch([() => track()?.id, () => track()?.cover], () => { failed.value = new Set() })

  const cover = computed(() => [track()?.cover, fallback.value]
    .find(url => url && !failed.value.has(url)))
  function onCoverError(event) {
    failed.value.add(event.currentTarget.getAttribute('src'))
  }
  return { cover, onCoverError }
}
