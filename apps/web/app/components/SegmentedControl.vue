<script setup>
// The thumb moves only when the new value is accepted, so it never shows a choice that was cancelled.
const props = defineProps({ options: { type: Object, required: true }, value: { type: String, required: true }, label: String, disabled: Boolean })
const emit = defineEmits(['choose'])
const index = computed(() => Object.keys(props.options).indexOf(props.value))
const count = computed(() => Object.keys(props.options).length)
</script>

<template>
  <div role="group" :aria-label="label" class="segmented" :style="{ '--count': count, '--index': index }">
    <button v-for="(title, key) in options" :key="key" type="button" :aria-pressed="value === key" :disabled="disabled"
      @click="value !== key && emit('choose', key)">{{ title }}</button>
  </div>
</template>

<style scoped>
.segmented {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: repeat(var(--count), minmax(0, 1fr));
  padding: 3px;
  border-radius: 99px;
  background: var(--mashiro-page);
}
.segmented::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 3px auto 3px 3px;
  width: calc((100% - 6px) / var(--count));
  translate: calc(var(--index) * 100%) 0;
  border-radius: inherit;
  background: var(--mashiro-active);
}
button { min-height: 36px; padding: 0 6px; border-radius: 99px; font-size: 13px; font-weight: 600; color: var(--mashiro-muted); white-space: nowrap; }
button:hover, button[aria-pressed=true] { color: white; }
button:disabled { cursor: default; }
@media (prefers-reduced-motion: no-preference) {
  .segmented::before { transition: translate .38s cubic-bezier(.16, 1, .3, 1); }
}
</style>
