export const volumeModes = {
  slider: 'Шкала', both: 'Шкала и проценты', percent: 'Проценты',
}

export const labels = {
  background: 'Фон', surface: 'Панели', raised: 'Карточки', hover: 'Наведение', text: 'Текст',
}

// Matches the default accent of the app.
export const defaultAccent = [245, 138, 174]

export function hex(rgb) {
  return '#' + rgb.map(value => value.toString(16).padStart(2, '0')).join('').toUpperCase()
}

export function rgb(value) {
  if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
    return value.slice(1).match(/../g).map(pair => parseInt(pair, 16))
  }
  if (Array.isArray(value) && value.length === 3 && value.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) return value
  throw new Error('Укажите цвет в виде #RRGGBB или трёх чисел от 0 до 255.')
}

export const imageSlots = {
  wallpaper: 'Фон', logo: 'Логотип', play: 'Кнопка плеера',
  knob: 'Бегунок', search: 'Поиск', volume: 'Громкость',
}
export const scenes = { none: 'Нет', snow: 'Снег', orbit: 'Космокот', petals: 'Лепестки', rain: 'Дождь', fireflies: 'Светлячки' }

export function imageUrl(value) {
  const type = value.startsWith('iVBORw0KGgo') ? 'png' : value.startsWith('/9j/') ? 'jpeg'
    : value.startsWith('R0lGOD') ? 'gif' : value.startsWith('UklGR') ? 'webp' : null
  if (!type) throw new Error('Вместо пути добавьте сам файл PNG, JPG, WebP или GIF.')
  return 'data:image/' + type + ';base64,' + value
}

export function readImage(file) {
  if (file.size > 8 * 1024 * 1024) throw new Error('Максимальный размер картинки — 8 МБ.')
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Не удалось прочитать картинку.'))
    reader.onload = () => {
      try {
        const value = reader.result.split(',')[1]
        imageUrl(value)
        resolve(value)
      } catch (error) { reject(error) }
    }
    reader.readAsDataURL(file)
  })
}

function parseImages(images = {}) {
  const result = {}
  if (!images || typeof images !== 'object' || Array.isArray(images)) throw new Error('Проверьте раздел images.')
  for (const [slot, value] of Object.entries(images)) {
    if (!Object.hasOwn(imageSlots, slot)) throw new Error('Неизвестный значок ' + slot)
    if (value == null) continue
    if (typeof value !== 'string' || value.length > 11184812 || value.length % 4 || /[^A-Za-z0-9+/=]/.test(value)) {
      throw new Error('Проверьте картинку «' + imageSlots[slot] + '». Загрузите файл вместо пути.')
    }
    imageUrl(value)
    result[slot] = value
  }
  return result
}

export function editedDesign({ design = {}, playerHeight, volumeDisplay }) {
  const player = design.layout?.player ?? {}
  return { ...design, layout: { ...design.layout, player: { ...player, height: playerHeight,
    volume: { ...player.volume, display: volumeDisplay, percent: volumeDisplay === 'percent' } } } }
}

export function parseTheme(text) {
  const data = JSON.parse(text)
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Ожидается объект JSON.')
  const palette = data.palette ?? data
  if (Object.keys(palette).some(key => !Object.hasOwn(labels, key))) throw new Error('В палитре есть неизвестные цвета.')
  const volume = data.design?.layout?.player?.volume
  const volumeDisplay = volume?.display ?? data.volumeDisplay ?? (volume?.percent ? 'percent' : 'slider')
  if (!Object.hasOwn(volumeModes, volumeDisplay) || typeof volumeDisplay !== 'string') {
    throw new Error('Проверьте режим громкости.')
  }
  const playerHeight = data.design?.layout?.player?.height ?? data.playerHeight ?? 78
  if (!Number.isInteger(playerHeight) || playerHeight < 60 || playerHeight > 140) {
    throw new Error('Высота плеера должна быть целым числом от 60 до 140 px.')
  }
  const design = data.design ?? {}
  if (typeof design !== 'object' || Array.isArray(design)) throw new Error('Проверьте раздел design.')
  if (design.effects !== undefined) {
    const fx = design.effects
    if (!fx || typeof fx !== 'object' || Array.isArray(fx)
      || (fx.scene !== undefined && !Object.hasOwn(scenes, fx.scene))
      || ['animate', 'panels', 'marker', 'hero'].some(k => k in fx && typeof fx[k] !== 'boolean')
      || ['density', 'speed', 'opacity'].some(k => k in fx && (!Number.isInteger(fx[k])
        || fx[k] < (k === 'speed' ? 10 : 0) || fx[k] > (k === 'speed' ? 200 : 100)))) {
      throw new Error('Проверьте настройки эффектов.')
    }
  }
  const result = { palette: {}, volumeDisplay, playerHeight, design, images: parseImages(data.images) }
  if (data.accent != null) result.accent = rgb(data.accent)
  for (const key of Object.keys(labels)) {
    if (!Object.hasOwn(palette, key)) throw new Error('В палитре нет цвета ' + key)
    result.palette[key] = rgb(palette[key])
  }
  for (const [field, max] of [['name', 24], ['description', 120]]) {
    if (data[field] === undefined) continue
    if (typeof data[field] !== 'string' || data[field].length > max) throw new Error('Проверьте поле ' + field)
    result[field] = data[field]
  }
  return result
}

// The app opens the editor as /theme/create#theme=<base64url JSON>.
// A fragment stays in the browser, so an unpublished theme never reaches the server.
export function themeFromHash(hash) {
  const encoded = hash.match(/^#theme=([\w-]{1,4096})$/)?.[1]
  if (!encoded) return null
  const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'))
  return parseTheme(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, c => c.charCodeAt(0))))
}

export function themeText({ name, description, author, accent, palette, volumeDisplay, playerHeight, design: preset, images }) {
  const colors = Object.fromEntries(Object.keys(labels).map(key => [key, hex(palette[key])]))
  const volume = volumeDisplay ? { display: volumeDisplay, percent: volumeDisplay === 'percent' } : undefined
  const design = preset ?? (volume || playerHeight ? { layout: { player: { height: playerHeight, volume } } } : undefined)
  return JSON.stringify({ name, description, author, accent, palette: colors, design, images }, null, 2)
}

export function builtinWallpaper(id) {
  return ['snow', 'orbit', 'petals', 'fireflies', 'rain'].includes(id)
    ? '/themes/art-' + id + '.webp?v=2'
    : null
}

export async function downloadTheme(theme) {
  let payload = theme
  const wallpaper = !theme.authorKey && builtinWallpaper(theme.id)
  try {
    if (theme.bundleHash) {
      const response = await fetch('/api/v1/themes/' + encodeURIComponent(theme.id) + '/bundle')
      if (!response.ok) throw new Error()
      const { design, images } = await response.json()
      payload = { ...theme, design, images: parseImages(images) }
    } else if (wallpaper) {
      const response = await fetch(wallpaper)
      if (!response.ok) throw new Error()
      payload = { ...theme, images: { wallpaper: await readImage(await response.blob()) } }
    }
  } catch {
    window.alert('Не удалось получить картинки темы. Повторите скачивание.')
    return
  }
  const json = themeText(payload)
  const link = document.createElement('a')
  link.download = (theme.id || 'mashiro') + '.theme.json'
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
