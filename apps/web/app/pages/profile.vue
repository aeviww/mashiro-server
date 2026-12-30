<script setup>
import LinkedAccounts from '../components/profile/LinkedAccounts.vue'
import ProfilePasskeys from '../components/profile/ProfilePasskeys.vue'
import ProfileSessions from '../components/profile/ProfileSessions.vue'

useHead({ title: 'Профиль — mashiro' })
const { data, error, refresh } = useSession()
const route = useRoute()
const messages = { ok: 'Аккаунт привязан.', taken: 'Этот аккаунт уже используется. Выбери другой.', failed: 'Не удалось привязать аккаунт.' }
const message = ref(Object.hasOwn(messages, route.query.link) ? messages[route.query.link] : '')
const busy = ref(false)
const lastMethod = computed(() => (data.value?.accounts?.length ?? 0) + (data.value?.passkeys?.length ?? 0) <= 1)

async function perform(action, success = '') {
  if (busy.value) return
  message.value = ''
  busy.value = true
  try {
    await action()
    await refresh()
    message.value = success
  } catch (error) {
    if (error.data?.error === 'last_login_method') {
      await refresh()
      message.value = 'Сначала добавь другой способ входа.'
    } else {
      message.value = 'Не удалось выполнить действие. Проверь вход и попробуй ещё раз.'
    }
  } finally {
    busy.value = false
  }
}

async function link(provider) {
  const { url } = await $fetch('/auth/' + provider + '/link', { method: 'POST' })
  window.location.assign(url)
}

function remove(path) {
  return perform(() => $fetch('/auth/' + path, { method: 'DELETE', retry: 0 }))
}

function makePrimary(id) {
  return perform(() => $fetch('/auth/accounts/' + id + '/primary', { method: 'POST' }), 'Основной аккаунт обновлён.')
}

function unlink(id) {
  return perform(() => $fetch('/auth/accounts/' + id, { method: 'DELETE', retry: 0 }), 'Аккаунт отвязан.')
}

async function logout() {
  await perform(() => $fetch('/auth/logout', { method: 'POST' }))
  if (!data.value?.user) await navigateTo('/')
}
</script>

<template>
  <main class="profile-page container-site max-w-3xl py-10 sm:py-16">
    <h1 class="mb-8 text-4xl font-bold tracking-tight">Профиль</h1>
    <div v-if="error" role="alert">Не удалось загрузить профиль.
      <button class="text-accent" @click="refresh()">Повторить</button>
    </div>
    <p v-else-if="!data" role="status">Загружаем профиль…</p>
    <p v-else-if="!data.user">Войди в аккаунт, чтобы открыть профиль.</p>
    <template v-else>
      <div class="flex items-center gap-4">
        <UserAvatar :user="data.user" class="size-16 text-2xl" />
        <h2 class="min-w-0 flex-1 text-2xl font-bold wrap-anywhere">{{ data.user.name }}</h2>
        <button class="action" :disabled="busy" @click="logout">Выйти</button>
      </div>
      <p v-if="message" class="mt-5 text-accent" role="status">{{ message }}</p>
      <LinkedAccounts :accounts="data.accounts" :providers="data.providers" :primary-id="data.user.primaryId" :busy="busy" :last-method="lastMethod"
        @primary="makePrimary" @unlink="unlink"
        @link="provider => perform(() => link(provider))" />
      <ProfilePasskeys :passkeys="data.passkeys" :busy="busy" :last-method="lastMethod"
        @register="perform(() => usePasskey('register'), 'Ключ доступа добавлен.')"
        @remove="id => remove('passkeys/' + id)" />
      <ProfileSessions :sessions="data.sessions" :busy="busy" @revoke="id => remove('sessions/' + id)" />
    </template>
  </main>
</template>

<style src="../components/profile/profile.css"></style>
