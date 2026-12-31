export const kinds = {
  online: { title: 'Когда я в сети', icon: 'tabler:broadcast', text: 'Открыт ли mashiro сейчас и когда был открыт в последний раз.' },
  listening: { title: 'Что играет сейчас', icon: 'tabler:headphones', text: 'Название, исполнитель и обложка текущего трека.' },
  history: { title: 'Последние треки', icon: 'tabler:history', text: 'Что и когда звучало дольше 30 секунд. Хранится 90 дней.' },
  stats: { title: 'Статистика', icon: 'tabler:chart-bar', text: 'Минуты по дням и любимые исполнители, без списка треков.' },
}
export const levels = { off: 'Выкл', me: 'Только я', friends: 'Друзья', public: 'Все' }
export const visibilities = {
  private: { title: 'Приватный', icon: 'tabler:lock', text: 'Страницу видишь только ты. По ссылке она не открывается, найти её нельзя.' },
  friends: { title: 'Для друзей', icon: 'tabler:users', text: 'Остальные видят только имя и могут попросить добавить в друзья.' },
  public: { title: 'Открытый', icon: 'tabler:world', text: 'Страницу откроет любой, у кого есть ссылка.' },
}

// Shows the previous answer at once and replaces it when the new one arrives.
function useRemembered(url, key) {
  const last = useState('last-' + key, () => null)
  const request = useFetch(url, { key, server: false, lazy: true, retry: 0, default: () => last.value })
  watch(request.data, value => { if (value) last.value = value })
  return request
}
export const useProfile = () => useRemembered('/auth/profile', 'my-profile')
export const useFriends = () => useRemembered('/auth/friends', 'friends')

// Called once the session is known: by the time someone opens the page, it is here.
export async function warmProfile() {
  const last = useState('last-my-profile', () => null)
  if (!last.value) last.value = await $fetch('/auth/profile', { retry: 0 }).catch(() => null)
}
export function forgetProfile() {
  clearNuxtState(['last-my-profile', 'last-friends'])
  clearNuxtData(['my-profile', 'friends'])
}

// Presence gets old quickly, but a hidden tab has nobody to show it to.
export function usePolling(refresh, period = 30000) {
  let timer
  const tick = () => { if (!document.hidden) refresh() }
  onMounted(() => {
    timer = setInterval(tick, period)
    document.addEventListener('visibilitychange', tick)
  })
  onBeforeUnmount(() => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', tick)
  })
}

const relative = new Intl.RelativeTimeFormat('ru', { numeric: 'auto' })
export function ago(value) {
  const minutes = Math.round((Date.now() - new Date(value)) / 60000)
  if (minutes < 1) return 'только что'
  if (minutes < 60) return relative.format(-minutes, 'minute')
  if (minutes < 60 * 24) return relative.format(-Math.round(minutes / 60), 'hour')
  return relative.format(-Math.round(minutes / 1440), 'day')
}

export function duration(seconds) {
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return minutes + ' мин'
  const rest = minutes % 60
  return Math.floor(minutes / 60) + ' ч' + (rest ? ' ' + rest + ' мин' : '')
}

export const trackUrl = track => 'https://music.yandex.ru/track/' + track.id
