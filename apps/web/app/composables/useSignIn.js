const desktopOrigin = 'https://themashiro.cv'
const localDesktopOrigin = 'http://127.0.0.1:3000'

export function useSignIn({ refresh, close }) {
  const route = useRoute()
  const message = ref('')
  const busy = ref(false)
  const code = ref('')
  const desktopLink = ref('')
  const pairingAccount = ref(null)
  const desktopAvailable = ref(false)
  const offerLink = ref(false)
  const linked = ref(false)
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

  function clearOffer() {
    reset()
    offerLink.value = false
    linked.value = false
  }

  async function desktopLogin(signal, link) {
    const { ticket, account } = await $fetch('/auth/desktop/start', { method: 'POST', body: { link }, signal })
    if (typeof ticket !== 'string' || !/^[\w-]{43}$/.test(ticket)) {
      message.value = 'Сервер не выдал код входа. Повторите попытку позже.'
      return false
    }
    code.value = ticket.slice(0, 6)
    pairingAccount.value = account ?? null
    const site = location.origin === localDesktopOrigin ? 'local' : 'site'
    desktopLink.value = `mashiro://${link ? 'connect' : 'login'}/${site}/${ticket}`
    const timeout = AbortSignal.timeout(120000)
    const pollSignal = AbortSignal.any([signal, timeout])
    let finished = false
    let delay = 300
    try {
      while (!pollSignal.aborted) {
        const result = await $fetch('/auth/desktop/finish', {
          method: 'POST', body: { ticket }, signal: pollSignal, retry: 0,
        })
        if (result?.pending === false) {
          finished = true
          return result
        }
        if (result?.pending !== true) throw new Error('Invalid desktop login response')
        await new Promise(resolve => setTimeout(resolve, delay))
        delay = 650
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
      pairingAccount.value = null
      if (!finished) void $fetch('/auth/desktop', { method: 'DELETE', body: { ticket }, retry: 0 }).catch(() => {})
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
      let result
      if (desktop) {
        result = await desktopLogin(controller.signal, link)
        if (!result) return
      } else {
        await usePasskey('login')
      }
      await refresh()
      if (link) {
        linked.value = true
        message.value = 'Приложение привязано.'
        return
      }
      if (route.query.connect === 'app') {
        offerLink.value = true
        return
      }
      close()
      await navigateTo('/profile')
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
  return { message, busy, code, desktopLink, pairingAccount, desktopAvailable, desktopSite, desktopSignInUrl, offerLink, linked, login, reset, clearOffer }
}
