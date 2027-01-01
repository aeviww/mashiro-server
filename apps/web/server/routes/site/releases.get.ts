import { state } from '../../lib/state.mjs'
export default defineEventHandler(event => {
  setHeader(event, 'Cache-Control', 'no-store')
  return { items: [], ...state.feed, stale: state.stale }
})
