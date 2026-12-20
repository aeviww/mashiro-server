<script setup>
const choices = [
  { id: 'yandex', label: 'Яндекс', icon: 'fa6-brands:yandex' },
  { id: 'discord', label: 'Discord', icon: 'fa6-brands:discord' },
]
const dialog = ref()
const route = useRoute()
const failed = ref(false)
const { data, error, refresh } = useSession()

onMounted(() => {
  if (route.query.login === 'failed') {
    failed.value = true
    dialog.value.showModal()
    navigateTo('/', { replace: true })
  }
})
</script>

<template>
  <NuxtLink v-if="data?.user" to="/profile" aria-label="Мой профиль"
    class="flex items-center gap-2 rounded-full bg-control py-1.5 pr-3 pl-1.5 hover:bg-hover">
    <UserAvatar :user="data.user" class="size-7 text-sm" />
    <span class="max-w-[17vw] truncate sm:max-w-48">{{ data.user.name }}</span>
  </NuxtLink>
  <button v-else class="flex items-center gap-2 rounded-full bg-control px-3 py-2 hover:bg-hover sm:px-4"
    @click="dialog.showModal()">
    <Icon name="tabler:user" size="18" /> Войти
  </button>
  <dialog ref="dialog" aria-labelledby="account-title" @close="failed = false" @click.self="dialog.close()"
    class="m-auto w-[92%] max-w-96 rounded-2xl bg-panel text-white backdrop:bg-black/75 motion-safe:open:animate-open">
    <div class="p-5 sm:p-7">
      <button class="absolute top-4 right-4 p-2 hover:text-accent" aria-label="Закрыть" @click="dialog.close()">
        <Icon name="tabler:x" size="21" />
      </button>
      <h2 id="account-title" class="mb-6 text-2xl font-bold">Вход в mashiro</h2>
      <p v-if="failed" role="alert">Не удалось войти. Попробуй ещё раз.</p>
      <template v-if="error">
        <p>Сервис входа пока недоступен.</p>
        <button class="account-action" @click="refresh()">Повторить</button>
      </template>
      <p v-else-if="!data">Проверяем вход…</p>
      <template v-else>
        <a v-for="choice in choices" :key="choice.id" class="account-action hover:bg-hover aria-disabled:bg-control"
          :href="data.providers.includes(choice.id) ? '/auth/' + choice.id + '/login' : undefined"
          :aria-disabled="!data.providers.includes(choice.id)">
          <Icon :name="choice.icon" size="21" />
          {{ choice.label }}
          <small v-if="!data.providers.includes(choice.id)" class="ml-auto text-xs text-muted">Пока недоступно</small>
          <Icon v-else class="ml-auto" name="tabler:arrow-up-right" />
        </a>
      </template>
    </div>
  </dialog>
</template>
