export function useSignIn({ refresh, close }) {
  const message = ref('')
  const busy = ref(false)
  const code = ref('')
  let controller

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
    try {
      const response = await fetch('http://127.0.0.1:39761/login', {
        method: 'POST', body: ticket, credentials: 'omit', redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]),
      })
      if (response.status === 401) {
        message.value = 'Сначала войди в Яндекс в приложении mashiro.'
        return false
      }
      if (response.status === 403 || response.status === 409) {
        message.value = response.status === 409
          ? 'В приложении уже открыт запрос на вход.'
          : 'Вход отменён. Если запрос завершился с ошибкой, проверь аккаунт в приложении.'
        return false
      }
      if (response.status !== 204) throw new Error()
      const result = await $fetch('/auth/desktop/finish', { method: 'POST', body: { ticket }, signal })
      if (result?.pending !== false) {
        message.value = 'Сервер не подтвердил вход. Повторите попытку.'
        return false
      }
      return true
    } finally {
      code.value = ''
      await $fetch('/auth/desktop', { method: 'DELETE', retry: 0 }).catch(() => {})
    }
  }

  async function login(method) {
    if (busy.value) return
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
          ? 'Открой нативный mashiro на этом компьютере, разреши сайту подключаться к локальной сети и повтори вход.'
          : 'Не удалось войти с ключом доступа. Проверь ключ или выбери другой способ.'
      }
    } finally {
      busy.value = false
    }
  }

  onBeforeUnmount(reset)
  return { message, busy, code, login, reset }
}
