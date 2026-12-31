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
  const result = { palette: {}, volumeDisplay }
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

export function themeText({ name, description, accent, palette, volumeDisplay }) {
  const colors = Object.fromEntries(Object.keys(labels).map(key => [key, hex(palette[key])]))
  const design = volumeDisplay
    ? { layout: { player: { volume: { display: volumeDisplay, percent: volumeDisplay === 'percent' } } } }
    : undefined
  return JSON.stringify({ name, description, accent, palette: colors, design }, null, 2)
}

export function downloadTheme(theme) {
  const json = themeText(theme)
  const link = document.createElement('a')
  link.download = (theme.id || 'mashiro') + '.theme.json'
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
