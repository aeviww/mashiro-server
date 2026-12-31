<script setup>
const props = defineProps({ user: { type: Object, required: true }, signedIn: Boolean })
const emit = defineEmits(['changed'])
const busy = ref(false)
const message = ref('')
const confirming = ref(false)

async function send(method) {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    await $fetch('/auth/friends/' + props.user.handle, { method, retry: 0 })
    confirming.value = false
    emit('changed')
  } catch (error) {
    message.value = error.statusCode === 429 ? 'Слишком много запросов. Подожди минуту.' : 'Не получилось. Обнови страницу и попробуй ещё раз.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <NuxtLink v-if="!signedIn" to="/?login=theme" class="pill-white">Войти, чтобы добавить в друзья</NuxtLink>
  <template v-else-if="confirming">
    <button class="pill-white" :disabled="busy" @click="send('DELETE')">Удалить из друзей</button>
    <button class="pill-quiet" :disabled="busy" @click="confirming = false">Отмена</button>
  </template>
  <button v-else-if="user.relation === 'friend'" class="pill-quiet" :disabled="busy" @click="confirming = true">
    <Icon name="tabler:user-check" size="18" /> В друзьях
  </button>
  <template v-else-if="user.relation === 'incoming'">
    <button class="pill-white" :disabled="busy" @click="send('POST')">Принять заявку</button>
    <button class="pill-quiet" :disabled="busy" @click="send('DELETE')">Отклонить</button>
  </template>
  <button v-else-if="user.relation === 'outgoing'" class="pill-quiet" :disabled="busy" @click="send('DELETE')">Отменить заявку</button>
  <div v-else class="flex flex-col items-start gap-2">
    <button class="pill-white" :disabled="busy" @click="send('POST')">
      <Icon name="tabler:user-plus" size="19" /> Добавить в друзья
    </button>
    <small class="text-muted">Человек увидит твоё имя на сайте.</small>
  </div>
  <p v-if="message" role="alert" class="w-full text-sm text-accent">{{ message }}</p>
</template>
