<script setup>
defineOptions({ inheritAttrs: false })
const props = defineProps({ id: String })
const help = ref()
async function install() {
  if (typeof props.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(props.id)) return
  try {
    const response = await fetch('http://127.0.0.1:39761/theme', {
      method: 'POST', body: props.id, redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(1500),
    })
    if (response.status === 202) return
  } catch { /* Start the registered desktop handler below. */ }
  help.value.showModal()
  location.href = 'mashiro://theme/' + props.id
}
</script>

<template>
  <button v-bind="$attrs" class="install rounded-full bg-control px-4 py-2 text-sm font-bold text-accent hover:bg-accent hover:text-page" @click="install">Установить</button>
  <dialog ref="help" class="m-auto w-96 max-w-[90vw] rounded-2xl bg-panel p-6 text-white backdrop:bg-black/70">
    <h2 class="text-xl font-bold">Установка темы</h2>
    <p class="my-4 text-muted">Подтвердите установку в mashiro. Если приложение не открылось, запустите новую версию и повторите попытку.</p>
    <a class="text-accent" href="https://github.com/aeviww/yandex-music-client/releases/latest">Скачать mashiro ↗</a>
    <button class="float-right" @click="help.close()">Закрыть</button>
  </dialog>
</template>
