<script setup>
import { parseTheme } from '~/lib/theme/file'

useHead({ title: 'Загрузить тему · mashiro' })

const maxFileSize = 66 * 1024 * 1024
const maxImageSize = 8 * 1024 * 1024
const theme = shallowRef(null)
const filename = ref('')
const sent = ref('')
const notice = ref('')
const loading = ref(false)
const pending = ref(false)
const { data: session, status: sessionStatus, refresh: refreshSession } = useSession()
const canPublish = computed(() => sessionStatus.value === 'success' && Boolean(session.value?.user))

function checkSessionOnFocus() {
  if (!canPublish.value && sessionStatus.value !== 'pending') void refreshSession()
}

onMounted(() => window.addEventListener('focus', checkSessionOnFocus))
onUnmounted(() => window.removeEventListener('focus', checkSessionOnFocus))

async function load(event) {
  const input = event.currentTarget
  const selected = input.files[0]
  if (!selected || pending.value) return
  loading.value = true
  theme.value = null
  filename.value = ''
  notice.value = ''
  try {
    if (selected.size > maxFileSize) throw new Error('Файл должен быть меньше 66 МБ.')
    const imported = parseTheme(await selected.text())
    if (Object.values(imported.images).reduce((size, value) => size + atob(value).length, 0) > maxImageSize) {
      throw new Error('Размер картинок для публикации не должен превышать 8 МБ.')
    }
    const fallbackName = selected.name.replace(/(?:\.theme)?\.json$/i, '').trim().slice(0, 24)
    theme.value = {
      ...imported,
      name: imported.name?.trim() || fallbackName || 'Тема mashiro',
      description: imported.description?.trim() || 'Тема для mashiro.',
    }
    filename.value = selected.name
  } catch (error) {
    notice.value = error instanceof SyntaxError ? 'Проверьте синтаксис файла JSON.'
      : error.name === 'InvalidCharacterError' ? 'Проверьте изображения в файле темы.' : error.message
  } finally {
    input.value = ''
    loading.value = false
  }
}

async function publish() {
  if (!canPublish.value || !theme.value || pending.value || loading.value) return
  pending.value = true
  notice.value = ''
  const { images, design, ...metadata } = theme.value
  try {
    const { id, status } = await $fetch('/auth/themes/publish', {
      method: 'POST', body: { ...metadata, bundle: { design, images } },
    })
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id)) throw new Error()
    await refreshNuxtData(['theme-list', 'my-themes'])
    if (status === 'approved') return await navigateTo('/theme/' + id)
    sent.value = metadata.name
    theme.value = null
    filename.value = ''
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (error) {
    notice.value = ({
      401: 'Сессия истекла. Войдите снова, чтобы опубликовать тему.',
      400: 'Сайт не принял настройки из файла темы.',
      429: 'Можно опубликовать до 20 тем.',
      409: error.data?.name ? 'Такая тема уже есть в каталоге: «' + error.data.name + '».'
        : 'Такую тему уже прислал другой автор.',
    })[error.statusCode] || 'Не удалось опубликовать тему. Попробуйте ещё раз.'
    if (error.statusCode === 401) await refreshSession()
  } finally { pending.value = false }
}
</script>

<template>
  <main class="container-site pb-20">
    <PageHero v-if="sent" title="Тема отправлена на проверку" :lead="'«' + sent + '» появится в каталоге после проверки модератором.'">
      <NuxtLink to="/theme" class="pill-white">К моим темам</NuxtLink>
      <button type="button" class="pill-quiet" @click="sent = ''">Загрузить ещё одну</button>
    </PageHero>
    <template v-else>
      <PageHero title="Загрузить тему" lead="Экспортируйте тему в JSON из приложения mashiro и выберите файл." />
      <NuxtLink class="mb-5 inline-flex items-center gap-1 text-sm text-muted hover:text-accent" to="/theme">
        <Icon name="tabler:arrow-left" aria-hidden="true" /> Все темы
      </NuxtLink>
      <form class="max-w-xl space-y-5 rounded-3xl bg-panel p-5 sm:p-7" @submit.prevent="publish">
        <label class="block space-y-2">
          <span class="font-medium">Файл темы</span>
          <input type="file" accept=".json,application/json" :disabled="loading || pending"
            class="block w-full text-sm text-muted file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-control file:px-4 file:py-2 file:font-semibold file:text-white disabled:opacity-60"
            @change="load">
        </label>
        <p v-if="loading" role="status" class="text-sm text-muted">Читаем файл…</p>
        <p v-if="notice" role="alert" class="text-sm text-accent">{{ notice }}</p>
        <div v-if="theme" class="space-y-1 rounded-2xl bg-control p-4">
          <p class="break-words text-sm text-muted">{{ filename }}</p>
          <p class="break-words font-bold">{{ theme.name }}</p>
          <p class="break-words text-sm text-muted">{{ theme.description }}</p>
        </div>
        <template v-if="canPublish">
          <p v-if="theme" class="text-sm text-muted">
            Автор публикации: {{ session.user.name }}.
            <template v-if="!session.user.admin">Перед публикацией тему посмотрит модератор.</template>
          </p>
          <button type="submit" class="w-full rounded-full bg-white py-3 font-bold text-page enabled:hover:bg-accent disabled:opacity-60"
            :disabled="!theme || loading || pending">{{ pending ? 'Отправляем…' : session.user.admin ? 'Опубликовать' : 'Отправить на проверку' }}</button>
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
            Войти в mashiro <Icon name="tabler:arrow-up-right" size="18" aria-hidden="true" />
          </a>
        </div>
      </form>
    </template>
  </main>
</template>
