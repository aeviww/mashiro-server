<script setup>
const props = defineProps({ name: { type: String, default: '' }, handle: { type: String, required: true } })
const emit = defineEmits(['saved'])
const editing = ref(false)
const draft = ref('')
const busy = ref(false)
const error = ref('')
const field = ref()
const trigger = ref()

async function open() {
  draft.value = props.name
  error.value = ''
  editing.value = true
  await nextTick()
  field.value?.select()
}

async function close() {
  editing.value = false
  await nextTick()
  trigger.value?.focus()
}

async function save() {
  if (busy.value) return
  const displayName = draft.value.trim() || null
  if (displayName === (props.name || null)) return close()
  busy.value = true
  error.value = ''
  try {
    const settings = await $fetch('/auth/profile', { method: 'POST', body: { displayName }, retry: 0 })
    emit('saved', settings)
    await close()
  } catch (failure) {
    error.value = failure.statusCode === 400 ? 'Такой ник не подходит.' : 'Не удалось сохранить. Попробуй ещё раз.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form v-if="editing" class="flex flex-wrap items-center gap-3" @submit.prevent="save" @keydown.esc.prevent="close">
    <input ref="field" v-model="draft" maxlength="40" autocomplete="off" aria-label="Ник на сайте" :placeholder="'@' + handle"
      :aria-invalid="!!error" class="min-w-0 flex-1 basis-56 rounded-2xl bg-control px-4 py-2.5 text-xl font-bold outline-none focus-visible:ring-2 focus-visible:ring-accent">
    <button class="pill-white !py-2.5 text-sm" :disabled="busy">Сохранить</button>
    <button type="button" class="pill-quiet !py-2.5 text-sm" :disabled="busy" @click="close">Отмена</button>
    <p v-if="error" role="alert" class="w-full text-sm text-accent">{{ error }}</p>
  </form>
  <div v-else class="flex flex-wrap items-center gap-x-4 gap-y-2">
    <h1 class="page-title min-w-0 wrap-anywhere">{{ name || '@' + handle }}</h1>
    <button ref="trigger" class="flex items-center gap-2 rounded-full bg-control px-3.5 py-2 text-sm text-muted hover:bg-hover hover:text-white" @click="open">
      <Icon name="tabler:pencil" size="17" /> Изменить ник
    </button>
  </div>
</template>
