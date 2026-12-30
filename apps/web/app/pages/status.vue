<script setup>
useHead({ title: 'Статус сервисов · mashiro' })
const { local, testing, test } = useServiceTest()
const period = ref('24h')
const { data, error, refresh, status } = await useFetch('/api/status', { query: { period }, retry: 0 })
const details = {
  auth: ['Вход в аккаунт','user-circle','Проверяем доступ к таблице сессий в PostgreSQL.','Может не работать вход на сайт и подтверждение через клиент.'],
  themes: ['Каталог тем','palette','Проверяем, что каталог отдаёт темы с названиями и палитрами.','Скачивание тем может быть недоступно. Установленные темы останутся в клиенте.'],
  share: ['Обмен треками','music-share','Записываем, читаем и удаляем тестовый файл в хранилище.','Публикация новых треков по ссылке может не работать.'],
  addons: ['Дополнения','puzzle','Проверяем ответ каталога и структуру дополнений.','Новые дополнения могут не загружаться.'],
}
const formatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow' })
const format = ms => formatter.format(ms)
const kind = ms => ms == null ? 'unknown' : ms < 0 ? 'down' : ms >= 1200 ? 'slow' : 'ok'
const labels = { ok:'Работает', slow:'Медленно', down:'Сбой', unknown:'Нет данных' }
const overall = computed(() => {
  if (error.value || !data.value?.checks?.length) return 'unknown'
  const states = data.value.checks.map(s => kind(s.last))
  return ['down','slow','unknown','ok'].find(s => states.includes(s))
})
const titles = { ok:'Все проверки пройдены', slow:'Есть задержки', down:'Есть сбои', unknown:'Нет свежих данных' }
const selected = ref(null)
const opened = ref('')
const showReport = ref(false)
const copied = ref(false)
function deviceLabel(s) {
  const ms = local.value?.[s.name]
  if (ms == null) return ''
  if (ms < 0) return s.last > 0 ? 'Сервер отвечает, но с устройства нет доступа' : 'Нет ответа с устройства'
  return 'С устройства · ' + ms + ' мс'
}
const summary = computed(() => ['mashiro · ' + titles[overall.value],data.value?.at && format(data.value.at) + ' МСК',
  ...(data.value?.checks || []).map(s => details[s.name][0] + ' — ' + labels[kind(s.last)] + (s.last > 0 ? ' · ' + s.last + ' мс' : '') + (local.value ? ' / ' + deviceLabel(s) : ''))].filter(Boolean).join('\n'))
async function copyReport() {
  try {
    await navigator.clipboard.writeText(summary.value)
    copied.value = true
    setTimeout(() => { copied.value = false },2500)
  } catch { showReport.value = true }
}
function bucket(bin, i) {
  const from = data.value.start + i * data.value.interval
  return format(from) + ' – ' + format(from + data.value.interval) + ' МСК · ' +
    (bin.n ? 'Проверок ' + bin.n + ' · Сбоев ' + bin.failed + ' · Задержек ' + bin.slow : 'Нет измерений')
}
let timer
function update() {
  if (!document.hidden && status.value !== 'pending') refresh()
}
onMounted(() => {
  timer = setInterval(update, 60000)
  document.addEventListener('visibilitychange', update)
})
onUnmounted(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', update)
})
watch(period, () => { selected.value = null })
</script>

<template>
  <main class="container-site py-6 sm:py-12">
    <div class="mx-auto max-w-[920px]">
      <div class="mb-7 flex flex-wrap items-center justify-between gap-4">
        <h1 class="text-4xl font-extrabold tracking-tight sm:text-5xl">Статус сервисов</h1>
        <button class="flex items-center gap-2 text-sm text-muted hover:text-accent" @click="copyReport">
          <Icon :name="copied ? 'tabler:check' : 'tabler:copy'" size="17"/>{{ copied ? 'Скопировано' : 'Скопировать отчёт' }}
        </button>
      </div>
      <pre v-if="showReport" class="mb-4 whitespace-pre-wrap rounded-xl bg-control p-4 text-sm">{{ summary }}</pre>
      <section class="summary flex items-center gap-4 rounded-3xl px-5 py-6 sm:px-7" :class="overall" aria-live="polite">
        <div class="signal grid size-12 shrink-0 place-items-center rounded-full">
          <Icon :name="overall === 'ok' ? 'tabler:check' : overall === 'unknown' ? 'tabler:clock' : 'tabler:alert-triangle'" size="26"/>
        </div>
        <div>
          <h2 class="text-lg font-extrabold leading-tight sm:text-2xl">{{ titles[overall] }}</h2>
          <p class="mt-1 text-xs text-zinc-300 sm:text-sm">{{ data?.at ? format(data.at) + ' МСК' : 'Ожидаем первую проверку' }} · раз в минуту</p>
        </div>
        <button class="ml-auto grid size-10 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20" :disabled="status === 'pending'" title="Обновить данные" aria-label="Обновить данные" @click="refresh()">
          <Icon name="tabler:refresh" :class="{ 'motion-safe:animate-spin': status === 'pending' }" size="19"/>
        </button>
      </section>
      <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <button class="flex items-center gap-2 rounded-full bg-control px-4 py-2 font-semibold hover:bg-hover" :disabled="testing" @click="test">
          <Icon name="tabler:device-mobile-check" size="18"/>{{ testing ? 'Проверяем…' : local ? 'Проверить ещё раз' : 'Проверить с устройства' }}
        </button>
        <span v-if="local" class="text-muted" role="status">Доступно {{ Object.values(local).filter(v => v > 0).length }} из 4 публичных маршрутов</span>
      </div>
      <p v-if="error" class="mt-4 text-muted">Не удалось обновить отчёт. Попробуйте ещё раз.</p>
      <template v-else-if="data">
        <div class="mb-2 mt-9 flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-xl font-bold">Проверки</h2>
          <div class="flex gap-1 rounded-full bg-panel p-1">
            <button v-for="(label,key) in { '24h':'24 часа','7d':'7 дней' }" :key="key" class="rounded-full px-4 py-2 text-sm font-bold text-muted aria-pressed:bg-control aria-pressed:text-white" :aria-pressed="period === key" @click="period = key">{{ label }}</button>
          </div>
        </div>
        <section v-for="s in data.checks" :key="s.name" class="border-b border-white/10 py-5">
          <button class="flex w-full items-center gap-2 text-left sm:gap-3" :aria-expanded="opened === s.name" @click="opened = opened === s.name ? '' : s.name">
            <Icon :name="'tabler:' + details[s.name][1]" class="hidden text-muted sm:block" size="21"/>
            <span class="font-bold sm:text-lg">{{ details[s.name][0] }}</span>
            <Icon :name="opened === s.name ? 'tabler:chevron-up' : 'tabler:chevron-down'" class="text-muted"/>
            <span v-if="s.last > 0" class="ml-auto text-xs text-muted tabular-nums sm:text-sm">{{ s.last }} мс</span>
            <span class="state text-xs font-bold sm:text-sm" :class="[kind(s.last), {'ml-auto': !(s.last > 0)}]">{{ labels[kind(s.last)] }}</span>
          </button>
          <p v-if="local" class="mt-2 text-sm" :class="local[s.name] < 0 ? 'text-rose-200' : 'text-muted'">{{ deviceLabel(s) }}</p>
          <p v-if="opened === s.name" class="mt-2 text-sm text-muted">{{ details[s.name][2] }}</p>
          <p v-if="s.last < 0" class="mt-2 text-sm text-rose-200">{{ details[s.name][3] }}</p>
          <div class="my-2 flex" @mouseleave="selected = null">
            <button v-for="(b,i) in s.bins" :key="i" class="bar" :class="!b.n ? 'unknown' : b.failed ? 'down' : b.slow ? 'slow' : 'ok'"
              :aria-label="bucket(b,i)" :tabindex="b.n ? 0 : -1"
              @focus="selected = [s.name, i]" @mouseenter="selected = [s.name, i]" @click="selected = [s.name,i]" @blur="selected = null" />
          </div>
          <div class="flex justify-between gap-2 text-xs text-muted tabular-nums">
            <span v-if="selected?.[0] === s.name">{{ bucket(s.bins[selected[1]],selected[1]) }}</span>
            <template v-else>
              <span>{{ period === '24h' ? '24 часа назад' : '7 дней назад' }}</span>
              <span v-if="s.total">Успешно {{ s.passed }} из {{ s.total }}</span>
              <span>Сейчас</span>
            </template>
          </div>
        </section>
        <div class="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
          <span v-for="(name,key) in labels" :key="key" :class="[key,'legend']">{{ name }}</span>
        </div>
        <h2 class="mb-4 mt-10 text-2xl font-bold">История сбоев</h2>
        <p v-if="!data.incidents.length" class="text-muted">{{ data.at ? 'За время наблюдения сбоев не зафиксировано.' : 'Нет измерений за этот период.' }}</p>
        <article v-for="issue in data.incidents" :key="issue.name + issue.start" class="mb-3 rounded-2xl bg-panel p-5">
          <h3 class="font-bold">{{ details[issue.name][0] }} · {{ issue.end ? 'Восстановлено' : issue.active ? 'Сбой продолжается' : 'Наблюдение прервано' }}</h3>
          <p class="mt-1 text-sm text-muted">{{ format(issue.start) }} — {{ issue.end ? format(issue.end) : format(issue.last) }} МСК</p>
          <p v-if="issue.active" class="mt-2">{{ details[issue.name][3] }}</p>
        </article>
        <p class="mt-7 max-w-[78ch] text-sm leading-6 text-muted">Проверки выполняет сервер сайта. Серые интервалы означают отсутствие замеров. Ответ от 1,2 секунды отмечается как задержка. Кнопка «Проверить с устройства» запрашивает публичные страницы и API без авторизации. Результат виден только вам. Доступность Яндекс Музыки не измеряется.</p>
      </template>
    </div>
  </main>
</template>

<style scoped>
.ok { --tone:#6fdeb1 }
.slow { --tone:#ffd18d }
.down { --tone:#ff8b9b }
.unknown { --tone:#a9a3af }
.summary { color:var(--tone);background:linear-gradient(110deg,color-mix(in srgb,var(--tone) 15%,#131215),#1a181e) }
.signal { background:color-mix(in srgb,var(--tone) 13%,transparent);box-shadow:0 0 0 5px color-mix(in srgb,var(--tone) 5%,transparent) }
.state { color:var(--tone) }
.state::before,.legend::before { content:'';display:inline-block;width:7px;height:7px;border-radius:100%;margin-right:7px;background:var(--tone) }
.bar { flex:1;height:34px;padding:4px 1.5px }
.bar::after { content:'';display:block;width:100%;height:100%;border-radius:3px;background:var(--tone) }
.bar.unknown::after,.legend.unknown::before { background:#37343d }
.bar:hover::after,.bar:focus::after { outline:1px solid white }
@media(max-width:600px){ .bar {padding-inline:1px} }
</style>
