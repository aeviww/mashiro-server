const desktopOrigin = 'https://themashiro.cv'
const localDesktopOrigin = 'http://127.0.0.1:3000'

export function useSignIn({ refresh, close }) {
  const route = useRoute()
  const message = ref('')
  const busy = ref(false)
  const code = ref('')
  const desktopLink = ref('')
  const desktopAvailable = ref(false)
  // The app knows two addresses. A site started on another local port still leads to the local one.
  const desktopSite = ref(desktopOrigin)
  const desktopSignInUrl = computed(() => desktopSite.value + '/?login=app')
  let controller

  onMounted(() => {
    if (/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname)) desktopSite.value = localDesktopOrigin
    desktopAvailable.value = [desktopOrigin, localDesktopOrigin].includes(location.origin)
  })

  function reset() {
    controller?.abort()
    message.value = ''
  }

  async function desktopLogin(signal, link) {
    const { ticket } = await $fetch('/auth/desktop/start', { method: 'POST', body: { link }, signal })
    if (typeof ticket !== 'string' || !/^[\w-]{43}$/.test(ticket)) {
      message.value = 'Сервер не выдал код входа. Повторите попытку позже.'
      return false
    }
    code.value = ticket.slice(0, 6)
    const site = location.origin === localDesktopOrigin ? 'local' : 'site'
    desktopLink.value = `mashiro://${link ? 'connect' : 'login'}/${site}/${ticket}`
    const timeout = AbortSignal.timeout(120000)
    const pollSignal = AbortSignal.any([signal, timeout])
    try {
      while (!pollSignal.aborted) {
        const result = await $fetch('/auth/desktop/finish', {
          method: 'POST', body: { ticket }, signal: pollSignal, retry: 0,
        })
        if (result?.pending === false) return true
        if (result?.pending !== true) throw new Error('Invalid desktop login response')
        await new Promise(resolve => setTimeout(resolve, 1000))
      }
      pollSignal.throwIfAborted()
    } catch (error) {
      if (signal.aborted) return false
      if (!timeout.aborted && error.statusCode !== 410) throw error
      message.value = link ? 'Время на привязку истекло. Попробуй ещё раз.' : 'Запрос на вход завершён. Открой mashiro и повтори вход.'
      return false
    } finally {
      code.value = ''
      desktopLink.value = ''
      await $fetch('/auth/desktop', { method: 'DELETE', body: { ticket }, retry: 0 }).catch(() => {})
    }
  }

  async function login(method) {
    const link = method === 'link'
    const desktop = method === 'desktop' || link
    if (busy.value || (desktop && !desktopAvailable.value)) return
    busy.value = true
    message.value = ''
    controller = new AbortController()
    try {
      if (desktop) {
        if (!await desktopLogin(controller.signal, link)) return
      } else {
        await usePasskey('login')
      }
      await refresh()
      if (link) {
        message.value = 'Приложение привязано.'
        return
      }
      close()
      await navigateTo(route.query.connect === 'app' ? '/settings?connect=app#devices' : '/profile')
    } catch {
      if (!controller.signal.aborted) {
        message.value = link ? 'Не удалось привязать приложение. Попробуй ещё раз.' : desktop
          ? 'Сайт не смог завершить вход. Повтори попытку или выбери другой способ.'
          : 'Не удалось войти с ключом доступа. Проверь ключ или выбери другой способ.'
      }
    } finally {
      busy.value = false
    }
  }

  onBeforeUnmount(reset)
  return { message, busy, code, desktopLink, desktopAvailable, desktopSite, desktopSignInUrl, login, reset }
}
