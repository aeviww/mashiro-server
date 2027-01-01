<script setup>
import { downloadTheme, imageSlots, imageUrl, scenes } from '~/lib/theme/file'
useHead({ title: 'Админка · mashiro', meta: [{ name: 'robots', content: 'noindex' }] })
const tabs = { pending: 'Ждут проверки', approved: 'Опубликованы', rejected: 'Отклонены' }
const status = ref('pending')
const { data, error, status: loading, refresh } = useFetch('/auth/admin/themes', { query: { status }, server: false, lazy: true, retry: 0 })
const opened = ref(null)
const bundle = ref(null)
const note = ref('')
const busy = ref(false)
const problem = ref('')
const removing = ref(false)
const reasons = ['Плохо читается текст', 'Чужая картинка или логотип', 'Неподходящее содержание', 'Почти копия другой темы']
const theme = computed(() => data.value?.themes.find(item => item.id === opened.value))
const images = computed(() => Object.entries(bundle.value?.images ?? {}).filter(([, value]) => value))
const scene = computed(() => bundle.value?.design?.effects?.scene)

async function open(id) {
  const same = opened.value === id
  opened.value = same ? null : id
  bundle.value = null
  note.value = ''
  problem.value = ''
  removing.value = false
  if (same || !data.value.themes.find(item => item.id === id)?.bundleHash) return
  const loaded = await $fetch('/auth/admin/themes/' + id + '/bundle', { retry: 0 }).catch(() => null)
  if (opened.value !== id) return
  bundle.value = loaded
  if (!loaded) problem.value = 'Картинки темы не загрузились. Не решай, пока не увидишь их.'
}
async function act(method, body) {
  busy.value = true
  problem.value = ''
  try {
    await $fetch('/auth/admin/themes/' + opened.value, { method, body, retry: 0 })
    opened.value = null
    await Promise.all([refresh(), refreshNuxtData('theme-list')])
  } catch { problem.value = 'Не получилось сохранить решение. Попробуй ещё раз.' }
  finally { busy.value = false }
}
watch(status, () => { opened.value = null })
usePolling(() => { if (!opened.value) refresh() }, 60000)
</script>

<template>
  <main class="pb-24">
    <div class="container-site">
      <PageHero v-if="[401, 404].includes(error?.statusCode)" title="Страница не найдена">
        <NuxtLink to="/" class="pill-quiet">На главную</NuxtLink>
      </PageHero>
      <template v-else>
        <PageHero title="Админка" lead="Темы попадают в каталог только после твоего решения." />
        <div class="tabs mb-6" role="group" aria-label="Состояние тем">
          <button v-for="(title, key) in tabs" :key="key" class="tab" :aria-pressed="status === key" @click="status = key">
            {{ title }} <span v-if="data?.counts[key]" class="tabular-nums text-muted">{{ data.counts[key] }}</span>
          </button>
        </div>
        <p v-if="error" class="text-muted">Список не загрузился. <button class="text-accent" @click="refresh()">Повторить</button></p>
        <div v-else-if="!data" class="space-y-3"><div v-for="i in 3" :key="i" class="skeleton h-22" /></div>
        <p v-else-if="!data.themes.length && loading !== 'pending'" class="rounded-3xl bg-panel p-8 text-muted">
          {{ status === 'pending' ? 'Всё проверено. Новые темы появятся здесь сами.' : 'Здесь пока пусто.' }}
        </p>
        <TransitionGroup v-else tag="ul" name="list" class="relative space-y-3">
          <li v-for="item in data.themes" :key="item.id" class="w-full overflow-hidden rounded-3xl bg-panel">
            <button class="flex w-full items-center gap-4 p-4 text-left hover:bg-control" :aria-expanded="opened === item.id" @click="open(item.id)">
              <ThemeSwatch :palette="item.palette" :accent="item.accent" class="size-14 rounded-xl" />
              <span class="min-w-0 flex-1">
                <b class="block truncate text-lg tracking-tight">{{ item.name }}</b>
                <span class="block truncate text-sm text-muted">{{ item.author }} · {{ item.published ? 'опубликовано тем: ' + item.published : 'первая тема' }}</span>
              </span>
              <time v-if="item.sentAt" class="hidden text-sm text-muted sm:block">{{ ago(item.sentAt) }}</time>
              <Icon name="tabler:chevron-down" size="20" class="shrink-0 text-muted transition-transform" :class="{ 'rotate-180': opened === item.id }" />
            </button>
            <div v-if="opened === item.id && theme" class="grid gap-7 border-t border-white/10 p-4 sm:p-6 lg:grid-cols-[1.4fr_1fr]">
              <div class="min-w-0 space-y-4">
                <div class="overflow-hidden rounded-2xl"><ThemeScreen :palette="theme.palette" :accent="theme.accent" :player-height="theme.playerHeight" /></div>
                <div v-if="images.length" class="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <figure v-for="[slot, value] in images" :key="slot">
                    <img :src="imageUrl(value)" :alt="imageSlots[slot]" class="h-28 w-full rounded-xl bg-control object-contain">
                    <figcaption class="mt-1 text-xs text-muted">{{ imageSlots[slot] }}</figcaption>
                  </figure>
                </div>
                <p v-else-if="theme.bundleHash && !bundle && !problem" class="text-sm text-muted">Загружаем картинки…</p>
              </div>
              <div class="min-w-0 space-y-5">
                <div class="space-y-2 wrap-anywhere">
                  <p>{{ theme.description }}</p>
                  <p v-if="theme.bio" class="text-sm text-muted">Об авторе: {{ theme.bio }}</p>
                  <p v-if="scene && scene !== 'none'" class="text-sm text-muted">Эффект: {{ scenes[scene] ?? scene }}</p>
                  <p v-if="theme.note" class="text-sm text-muted">Прошлый комментарий: {{ theme.note }}</p>
                </div>
                <button class="flex items-center gap-2 text-sm font-semibold text-accent" @click="downloadTheme({ ...theme, design: bundle?.design ?? {}, images: bundle?.images ?? {} })">
                  <Icon name="tabler:download" size="17" /> Скачать и примерить в приложении
                </button>
                <label class="block text-sm">Комментарий автору
                  <textarea v-model="note" maxlength="300" rows="3" class="mt-2 block w-full rounded-xl bg-page p-3" placeholder="Обязателен, если отклоняешь" />
                </label>
                <div class="flex flex-wrap gap-2">
                  <button v-for="reason in reasons" :key="reason" class="rounded-full bg-control px-3 py-1.5 text-xs text-zinc-300 hover:bg-hover" @click="note = reason">{{ reason }}</button>
                </div>
                <p v-if="problem" role="alert" class="text-sm text-rose-300">{{ problem }}</p>
                <div class="flex flex-wrap gap-3">
                  <button v-if="theme.status !== 'approved'" class="pill-white" :disabled="busy || (theme.bundleHash && !bundle)" @click="act('POST', { status: 'approved' })">
                    <Icon name="tabler:check" size="19" /> Опубликовать
                  </button>
                  <button v-if="theme.status !== 'rejected'" class="pill-quiet" :disabled="busy || !note.trim()" @click="act('POST', { status: 'rejected', note })">
                    {{ theme.status === 'approved' ? 'Снять с публикации' : 'Отклонить' }}
                  </button>
                  <button v-if="!removing" class="pill-quiet" :disabled="busy" @click="removing = true"><Icon name="tabler:trash" size="17" /> Удалить</button>
                  <button v-else class="pill-quiet text-rose-300!" :disabled="busy" @click="act('DELETE')">Точно удалить навсегда</button>
                </div>
              </div>
            </div>
          </li>
        </TransitionGroup>
      </template>
    </div>
  </main>
</template>
