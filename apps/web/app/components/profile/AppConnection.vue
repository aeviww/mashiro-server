<script setup>
import { date } from './format.js'

const props = defineProps({ apps: { type: Array, required: true }, busy: Boolean, refresh: { type: Function, required: true } })
defineEmits(['disconnect'])
const { message, busy: connecting, code, desktopLink, pairingAccount, desktopAvailable, desktopSite, login, reset, linked } = useSignIn({
  refresh: () => props.refresh(),
})
</script>

<template>
  <section>
    <h2>Подключённые приложения</h2>
    <p class="hint">Начните привязку в настройках mashiro, затем подтвердите её на этой странице. Привязанное устройство сможет подтверждать вход на сайт. Токен Яндекс Музыки не передаётся.</p>
    <div class="card">
      <p v-if="!apps.length" class="row text-muted">Приложение пока не привязано.</p>
      <div v-for="app in apps" :key="app.id" class="row">
        <Icon name="tabler:device-desktop" size="22" class="glyph" />
        <span class="flex-1">mashiro, {{ app.device }}<small>Подключено {{ date(app.createdAt) }}. {{ app.canSignIn ? 'Вход на сайт доступен.' : 'Для входа через приложение нужна новая привязка.' }}</small></span>
        <button type="button" class="action" :disabled="busy || connecting" @click="$emit('disconnect', app.id)">Отвязать</button>
      </div>
    </div>
    <div class="mt-4 flex flex-wrap items-center gap-3">
      <template v-if="code">
        <p>Сверьте профиль <b v-if="pairingAccount">@{{ pairingAccount.handle }}</b> и код <code class="font-bold text-accent">{{ code }}</code> в приложении.</p>
        <a :href="desktopLink" class="pill-white">Открыть mashiro</a>
        <button type="button" class="pill-quiet" @click="reset">Отменить</button>
      </template>
      <p v-else-if="connecting" role="status">Готовим код…</p>
      <button v-else-if="desktopAvailable && !linked" type="button" class="pill-white" :disabled="busy" @click="login('link')">Связать приложение и сайт</button>
      <a v-else-if="!linked" :href="desktopSite + '/settings?connect=app#devices'" class="pill-quiet">Открыть страницу привязки</a>
    </div>
    <p v-if="message" class="hint mt-3" role="status">{{ message }}</p>
  </section>
</template>
