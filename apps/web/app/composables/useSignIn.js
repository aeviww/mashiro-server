const desktopOrigin = 'https://themashiro.cv'
const localDesktopOrigin = 'http://127.0.0.1:3000'
const desktopSignInUrl = `${desktopOrigin}/?login=theme`

export function useSignIn({ refresh, close }) {
  const message = ref('')
  const busy = ref(false)
  const code = ref('')
  const desktopLink = ref('')
  const desktopAvailable = ref(false)
  let controller

  onMounted(() => {
    desktopAvailable.value = [desktopOrigin, localDesktopOrigin].includes(location.origin)
  })

  function reset() {
    controller?.abort()
    message.value = ''
  }

  async function desktopLogin(signal) {
    const { ticket } = await $fetch('/auth/desktop/start', { method: 'POST', signal })
    if (typeof ticket !== 'string' || !/^[\w-]{43}$/.test(ticket)) {
      message.value = 'Сервер не выдал код входа. Повторите попытку позже.'
      return false
    }
    code.value = ticket.slice(0, 6)
    const site = location.origin === localDesktopOrigin ? 'local' : 'site'
    desktopLink.value = `mashiro://login/${site}/${ticket}`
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
      message.value = 'Запрос на вход завершён. Открой mashiro и повтори вход.'
      return false
    } finally {
      code.value = ''
      desktopLink.value = ''
      await $fetch('/auth/desktop', { method: 'DELETE', retry: 0 }).catch(() => {})
    }
  }

  async function login(method) {
    if (busy.value || (method === 'desktop' && !desktopAvailable.value)) return
    busy.value = true
    message.value = ''
    controller = new AbortController()
    try {
      if (method === 'desktop') {
        if (!await desktopLogin(controller.signal)) return
      } else {
        await usePasskey('login')
      }
      await refresh()
      close()
      await navigateTo('/profile')
    } catch {
      if (!controller.signal.aborted) {
        message.value = method === 'desktop'
          ? 'Сайт не смог завершить вход. Повтори попытку или выбери другой способ.'
          : 'Не удалось войти с ключом доступа. Проверь ключ или выбери другой способ.'
      }
    } finally {
      busy.value = false
    }
  }

  onBeforeUnmount(reset)
  return { message, busy, code, desktopLink, desktopAvailable, desktopSignInUrl, login, reset }
}
