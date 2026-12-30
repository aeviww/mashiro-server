<script setup>
import SignInDialog from './account/SignInDialog.vue'

const dialog = ref()
const { data, error, refresh } = useSession()
</script>

<template>
  <NuxtLink v-if="data?.user" to="/profile" aria-label="Мой профиль"
    class="flex items-center gap-2 rounded-full bg-control py-1.5 pr-3 pl-1.5 hover:bg-hover">
    <UserAvatar :user="data.user" class="size-7 text-sm" />
    <span class="max-w-[17vw] truncate sm:max-w-48">{{ data.user.name }}</span>
  </NuxtLink>
  <button v-else class="flex items-center gap-2 rounded-full bg-control px-3 py-2 hover:bg-hover sm:px-4"
    @click="dialog.open()">
    <Icon name="tabler:user" size="18" /> Войти
  </button>
  <SignInDialog ref="dialog" :data="data" :error="error" :refresh="refresh" />
</template>
