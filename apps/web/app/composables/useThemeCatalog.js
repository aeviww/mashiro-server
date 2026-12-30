function validateCatalog(data) {
  if (!Array.isArray(data)) throw new Error('Сервер не вернул каталог тем')
  return data
}

export function useThemeCatalog() {
  return useFetch('/api/v1/themes', { key: 'theme-list', transform: validateCatalog })
}
