import { start } from '../lib/state.mjs'
export default defineNitroPlugin(async app => {
  if (import.meta.prerender) return
  const stop = await start(useRuntimeConfig())
  app.hooks.hook('close', stop)
})
