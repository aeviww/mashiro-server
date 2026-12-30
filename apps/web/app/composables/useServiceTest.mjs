const paths = {
  auth: '/auth/session',
  themes: '/api/v1/themes',
  share: '/share',
  addons: '/api/v1/addons',
}

async function check(name, path) {
  const started = performance.now()
  try {
    const response = await fetch(path, {
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) return -1
    if (name === 'share') {
      if (!(await response.text()).includes('Поделиться MP3')) return -1
    } else {
      const result = await response.json()
      if (name === 'auth' ? !Array.isArray(result.providers) : !Array.isArray(result)) return -1
    }
    return Math.max(1, Math.round(performance.now() - started))
  } catch { return -1 }
}

export function useServiceTest() {
  const local = ref(null)
  const testing = ref(false)
  const test = async () => {
    if (testing.value) return
    testing.value = true
    try {
      const values = await Promise.all(Object.entries(paths).map(async ([name,path]) => [name,await check(name,path)]))
      local.value = Object.fromEntries(values)
    } finally { testing.value = false }
  }
  return { local, testing, test }
}
