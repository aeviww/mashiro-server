export function useSession() {
  return useFetch('/auth/session', {
    key: 'auth-session',
    server: false,
    retry: 0,
  })
}
