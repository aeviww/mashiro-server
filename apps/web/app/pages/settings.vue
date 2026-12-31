<script setup>
import ActivitySettings from '../components/profile/ActivitySettings.vue'
import AppConnection from '../components/profile/AppConnection.vue'
import ConfirmDialog from '../components/profile/ConfirmDialog.vue'
import LinkedAccounts from '../components/profile/LinkedAccounts.vue'
import ProfilePasskeys from '../components/profile/ProfilePasskeys.vue'
import ProfileSessions from '../components/profile/ProfileSessions.vue'
import PublicProfile from '../components/profile/PublicProfile.vue'

useHead({ title: 'Настройки · mashiro' })
const { data, error, refresh } = useSession()
const { data: profile, error: profileError, refresh: refreshProfile } = useProfile()
const route = useRoute()
const confirm = ref()
const busy = ref(false)

function linkMessage() {
  const name = { yandex: 'Яндекса', discord: 'Discord' }[route.query.provider] || 'провайдера'
  return {
    ok: 'Аккаунт привязан.',
    taken: `Этот аккаунт ${name} уже привязан к другому профилю mashiro. Чтобы перенести его сюда, войди в тот профиль и отвяжи.`,
    exists: `К профилю уже привязан аккаунт ${name}. Чтобы сменить его, сначала отвяжи текущий.`,
    failed: 'Не удалось привязать аккаунт. Попробуй ещё раз.',
  }[route.query.link] || ''
}
const message = ref(linkMessage())
const lastMethod = computed(() => (data.value?.accounts?.length ?? 0) + (data.value?.passkeys?.length ?? 0) <= 1)
const errors = {
  last_login_method: 'Сначала добавь другой способ входа.',
  provider_linked: 'Такой аккаунт уже привязан. Чтобы сменить его, сначала отвяжи текущий.',
  handle_taken: 'Этот адрес уже занят. Выбери другой.',
  invalid: 'Такое значение не подходит. Проверь имя, адрес и описание.',
}

async function perform(action, success = '', reload = true) {
  if (busy.value) return
  message.value = ''
  busy.value = true
  try {
    await action()
    if (reload) await Promise.all([refresh(), refreshProfile()])
    message.value = success
  } catch (error) {
    message.value = errors[error.data?.error] || 'Не удалось выполнить действие. Проверь вход и попробуй ещё раз.'
    if (error.data?.error) await refresh()
  } finally {
    busy.value = false
  }
}

const wider = (order, before, after) => order.indexOf(after) > order.indexOf(before)

// Anything that shows more to others, or erases data, is asked about by name.
function question(changes) {
  const before = profile.value.settings
  if (changes.visibility && wider(Object.keys(visibilities), before.visibility, changes.visibility)) {
    const list = level => Object.keys(kinds).filter(kind => before[kind] === level).map(kind => '«' + kinds[kind].title + '»').join(', ')
    const everyone = list('public')
    const friends = list('friends')
    const all = changes.visibility === 'public'
    const facts = [(all ? 'Любой по ссылке увидит' : 'Друзья увидят') + ' имя, описание' + (before.showAvatar ? ', аватар' : '')
      + (everyone ? ', ' + everyone : '') + (!all && friends ? ', ' + friends : '') + '.']
    if (all && friends && before.visibility === 'private') facts.push('Друзья увидят ещё ' + friends + '.')
    return { title: all ? 'Открыть страницу всем?' : 'Открыть страницу друзьям?', text: facts.join(' '), action: 'Открыть' }
  }
  if (changes.showAvatar) {
    return { title: 'Показывать аватар?', text: 'Его увидят все, кому открыта страница, и те, кому ты отправишь заявку в друзья.', action: 'Показывать' }
  }
  const kind = Object.keys(kinds).find(kind => kind in changes)
  if (!kind) return null
  const title = '«' + kinds[kind].title + '»'
  if (changes[kind] === 'off') {
    return { title: 'Больше не собирать ' + title + '?', text: 'Всё, что уже собрано по этому пункту, удалится с сервера. Вернуть не получится.', action: 'Выключить и удалить' }
  }
  if (before[kind] === 'off') {
    const who = { me: 'Видеть это будешь только ты.', friends: 'Увидят твои друзья.', public: 'Увидят все, кому открыта страница.' }[changes[kind]]
    return { title: 'Собирать ' + title + '?', text: kinds[kind].text + ' ' + who, action: 'Собирать' }
  }
  if (wider(Object.keys(levels), before[kind], changes[kind])) {
    return { title: 'Показать ' + title + (changes[kind] === 'public' ? ' всем?' : ' друзьям?'), text: kinds[kind].text + ' Уже собранное тоже станет видно.', action: 'Показать' }
  }
  return null
}

async function save(changes) {
  const next = question(changes)
  if (next && !await confirm.value.ask(next)) return
  // The answer holds the saved settings, so the page changes before the lists are read again.
  await perform(async () => {
    const settings = await $fetch('/auth/profile', { method: 'POST', body: changes, retry: 0 })
    profile.value = { ...profile.value, settings }
  }, 'Сохранено.', false)
  refreshProfile()
}

async function clear() {
  if (!await confirm.value.ask({ title: 'Удалить всю активность?', text: 'Последние треки, статистика и время в сети удалятся с сервера. Вернуть их не получится. Включённые пункты продолжат собираться.', action: 'Удалить' })) return
  await perform(() => $fetch('/auth/profile/data/all', { method: 'DELETE', retry: 0 }), 'Активность удалена.')
}

async function link(provider) {
  const { url } = await $fetch('/auth/' + provider + '/link', { method: 'POST', retry: 0 })
  window.location.assign(url)
}

const remove = (path, success) => perform(() => $fetch('/auth/' + path, { method: 'DELETE', retry: 0 }), success)

const makePrimary = id => perform(() => $fetch('/auth/accounts/' + id + '/primary', { method: 'POST' }), 'Основной аккаунт обновлён.')
async function unlink(account) {
  if (!await confirm.value.ask({ title: 'Отвязать ' + account.name + '?', text: 'Этот аккаунт больше не будет открывать твой профиль.' + (account.provider === 'yandex' ? ' Приложение mashiro перестанет отправлять активность.' : ''), action: 'Отвязать' })) return
  await remove('accounts/' + account.id, 'Аккаунт отвязан.')
}

async function logout() {
  await perform(() => $fetch('/auth/logout', { method: 'POST' }))
  if (!data.value?.user) {
    forgetProfile()
    await navigateTo('/')
  }
}

const tabs = {
  page: { title: 'Страница', icon: 'tabler:user-circle' },
  privacy: { title: 'Приватность', icon: 'tabler:lock' },
  login: { title: 'Вход', icon: 'tabler:key' },
  devices: { title: 'Устройства', icon: 'tabler:devices' },
}
// The server never sees the hash, so it counts only after the page has started.
const started = ref(false)
onMounted(() => { started.value = true })
const tab = computed(() => {
  const id = started.value ? route.hash.slice(1) : ''
  if (Object.hasOwn(tabs, id)) return id
  return route.query.connect === 'app' ? 'devices' : route.query.link ? 'login' : 'page'
})
const ready = computed(() => data.value && (tab.value === 'login' || profile.value))

// A message about success leaves by itself; a problem waits to be read.
let timer
watch(message, value => {
  clearTimeout(timer)
  if (value && value.length < 32) timer = setTimeout(() => { message.value = '' }, 2800)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <main class="settings-page pb-24">
    <div class="container-site">
      <PageHero title="Настройки">
        <NuxtLink v-if="data && !data.user" :to="route.query.connect === 'app' ? '/?login=theme&connect=app' : '/?login=theme'" class="pill-white">Войти на сайте</NuxtLink>
        <template v-else-if="data?.user">
          <NuxtLink to="/profile" class="pill-quiet">Моя страница</NuxtLink>
          <button class="pill-quiet" :disabled="busy" @click="logout">Выйти</button>
        </template>
      </PageHero>
      <p v-if="error" role="alert">Не удалось загрузить настройки. <button class="text-accent" @click="refresh()">Повторить</button></p>
      <p v-else-if="data && !data.user" class="text-muted">Войди в аккаунт, чтобы изменить настройки.</p>
      <div v-else class="grid items-start gap-7 md:grid-cols-[200px_minmax(0,1fr)] md:gap-12">
        <nav class="settings-menu" aria-label="Разделы настроек" :style="{ '--index': Object.keys(tabs).indexOf(tab) }">
          <button v-for="(item, id) in tabs" :key="id" :aria-current="tab === id ? 'page' : undefined"
            @click="navigateTo({ hash: '#' + id }, { replace: true })">
            <Icon :name="item.icon" size="20" /> {{ item.title }}
          </button>
        </nav>
        <Transition name="swap" mode="out-in">
          <div v-if="!ready" key="loading" role="status" aria-label="Загружаем настройки">
            <p v-if="profileError">Не удалось загрузить профиль. <button class="text-accent" @click="refreshProfile()">Повторить</button></p>
            <template v-else><div class="skeleton h-6 w-44" /><div class="skeleton mt-4 h-52 !rounded-[20px]" /><div class="skeleton mt-4 h-20 !rounded-[20px]" /></template>
          </div>
          <div v-else :key="tab" class="min-w-0">
            <PublicProfile v-if="tab === 'page'" :key="profile.settings.handle" :settings="profile.settings" :busy="busy" @save="save" />
            <ActivitySettings v-else-if="tab === 'privacy'" :settings="profile.settings" :apps="profile.apps" :busy="busy" @save="save" @clear="clear"
              @disconnect="id => remove('profile/apps/' + id, 'Приложение отключено.')" />
            <template v-else-if="tab === 'login'">
              <LinkedAccounts :accounts="data.accounts" :providers="data.providers" :primary-id="data.user.primaryId" :busy="busy" :last-method="lastMethod"
                @primary="makePrimary" @unlink="unlink" @link="provider => perform(() => link(provider))" />
              <ProfilePasskeys :passkeys="data.passkeys" :busy="busy" :last-method="lastMethod"
                @register="perform(() => usePasskey('register'), 'Ключ доступа добавлен.')"
                @remove="id => remove('passkeys/' + id, 'Ключ удалён.')" />
            </template>
            <template v-else>
              <AppConnection :apps="profile.apps" :busy="busy" :refresh="refreshProfile"
                @disconnect="id => remove('profile/apps/' + id, 'Приложение отвязано.')" />
              <ProfileSessions :sessions="data.sessions" :busy="busy" @revoke="id => remove('sessions/' + id, 'Сессия завершена.')" />
            </template>
          </div>
        </Transition>
      </div>
    </div>
    <Transition name="toast">
      <p v-if="message" role="status" class="notice">
        <span>{{ message }}</span>
        <button aria-label="Закрыть" @click="message = ''"><Icon name="tabler:x" size="18" /></button>
      </p>
    </Transition>
    <ConfirmDialog ref="confirm" />
  </main>
</template>

<style src="../components/profile/profile.css"></style>
