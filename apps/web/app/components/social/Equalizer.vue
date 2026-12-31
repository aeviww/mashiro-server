<template><span class="bars" aria-hidden="true"><i /><i /><i /></span></template>

<style scoped>
.bars { display: inline-flex; align-items: flex-end; gap: 2px; height: 13px; flex: none; }
.bars i { width: 3px; height: 100%; border-radius: 2px; background: currentColor; transform-origin: bottom; transform: scaleY(.5); }
.bars i:nth-child(2) { transform: scaleY(1); }
.bars i:nth-child(3) { transform: scaleY(.7); }
@media (prefers-reduced-motion: no-preference) {
  .bars i { animation: bar .9s ease-in-out infinite alternate; }
  .bars i:nth-child(2) { animation-delay: -.5s; }
  .bars i:nth-child(3) { animation-delay: -.25s; }
}
@keyframes bar { from { transform: scaleY(.25); } to { transform: scaleY(1); } }
</style>
