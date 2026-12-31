<script setup>
import { date } from './format.js'

const props = defineProps({ settings: { type: Object, required: true }, apps: { type: Array, required: true }, busy: Boolean })
const emit = defineEmits(['save', 'clear', 'disconnect'])
const collecting = computed(() => Object.keys(kinds).some(kind => props.settings[kind] !== 'off'))
// A wide level does nothing inside a closed profile. Say it instead of leaving people to guess.
const order = Object.keys(levels)
const cap = computed(() => ({ private: 'me', friends: 'friends', public: 'public' })[props.settings.visibility])
const capped = computed(() => Object.keys(kinds).some(kind => order.indexOf(props.settings[kind]) > order.indexOf(cap.value)))
</script>

<template>
  <section>
    <h2>Кто может открыть страницу</h2>
    <div class="card" role="group" aria-label="Доступ к странице">
      <button v-for="(item, key) in visibilities" :key="key" type="button" class="row choice" :aria-pressed="settings.visibility === key" :disabled="busy"
        @click="settings.visibility !== key && emit('save', { visibility: key })">
        <Icon :name="item.icon" size="22" class="glyph" />
        <span class="flex-1">{{ item.title }}<small>{{ item.text }}</small></span>
        <span class="mark" aria-hidden="true"><Icon name="tabler:check" size="15" /></span>
      </button>
    </div>
  </section>

  <section>
    <h2>Что собирать и кому показывать</h2>
    <p class="hint">Приложение ещё раз спросит разрешение, прежде чем что-то отправить. Если выключить пункт, его данные удалятся.</p>
    <Transition name="reveal"><div v-if="collecting && !apps.length" class="reveal"><div>
      <div class="ask">
        <span class="min-w-60 flex-1"><b>Осталось разрешить отправку в mashiro</b><small>Сайт не может включить её сам. Подтверди в приложении.</small></span>
        <NuxtLink to="/settings?connect=app#devices" class="pill-white !py-2.5 text-sm">Связать приложение</NuxtLink>
      </div>
    </div></div></Transition>
    <div class="card">
      <div v-for="(item, kind) in kinds" :key="kind" class="row flex-wrap">
        <Icon :name="item.icon" size="22" class="glyph" />
        <span class="min-w-52 flex-1">{{ item.title }}<small>{{ item.text }}</small></span>
        <SegmentedControl :options="levels" :value="settings[kind]" :label="item.title" :disabled="busy" class="w-full sm:w-78"
          @choose="level => emit('save', { [kind]: level })" />
      </div>
    </div>
    <p v-if="capped" class="hint mt-3">{{ settings.visibility === 'private' ? 'Пока страница приватная, всё это видишь только ты.' : 'Пока страница открыта только друзьям, остальные этого не видят.' }}</p>
  </section>

  <section>
    <h2>Подключённые приложения</h2>
    <div class="card">
      <p v-if="!apps.length" class="row text-muted">Ни одно приложение не отправляет активность.</p>
      <div v-for="app in apps" :key="app.id" class="row">
        <Icon name="tabler:device-desktop" size="22" class="glyph" />
        <span class="flex-1">mashiro, {{ app.device }}<small>Подключено {{ date(app.createdAt) }}. Последняя отправка {{ ago(app.usedAt) }}.</small></span>
        <button class="action" :disabled="busy" @click="emit('disconnect', app.id)">Отключить</button>
      </div>
      <div class="row">
        <Icon name="tabler:trash" size="22" class="glyph" />
        <span class="flex-1">Собранная активность<small>Треки, статистика и время в сети.</small></span>
        <button class="action" :disabled="busy" @click="emit('clear')">Удалить всё</button>
      </div>
    </div>
  </section>
</template>
