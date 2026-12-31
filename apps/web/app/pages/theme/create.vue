<script setup>
import { imageSlots, scenes, readImage, editedDesign, imageUrl, defaultAccent, themeFromHash, volumeModes, labels, hex, rgb, downloadTheme, parseTheme, themeText } from '~/lib/theme/file'
useHead({ title: 'Создать тему · mashiro' })
const draft = reactive({
  design: {}, images: {},
  name: '', description: '', playerHeight: 78, volumeDisplay: 'both', accent: defaultAccent,
  palette: { background: [25,14,22], surface: [40,22,33], raised: [64,34,52], hover: [87,48,71], text: [255,230,242] },
})
const portable = computed(() => ({ ...draft, design: editedDesign(draft) }))
const effects = computed(() => draft.design.effects ?? {})
function changeEffect(key, value) {
  draft.design.effects = { ...effects.value, [key]: value }
}
async function pickImage(event, slot) {
  const file = event.target.files[0]
  if (!file) return
  try {
    const value = await readImage(file)
    const preview = new Image()
    preview.src = imageUrl(value)
    await preview.decode()
    if (Math.max(preview.width, preview.height) > 8192 || preview.width * preview.height > 16777216) {
      throw new Error('Слишком большое разрешение картинки.')
    }
    draft.images[slot] = value
    notice.value = ''
  } catch (error) { notice.value = error.message }
  finally { event.target.value = '' }
}
const sent = ref(null)
const bio = ref('')
const notice = ref('')
const pending = ref(false)
const file = ref()
const code = ref('')
const editing = ref(false)
const invalid = ref('')
function toggleEditor() {
  editing.value = !editing.value
  code.value = editing.value ? themeText(portable.value) : ''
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
onMounted(async () => {
  const hash = location.hash
  const token = hash.match(/^#draft=([\w-]{43})$/)?.[1]
  if (!token && !hash.startsWith('#theme=')) return
  history.replaceState(history.state, '', location.pathname)
  try {
    let theme
    if (token) {
      const response = await fetch('http://127.0.0.1:39761/theme-draft', {
        method: 'POST', body: token, credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) throw new Error()
      theme = parseTheme(await response.text())
    } else theme = themeFromHash(hash)
    if (!theme) throw new Error('Unreadable link')
    Object.assign(draft, theme)
    notice.value = 'Оформление перенесено из mashiro. Проверьте название и описание, затем опубликуйте тему.'
  } catch {
    notice.value = 'Не удалось прочитать тему из ссылки. Сохраните её в файл в приложении и загрузите сюда.'
  }
})
async function load() {
  const selected = file.value.files[0]
  if (!selected) return
  try {
    if (selected.size > 66 * 1024 * 1024) throw new Error('Файл должен быть меньше 66 МБ.')
    Object.assign(draft, parseTheme(await selected.text()))
    code.value = editing.value ? themeText(portable.value) : ''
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
    const { images, design, ...metadata } = portable.value
    if (Object.values(images).reduce((sum, v) => sum + atob(v).length, 0) > 8 * 1024 * 1024) {
      notice.value = 'Для публикации уменьшите общий размер картинок до 8 МБ. Скачать JSON можно без этого ограничения.'
      return
    }
    const { id, status } = await $fetch('/auth/themes/publish', {
      method: 'POST', body: { ...metadata, bundle: { design, images }, bio: bio.value.trim() || undefined },
    })
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id)) throw new Error()
    await refreshNuxtData(['theme-list', 'my-themes'])
    if (status === 'approved') return await navigateTo('/theme/' + id)
    sent.value = draft.name
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (error) {
    notice.value = ({
      401: 'Сессия истекла. Войдите снова, чтобы опубликовать тему.',
      400: 'Проверьте название и описание.',
      429: 'Можно опубликовать до 20 тем.',
      409: error.data?.name ? `Такая тема уже есть в каталоге: «${error.data.name}». Поменяйте цвета, чтобы получилась ваша.`
        : 'Такую тему уже прислал другой автор. Поменяйте цвета, чтобы получилась ваша.',
    })[error.statusCode] || 'Не удалось опубликовать тему. Попробуйте ещё раз.'
    if (error.statusCode === 401) await refreshSession()
  } finally { pending.value = false }
}
</script>

<template>
  <main class="pb-20">
    <div class="container-site">
    <PageHero v-if="sent" title="Тема отправлена на проверку" :lead="`«${sent}» появится в каталоге, когда её посмотрит модератор. Решение и комментарий будут на странице тем.`">
      <NuxtLink to="/theme" class="pill-white">К моим темам</NuxtLink>
      <button type="button" class="pill-quiet" @click="sent = null">Сделать ещё одну</button>
    </PageHero>
    <template v-else>
    <PageHero title="Создать тему" lead="Меняй цвета и сразу смотри, как они лягут на приложение."/>
    <nav class="mb-5 flex justify-between gap-2 text-sm text-muted">
      <NuxtLink class="inline-flex items-center gap-1 hover:text-accent" to="/theme"><Icon name="tabler:arrow-left" aria-hidden="true"/> Все темы</NuxtLink>
      <NuxtLink class="hover:text-accent" to="/theme/docs" target="_blank">Документация</NuxtLink>
    </nav>
    <div class="grid items-start gap-8 lg:grid-cols-[1.55fr_1fr]">
      <div class="lg:sticky lg:top-8"><ThemeGallery :palette="draft.palette" :accent="draft.accent" :player-height="draft.playerHeight"/></div>
      <form class="space-y-5 rounded-3xl bg-panel p-5 sm:p-7" @submit.prevent="publish">
        <div class="flex flex-wrap gap-3">
          <input ref="file" type="file" accept=".json,application/json" hidden @change="load">
          <button type="button" class="rounded-full bg-control px-4 py-2 hover:bg-hover" @click="file.click()">Загрузить JSON</button>
          <button type="button" :disabled="!!invalid" class="text-accent disabled:opacity-60" @click="downloadTheme(portable)">Скачать JSON</button>
        </div>
        <p class="text-sm text-muted">Файл темы содержит оформление и сами картинки. Их можно перенести на другой компьютер.</p>
        <button type="button" class="text-sm font-bold text-accent" @click="toggleEditor">
          {{ editing ? (invalid ? 'Отменить правки JSON' : 'Вернуться к палитре') : 'Редактировать JSON' }}
        </button>
        <div v-if="editing">
          <textarea :value="code" aria-label="JSON темы" spellcheck="false" maxlength="69206016" class="font-mono text-sm" rows="14"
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
          <legend class="mb-2">Картинки</legend>
          <p class="mb-3 text-sm text-muted">PNG, JPG, WebP или GIF. До 8 МБ на файл. Для публикации до 8 МБ суммарно.</p>
          <div class="grid grid-cols-3 gap-2">
            <div v-for="(label,slot) in imageSlots" :key="slot" class="relative">
              <label class="flex cursor-pointer flex-col items-center gap-2 rounded-xl bg-control p-2 text-sm hover:bg-hover focus-within:ring-2">
                <input type="file" class="sr-only" accept="image/png,image/jpeg,image/gif,image/webp" @change="pickImage($event,slot)">
                <img v-if="draft.images[slot]" :src="imageUrl(draft.images[slot])" class="h-14 w-full rounded-lg object-contain" alt="">
                <span v-else class="grid h-14 place-items-center text-muted"><Icon name="tabler:plus" size="21"/></span>
                {{ label }}
              </label>
              <button v-if="draft.images[slot]" type="button" class="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/80" :aria-label="'Убрать ' + label" @click="delete draft.images[slot]">×</button>
            </div>
          </div>
        </fieldset>
        <label v-if="draft.images.wallpaper" class="block">Видимость фона · {{ draft.design.wallpaper_opacity ?? 40 }}%
          <input type="range" min="0" max="100" class="mt-2 w-full" :value="draft.design.wallpaper_opacity ?? 40" @input="draft.design.wallpaper_opacity=+$event.target.value">
        </label>
        <fieldset>
          <legend class="mb-2">Эффекты в приложении</legend>
          <div class="flex flex-wrap gap-2">
            <button type="button" v-for="(label, key) in scenes" :key="key" class="rounded-full bg-control px-4 py-2 text-sm aria-pressed:bg-accent aria-pressed:text-page"
              :aria-pressed="(effects.scene ?? 'none') === key" @click="changeEffect('scene',key)">{{ label }}</button>
          </div>
          <div v-if="effects.scene && effects.scene !== 'none'" class="mt-4 space-y-3">
            <label v-for="[key,label,min,max,base] in [['speed','Скорость',10,200,100],['density','Плотность',0,100,55],['opacity','Видимость',0,100,75]]" :key="key" class="block text-sm">
              {{ label }} · {{ effects[key] ?? base }}%
              <input type="range" class="mt-1 w-full" :min="min" :max="max" :value="effects[key] ?? base" @input="changeEffect(key,+$event.target.value)">
            </label>
            <label v-for="(label,key) in {animate:'Анимация',panels:'Эффекты на панелях',marker:'Фигурный бегунок'}" :key="key" class="flex items-center gap-2 text-sm">
              <input type="checkbox" :checked="effects[key] ?? true" @change="changeEffect(key,$event.target.checked)">{{ label }}
            </label>
          </div>
        </fieldset>
        <label class="block">
          <span class="flex justify-between">Высота плеера <span class="tabular-nums">{{ draft.playerHeight }} px</span></span>
          <input v-model.number="draft.playerHeight" type="range" min="60" max="140" class="mt-3 w-full cursor-pointer accent-(--mashiro-accent)">
        </label>
        <fieldset>
          <legend class="mb-2">Громкость в плеере</legend>
          <div class="flex flex-wrap gap-2">
            <button v-for="(label,key) in volumeModes" :key="key" type="button"
              class="rounded-full bg-control px-4 py-2 text-sm aria-pressed:bg-accent aria-pressed:text-page"
              :aria-pressed="draft.volumeDisplay===key" @click="draft.volumeDisplay=key">{{ label }}</button>
          </div>
          <div class="mt-3 flex items-center justify-center gap-4 rounded-xl"
            :style="{ height: draft.playerHeight + 'px', background: hex(draft.palette.surface), color: hex(draft.palette.text) }">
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
          <p class="text-sm text-muted">Автор публикации: {{ session.user.name }}. <template v-if="!session.user.admin">Перед публикацией тему посмотрит модератор.</template></p>
          <button type="submit" class="w-full rounded-full bg-white py-3 font-bold text-page enabled:hover:bg-accent disabled:opacity-60"
            :disabled="pending || !!invalid || !draft.name.trim() || !draft.description.trim()">{{ pending ? 'Отправляем…' : session.user.admin ? 'Опубликовать' : 'Отправить на проверку' }}</button>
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
    </template>
    </div>
  </main>
</template>

<style scoped>
input:not([type]), textarea { display:block; margin-top:6px; width:100%; background:var(--mashiro-page); border-radius:12px; padding:12px 16px }
</style>
