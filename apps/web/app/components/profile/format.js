export const methods = { yandex: 'Яндекс', discord: 'Discord', desktop: 'Приложение', passkey: 'Ключ доступа' }

export function date(value) {
  return new Date(value).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })
}
