<script setup>
import SignInArtwork from "./SignInArtwork.vue"

const choices = [
  { id: 'yandex', label: 'Яндекс', icon: 'fa6-brands:yandex' },
  { id: 'discord', label: 'Discord', icon: 'fa6-brands:discord' },
]
const props = defineProps({
  data: Object,
  error: [Object, Error],
  refresh: { type: Function, required: true },
})

const dialog = ref()
const route = useRoute()
const { message, busy, code, desktopLink, pairingAccount, desktopAvailable, desktopSite, desktopSignInUrl, offerLink, linked, login, reset, clearOffer } = useSignIn({
  refresh: () => props.refresh(),
  close: () => dialog.value.close(),
})

function open() {
  if (!dialog.value.open) dialog.value.showModal()
}

function closed() {
  clearOffer()
  if (route.query.connect === 'app' || route.query.login === 'app') {
    const query = { ...route.query }
    delete query.connect
    if (query.login === 'app') delete query.login
    navigateTo({ query, hash: route.hash }, { replace: true })
  }
}

defineExpose({ open })

onMounted(() => {
  watch(() => route.query.login, mode => {
    if (mode === 'theme' && !props.data?.user) open()
    if (mode === 'app' && !props.data?.user) {
      open()
      login('desktop')
    }
    if (mode === 'failed') {
      message.value = 'Не удалось войти. Попробуй ещё раз.'
      open()
      navigateTo('/', { replace: true })
    }
  }, { immediate: true })
  watch([() => route.query.connect, () => props.data], ([connect, session]) => {
    if (connect !== 'app' || !session) return
    if (session.user) offerLink.value = true
    open()
  }, { immediate: true })
})
</script>

<template>
  <dialog ref="dialog" class="sign-in" aria-labelledby="account-title" @close="closed" @click.self="dialog.close()">
    <div class="sign-in-layout">
      <SignInArtwork />

      <div class="sign-in-form">
        <button type="button" class="sign-in-close" aria-label="Закрыть" @click="dialog.close()">
          <Icon name="tabler:x" size="21" />
        </button>
        <h2 id="account-title">{{ offerLink ? 'Привязка приложения' : code ? 'Подтверди вход' : 'Вход в mashiro' }}</h2>
        <p v-if="message && !linked" role="alert" class="sign-in-error">{{ message }}</p>
        <template v-if="error">
          <p class="sign-in-description">Сервис входа пока недоступен.</p>
          <button type="button" class="sign-in-primary" @click="refresh()">Повторить</button>
        </template>
        <p v-else-if="!data" class="sign-in-description" role="status">Проверяем вход…</p>
        <template v-else-if="code">
          <p v-if="pairingAccount" class="sign-in-description">
            Свяжите устройство с профилем <b>@{{ pairingAccount.handle }}</b>. Сверьте профиль и код в mashiro.
          </p>
          <p v-else class="sign-in-description">Откройте mashiro, сверьте код и подтвердите вход.</p>
          <div class="sign-in-code" role="status" aria-label="Код подтверждения">
            <code>{{ code }}</code>
          </div>
          <p class="sign-in-note">Код действует 2 минуты. Не передавайте его другим людям.</p>
          <a class="sign-in-primary" :href="desktopLink">
            <Icon name="tabler:device-desktop" size="21" aria-hidden="true" />
            Открыть mashiro
            <Icon class="ml-auto" name="tabler:arrow-up-right" size="18" aria-hidden="true" />
          </a>
          <button type="button" class="sign-in-cancel" @click="reset">Отменить</button>
        </template>
        <p v-else-if="busy" class="sign-in-description" role="status">Ждём подтверждения…</p>
        <template v-else-if="offerLink && data.user">
          <p v-if="linked" class="sign-in-description" role="status">Приложение привязано.</p>
          <template v-else>
            <p class="sign-in-description">Начните привязку в настройках mashiro. Затем подтвердите её здесь для профиля {{ data.user.name }}.</p>
            <p class="sign-in-note">Это устройство сможет подтверждать вход на сайт. Токен Яндекс Музыки останется в приложении.</p>
          </template>
          <button v-if="!linked && desktopAvailable" type="button" class="sign-in-primary" @click="login('link')">
            <Icon name="tabler:device-desktop" size="21" aria-hidden="true" />
            Привязать приложение
          </button>
          <a v-else-if="!linked" :href="desktopSite + '/?connect=app'" class="sign-in-primary">Открыть страницу привязки</a>
          <NuxtLink class="sign-in-option" to="/profile" @click="dialog.close()">{{ linked ? 'Мой профиль' : 'Перейти в профиль' }}</NuxtLink>
        </template>
        <template v-else>
          <template v-if="route.query.connect === 'app'">
            <p class="sign-in-description">Сначала войдите на сайт. Затем свяжите этот профиль с приложением.</p>
          </template>
          <template v-else-if="desktopAvailable">
            <p class="sign-in-description">Если устройство уже привязано, подтвердите вход в mashiro.</p>
            <button type="button" class="sign-in-primary" @click="login('desktop')">
              <Icon name="tabler:device-desktop" size="21" />
              Через приложение
              <Icon class="ml-auto" name="tabler:arrow-up-right" size="18" />
            </button>
          </template>
          <template v-else>
            <p class="sign-in-description">Приложение подтверждает вход на {{ desktopSite }}. Открой сайт там или выбери другой способ.</p>
            <a class="sign-in-primary" :href="desktopSignInUrl" target="_blank" rel="noopener">
              <Icon name="tabler:device-desktop" size="21" />
              Открыть и войти через приложение
              <Icon class="ml-auto shrink-0" name="tabler:arrow-up-right" size="18" />
            </a>
          </template>

          <p class="sign-in-divider">{{ desktopAvailable ? 'Другие способы входа' : 'Вход на этом адресе' }}</p>
          <div class="sign-in-providers">
            <template v-for="choice in choices" :key="choice.id">
              <a v-if="data.providers.includes(choice.id)" class="sign-in-option"
                :href="'/auth/' + choice.id + '/login' + (route.query.connect === 'app' ? '?connect=app' : '')">
                <Icon :name="choice.icon" size="20" /> {{ choice.label }}
              </a>
              <button v-else type="button" class="sign-in-option" :title="choice.label + ' пока недоступен'" disabled>
                <Icon :name="choice.icon" size="20" /> {{ choice.label }}
              </button>
            </template>
            <button type="button" class="sign-in-option sign-in-passkey" @click="login('passkey')">
              <Icon name="tabler:fingerprint" size="20" /> Ключ доступа
            </button>
          </div>
          <p class="sign-in-legal">
            Продолжая, Вы принимаете <a href="/terms">пользовательское соглашение</a>.
            <a href="/privacy">Политика конфиденциальности</a>
          </p>
        </template>
      </div>
    </div>
  </dialog>
</template>

<style src="./sign-in.css"></style>
