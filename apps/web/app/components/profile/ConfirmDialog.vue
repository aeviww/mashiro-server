<script setup>
const dialog = ref()
const question = ref(null)
let answer

// Resolves to true only after a click on the action itself.
function ask(next) {
  question.value = next
  dialog.value.returnValue = ''
  dialog.value.showModal()
  return new Promise(resolve => { answer = resolve })
}
defineExpose({ ask })
</script>

<template>
  <dialog ref="dialog" aria-labelledby="confirm-title" class="m-auto w-md max-w-[calc(100%-2rem)] rounded-3xl border border-white/10 bg-panel p-6 text-white shadow-[0_32px_120px_#000a] backdrop:bg-[#070609cc] sm:p-8"
    @close="answer(dialog.returnValue === 'yes')" @click.self="dialog.close()">
    <form v-if="question" method="dialog">
      <h2 id="confirm-title" class="text-2xl font-[750] tracking-tight text-balance">{{ question.title }}</h2>
      <p class="mt-3 text-muted">{{ question.text }}</p>
      <div class="mt-7 flex flex-wrap gap-3">
        <button value="yes" class="pill-white">{{ question.action }}</button>
        <button value="no" class="pill-quiet" autofocus>Отмена</button>
      </div>
    </form>
  </dialog>
</template>
