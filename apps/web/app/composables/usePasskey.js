import { startAuthentication, startRegistration } from '@simplewebauthn/browser'

export async function usePasskey(mode) {
  if (!window.PublicKeyCredential || !window.isSecureContext) {
    throw new Error('Для ключей доступа нужен поддерживаемый браузер и HTTPS.')
  }
  const base = '/auth/passkeys/' + mode
  const optionsJSON = await $fetch(base + '/options', { method: 'POST' })
  const prompt = mode === 'register' ? startRegistration : startAuthentication
  const body = await prompt({ optionsJSON })
  await $fetch(base + '/verify', { method: 'POST', body })
}
