<script setup>
defineOptions({ inheritAttrs: false })
const props = defineProps({ id: String })
const help = ref()
const accepted = ref(false)
const pending = ref(false)
const dialogId = useId()
async function install() {
  if (pending.value) return
  if (typeof props.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(props.id)) return
  pending.value = true
  accepted.value = false
  try {
    const response = await fetch('http://127.0.0.1:39761/theme', {
      method: 'POST', body: props.id, redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(1500),
    })
    accepted.value = response.status === 202
  } catch { /* Start the registered desktop handler below. */ }
  pending.value = false
  help.value.showModal()
  if (!accepted.value) location.href = 'mashiro://theme/' + props.id
}
</script>

<template>
  <button v-bind="$attrs" class="install rounded-full bg-control px-4 py-2 text-sm font-bold text-accent hover:bg-accent hover:text-page" :disabled="pending" @click="install">Установить</button>
  <dialog ref="help" :aria-labelledby="`${dialogId}-title`" :aria-describedby="`${dialogId}-description`"
    class="m-auto w-md max-w-[calc(100%-2rem)] overflow-auto rounded-2xl bg-panel p-0 text-white shadow-2xl shadow-black/60 backdrop:bg-black/75"
    @click.self="help.close()">
    <form method="dialog" class="p-5 sm:p-7">
      <div class="flex items-start justify-between gap-4">
        <span class="grid size-12 place-items-center rounded-xl bg-accent/10 text-accent">
          <Icon name="tabler:palette" size="24" aria-hidden="true"/>
        </span>
        <button type="submit" aria-label="Закрыть" autofocus
          class="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-control hover:text-white">
          <Icon name="tabler:x" size="21" aria-hidden="true"/>
        </button>
      </div>
      <h2 :id="`${dialogId}-title`" class="mt-4 text-2xl font-bold tracking-tight">{{ accepted ? 'Тема отправлена в mashiro' : 'Открываем mashiro' }}</h2>
      <div :id="`${dialogId}-description`" class="mt-2 space-y-3 leading-relaxed">
        <p>Подтвердите установку в приложении. Тема появится в разделе «Мои темы».</p>
        <p v-if="!accepted" class="text-sm text-muted">Если приложение не открылось, установите или запустите последнюю версию и повторите попытку.</p>
      </div>
      <a v-if="!accepted" class="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-bold text-page hover:bg-white sm:w-auto"
        href="https://github.com/aeviww/yandex-music-client/releases/latest">
        Скачать mashiro <Icon name="tabler:arrow-up-right" size="18" aria-hidden="true"/>
      </a>
    </form>
  </dialog>
</template>
