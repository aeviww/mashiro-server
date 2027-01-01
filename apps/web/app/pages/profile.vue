<script setup>
import NameEditor from '../components/profile/NameEditor.vue'

useHead({ title: 'Мой профиль · mashiro' })
const { data, error, refresh } = useProfile()
const eyes = { self: 'Вижу я', friend: 'Друзья', none: 'Все' }
const as = ref('self')
const preview = ref(null)
const hidden = ref(false)
const copied = ref(false)
const own = computed(() => {
  if (!data.value) return null
  const { page, settings } = data.value
  return { ...page, name: settings.displayName || '@' + settings.handle }
})
const user = computed(() => as.value === 'self' ? own.value : preview.value)

async function look(next) {
  as.value = next
  hidden.value = false
  preview.value = null
  if (next === 'self') return
  try {
    const page = await $fetch('/auth/users/' + data.value.settings.handle, { query: { as: next }, retry: 0 })
    if (as.value === next) preview.value = page
  } catch {
    if (as.value === next) hidden.value = true
  }
}

function renamed(settings) {
  data.value = { ...data.value, settings }
  refresh()
}

async function share() {
  const link = location.origin + '/u/' + data.value.settings.handle
  try {
    await navigator.clipboard.writeText(link)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2500)
  } catch { window.prompt('Ссылка на профиль', link) }
}
usePolling(() => { if (data.value) refresh() })
</script>

<template>
  <main class="pb-24">
    <div class="container-site">
      <PageHero v-if="error?.statusCode === 401" title="Твой профиль" lead="Войди, чтобы собрать страницу со своей музыкой. Пока ты сам не решишь иначе, её видишь только ты.">
        <NuxtLink to="/?login=theme" class="pill-white">Войти</NuxtLink>
      </PageHero>
      <PageHero v-else-if="error" title="Профиль не загрузился" lead="Сервис аккаунтов не ответил.">
        <button class="pill-white" @click="refresh()">Повторить</button>
      </PageHero>
      <SocialProfileSkeleton v-else-if="!data" />
      <template v-else>
        <div class="flex flex-wrap items-center gap-x-5 gap-y-3 pt-6">
          <div class="tabs" role="group" aria-label="Чьими глазами смотреть на страницу">
            <button v-for="(label, key) in eyes" :key="key" class="tab" :aria-pressed="as === key" @click="look(key)">{{ label }}</button>
          </div>
          <p class="flex items-center gap-2 text-sm text-muted">
            <Icon :name="visibilities[data.settings.visibility].icon" size="16" />
            {{ visibilities[data.settings.visibility].title }} профиль
          </p>
        </div>
        <Transition name="swap" mode="out-in">
        <PageHero v-if="hidden" title="Страница не найдена" lead="Так её видят остальные: профиль приватный, и о том, что он есть, сайт не сообщает.">
          <NuxtLink to="/settings#privacy" class="pill-quiet">Изменить доступ</NuxtLink>
        </PageHero>
        <div v-else-if="user" :key="as"><SocialProfileView :user="user" own>
          <template v-if="as === 'self'" #title>
            <NameEditor :name="data.settings.displayName || ''" :handle="data.settings.handle" @saved="renamed" />
          </template>
          <template v-if="as === 'self'">
            <NuxtLink to="/settings" class="pill-white"><Icon name="tabler:adjustments-horizontal" size="19" /> Настроить</NuxtLink>
            <NuxtLink v-if="!data.apps.length" to="/settings?connect=app#devices" class="pill-quiet">
              <Icon name="tabler:device-desktop" size="18" /> Связать приложение
            </NuxtLink>
            <NuxtLink to="/friends" class="pill-quiet"><Icon name="tabler:users" size="18" /> Друзья</NuxtLink>
            <button v-if="data.settings.visibility !== 'private'" class="pill-quiet" @click="share">
              <Icon :name="copied ? 'tabler:check' : 'tabler:link'" size="18" /> {{ copied ? 'Скопировано' : 'Ссылка' }}
            </button>
          </template>
        </SocialProfileView></div>
        <SocialProfileSkeleton v-else />
        </Transition>
      </template>
    </div>
  </main>
</template>
