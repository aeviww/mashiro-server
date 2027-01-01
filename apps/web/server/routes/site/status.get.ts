import { report } from '../../lib/monitor.mjs'
import { state } from '../../lib/state.mjs'
export default defineEventHandler(event => {
  setHeader(event, 'Cache-Control', 'no-store')
  return report(state.history, getQuery(event).period === '7d' ? 168 : 24)
})
