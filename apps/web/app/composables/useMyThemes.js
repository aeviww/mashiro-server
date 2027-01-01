export const themeStatus = {
  pending: { title: 'На проверке', icon: 'tabler:clock', color: 'text-amber-200' },
  approved: { title: 'Опубликована', icon: 'tabler:circle-check', color: 'text-emerald-300' },
  rejected: { title: 'Отклонена', icon: 'tabler:circle-x', color: 'text-rose-300' },
}

export const useMyThemes = () => useFetch('/auth/themes/mine', { key: 'my-themes', server: false, lazy: true, retry: 0, default: () => [] })
