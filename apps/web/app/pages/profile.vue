<script setup>
useHead({ title: 'Профиль - mashiro' })
const { data, error, refresh, clear } = useSession()
const leaving = ref(false)
const logoutFailed = ref(false)

async function logout() {
  leaving.value = true
  try {
    await $fetch('/auth/logout', { method: 'POST' })
    clear()
    await refresh()
    await navigateTo('/')
  } catch {
    logoutFailed.value = true
  } finally {
    leaving.value = false
  }
}
</script>

<template>
  <main class="container-site py-12">
    <h1 class="mb-8 text-4xl font-bold tracking-tight">Профиль</h1>
    <div v-if="error" role="alert">
      Не удалось загрузить профиль.
      <button class="text-accent" @click="refresh()">Повторить</button>
    </div>
    <p v-else-if="!data" role="status">Загружаем профиль…</p>
    <p v-else-if="!data.user">Войди в аккаунт, чтобы открыть профиль.</p>
    <template v-else>
      <div class="flex items-center gap-5">
        <UserAvatar :user="data.user" class="size-20 text-3xl" />
        <div class="min-w-0">
          <h2 class="text-2xl font-bold wrap-anywhere">{{ data.user.name }}</h2>
          <p class="text-muted">Вход через {{ data.user.provider === 'yandex' ? 'Яндекс' : 'Discord' }}</p>
        </div>
      </div>
      <p class="my-8 text-muted">Профиль ещё в разработке.</p>
      <button class="flex items-center gap-2 rounded-full bg-control px-5 py-3 hover:bg-hover"
        :disabled="leaving" @click="logout">
        <Icon name="tabler:logout" /> Выйти из аккаунта
      </button>
      <p v-if="logoutFailed" class="mt-4 text-accent" role="alert">Не удалось выйти. Попробуй ещё раз.</p>
    </template>
  </main>
</template>
