<script setup>
import { defaultAccent, themeFromHash, volumeModes, labels, hex, rgb, downloadTheme, parseTheme, themeText } from '~/lib/theme/file'
useHead({ title: 'Создать тему · mashiro' })
const draft = reactive({
  name: '', description: '', volumeDisplay: 'both', accent: defaultAccent,
  palette: { background: [25,14,22], surface: [40,22,33], raised: [64,34,52], hover: [87,48,71], text: [255,230,242] },
})
const bio = ref('')
const notice = ref('')
const pending = ref(false)
const file = ref()
const code = ref('')
const editing = ref(false)
const invalid = ref('')
function toggleEditor() {
  editing.value = !editing.value
  code.value = themeText(draft)
  invalid.value = ''
}
function applyCode(text) {
  try {
    Object.assign(draft, parseTheme(text))
    invalid.value = ''
  } catch (error) {
    invalid.value = error instanceof SyntaxError ? 'Проверьте синтаксис JSON.' : error.message
  }
}
const { data: session, status: sessionStatus, refresh: refreshSession } = useSession()
const canPublish = computed(() => sessionStatus.value === 'success' && Boolean(session.value?.user))
function checkSessionOnFocus() {
  if (!canPublish.value && sessionStatus.value !== 'pending') void refreshSession()
}
onMounted(() => window.addEventListener('focus', checkSessionOnFocus))
onUnmounted(() => window.removeEventListener('focus', checkSessionOnFocus))
onMounted(() => {
  if (!location.hash.startsWith('#theme=')) return
  try {
    const theme = themeFromHash(location.hash)
    if (!theme) throw new Error('Unreadable link')
    Object.assign(draft, theme)
    notice.value = 'Цвета перенесены из mashiro. Проверьте название и описание, затем опубликуйте тему.'
  } catch {
    notice.value = 'Не удалось прочитать тему из ссылки. Сохраните её в файл в приложении и загрузите сюда.'
  }
  history.replaceState(history.state, '', location.pathname)
})
async function load() {
  const selected = file.value.files[0]
  if (!selected) return
  try {
    if (selected.size > 16384) throw new Error('Файл должен быть меньше 16 КБ.')
    Object.assign(draft, parseTheme(await selected.text()))
    code.value = themeText(draft)
    invalid.value = ''
    notice.value = 'Загружен файл ' + selected.name
  } catch (error) {
    notice.value = error instanceof SyntaxError ? 'Проверьте синтаксис файла JSON.' : error.message
  } finally { file.value.value = '' }
}
async function publish() {
  if (!canPublish.value || pending.value || invalid.value) return
  pending.value = true
  notice.value = ''
  try {
    const { id } = await $fetch('/auth/themes/publish', {
      method: 'POST', body: { ...draft, bio: bio.value.trim() || undefined },
    })
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id)) throw new Error()
    await refreshNuxtData('theme-list')
    await navigateTo('/theme/' + id)
  } catch (error) {
    notice.value = ({
      401: 'Сессия истекла. Войдите снова, чтобы опубликовать тему.',
      400: 'Проверьте название и описание.',
      429: 'Можно опубликовать до 20 тем.',
    })[error.statusCode] || 'Не удалось опубликовать тему. Попробуйте ещё раз.'
    if (error.statusCode === 401) await refreshSession()
  } finally { pending.value = false }
}
</script>

<template>
  <main class="container-site py-8">
    <nav class="flex justify-between gap-2 text-muted">
      <NuxtLink class="inline-flex items-center gap-1 hover:text-accent" to="/theme"><Icon name="tabler:arrow-left" aria-hidden="true"/> Все темы</NuxtLink>
      <NuxtLink class="hover:text-accent" to="/theme/docs" target="_blank">Документация</NuxtLink>
    </nav>
    <h1 class="my-6 text-4xl font-bold tracking-tight">Создать тему</h1>
    <div class="grid items-start gap-8 lg:grid-cols-[1.55fr_1fr]">
      <ThemeGallery :palette="draft.palette" :accent="draft.accent" :initial="1"/>
      <form class="space-y-5" @submit.prevent="publish">
        <div class="flex flex-wrap gap-3">
          <input ref="file" type="file" accept=".json,application/json" hidden @change="load">
          <button type="button" class="rounded-full bg-control px-4 py-2 hover:bg-hover" @click="file.click()">Загрузить JSON</button>
          <button type="button" :disabled="!!invalid" class="text-accent disabled:opacity-60" @click="downloadTheme(draft)">Скачать JSON</button>
        </div>
        <p class="text-sm text-muted">Скачайте файл, измените цвета в HEX или RGB и загрузите его сюда.</p>
        <button type="button" class="text-sm font-bold text-accent" @click="toggleEditor">
          {{ editing ? (invalid ? 'Отменить правки JSON' : 'Вернуться к палитре') : 'Редактировать JSON' }}
        </button>
        <div v-if="editing">
          <textarea :value="code" aria-label="JSON темы" spellcheck="false" maxlength="16384" class="font-mono text-sm" rows="14"
            @input="code=$event.target.value; applyCode(code)"/>
          <p v-if="invalid" role="alert" class="mt-2 text-sm text-accent">{{ invalid }}</p>
        </div>
        <div v-show="!editing" class="space-y-5">
        <div class="grid grid-cols-3 gap-3">
          <label v-for="(label,key) in labels" :key="key" class="text-sm">
            <input type="color" class="block h-12 w-full cursor-pointer" :value="hex(draft.palette[key])" @input="draft.palette[key]=rgb($event.target.value)">
            {{ label }}
          </label>
          <label class="text-sm">
            <input type="color" class="block h-12 w-full cursor-pointer" :value="hex(draft.accent)" @input="draft.accent=rgb($event.target.value)">
            Акцент
          </label>
        </div>
        <fieldset>
          <legend class="mb-2">Громкость в плеере</legend>
          <div class="flex flex-wrap gap-2">
            <button v-for="(label,key) in volumeModes" :key="key" type="button"
              class="rounded-full bg-control px-4 py-2 text-sm aria-pressed:bg-accent aria-pressed:text-page"
              :aria-pressed="draft.volumeDisplay===key" @click="draft.volumeDisplay=key">{{ label }}</button>
          </div>
          <div class="mt-3 flex h-12 items-center justify-center gap-4 rounded-xl"
            :style="{ background: hex(draft.palette.surface), color: hex(draft.palette.text) }">
            <Icon name="tabler:volume" size="20"/>
            <span v-if="draft.volumeDisplay!=='percent'" class="h-1 w-32 rounded-full" :style="{background: hex(draft.palette.hover)}">
              <span class="relative block h-full w-[65%] rounded-full" :style="{background: hex(draft.accent)}">
                <span class="absolute right-0 top-1/2 size-3 -translate-y-1/2 rounded-full" :style="{background: hex(draft.accent)}"/>
              </span>
            </span>
            <span v-if="draft.volumeDisplay!=='slider'" class="font-bold">65%</span>
          </div>
        </fieldset>
        <label class="block">Название<input v-model.trim="draft.name" name="name" maxlength="24" required></label>
        <label class="block">Описание<input v-model.trim="draft.description" name="description" maxlength="120" required></label>
        </div>
        <label class="block">Об авторе <span class="text-sm text-muted">· по желанию</span>
          <textarea v-model="bio" name="bio" maxlength="180" rows="2" placeholder="Что рассказать о себе на странице темы?"/>
        </label>
        <p v-if="notice" role="status" class="text-sm">{{ notice }}</p>
        <template v-if="canPublish">
          <p class="text-sm text-muted">Автор публикации — {{ session.user.name }}</p>
          <button type="submit" class="w-full rounded-full bg-white py-3 font-bold text-page enabled:hover:bg-accent disabled:opacity-60"
            :disabled="pending || !!invalid || !draft.name.trim() || !draft.description.trim()">{{ pending ? 'Публикуем…' : 'Опубликовать' }}</button>
        </template>
        <p v-else-if="sessionStatus === 'idle' || sessionStatus === 'pending'" role="status" class="text-sm text-muted">Проверяем вход…</p>
        <div v-else-if="sessionStatus === 'error'" class="space-y-2 text-sm">
          <p class="text-muted">Не удалось проверить вход.</p>
          <button type="button" class="font-bold text-accent hover:underline" @click="refreshSession()">Повторить</button>
        </div>
        <div v-else class="space-y-2 text-sm">
          <p class="text-muted">Чтобы опубликовать тему, войдите в mashiro.</p>
          <a class="inline-flex min-h-11 items-center gap-2 rounded-full bg-control px-4 font-bold text-accent hover:bg-hover"
            href="/?login=theme" target="_blank" rel="noopener">
            Войти в mashiro <Icon name="tabler:arrow-up-right" size="18" aria-hidden="true"/>
          </a>
        </div>
      </form>
    </div>
  </main>
</template>

<style scoped>
input:not([type]), textarea { display:block; margin-top:6px; width:100%; background:var(--mashiro-panel); border-radius:12px; padding:12px 16px }
</style>
