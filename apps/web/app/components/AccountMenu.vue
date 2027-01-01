<script setup>
import SignInDialog from './account/SignInDialog.vue'

const dialog = ref()
const menu = ref()
const { data, error, refresh } = useSession()
const route = useRoute()
const links = computed(() => [
  { to: '/profile', label: 'Моя страница', icon: 'tabler:user' },
  { to: '/friends', label: 'Друзья', icon: 'tabler:users' },
  { to: '/settings', label: 'Настройки', icon: 'tabler:settings' },
  ...(data.value?.user?.admin ? [{ to: '/admin', label: 'Админка', icon: 'tabler:shield-check' }] : []),
])
function close() {
  if (menu.value) menu.value.open = false
}
function outside(event) {
  if (!menu.value?.contains(event.target)) close()
}
watch(() => route.fullPath, close)
watch(() => data.value?.user?.id, id => { if (id && import.meta.client) warmProfile() }, { immediate: true })
onMounted(() => document.addEventListener('pointerdown', outside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))
</script>

<template>
  <details v-if="data?.user" ref="menu" class="relative z-20" @keydown.esc="close(); $event.currentTarget.firstElementChild.focus()">
    <summary aria-label="Меню аккаунта" class="flex cursor-pointer list-none items-center gap-2 rounded-full bg-control py-1.5 pr-3 pl-1.5 hover:bg-hover [&::-webkit-details-marker]:hidden">
      <UserAvatar :user="data.user" class="size-7 text-sm" />
      <span class="max-w-[17vw] truncate sm:max-w-48">{{ data.user.name }}</span>
      <Icon name="tabler:chevron-down" size="15" class="text-muted" />
    </summary>
    <nav aria-label="Аккаунт" class="absolute top-full right-0 mt-2 w-56 rounded-2xl border border-white/10 bg-panel p-1.5 shadow-[0_24px_60px_#000a] account-menu">
      <NuxtLink v-for="link in links" :key="link.to" :to="link.to" class="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-control" active-class="text-accent">
        <Icon :name="link.icon" size="19" /> {{ link.label }}
      </NuxtLink>
    </nav>
  </details>
  <button v-else class="flex items-center gap-2 rounded-full bg-control px-3 py-2 hover:bg-hover sm:px-4"
    @click="dialog.open()">
    <Icon name="tabler:user" size="18" /> Войти
  </button>
  <SignInDialog ref="dialog" :data="data" :error="error" :refresh="refresh" />
</template>

<style scoped>
.account-menu { transform-origin: top right; }
@media (prefers-reduced-motion: no-preference) {
  .account-menu { animation: menu .28s cubic-bezier(.16, 1, .3, 1); }
  details :deep(summary > :last-child) { transition: rotate .3s cubic-bezier(.16, 1, .3, 1); }
}
details[open] :deep(summary > :last-child) { rotate: 180deg; }
@keyframes menu { from { opacity: 0; transform: translateY(-6px) scale(.95); } }
</style>
