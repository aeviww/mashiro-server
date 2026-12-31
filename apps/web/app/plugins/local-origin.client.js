// Sessions, OAuth and the desktop app all know the local site as 127.0.0.1.
export default defineNuxtPlugin(() => {
  if (location.hostname === 'localhost') {
    const url = new URL(location.href)
    url.hostname = '127.0.0.1'
    location.replace(url)
  }
})
