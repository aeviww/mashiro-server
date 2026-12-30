import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { minute, probe } from './monitor.mjs'
import { releases } from './releases.mjs'

const dir = process.env.MASHIRO_MONITOR_DIR || join(process.cwd(), '.mashiro-monitor')
export const state = { history: [], feed: null, stale: false }
async function save(name, value) {
  try {
    await mkdir(dir, {recursive:true})
    const dest = join(dir, name)
    const tmp = dest + '.' + process.pid
    await writeFile(tmp, JSON.stringify(value))
    await rename(tmp, dest)
  } catch { console.warn('mashiro: cannot persist ' + name) }
}
async function load(name) {
  try { return JSON.parse(await readFile(join(dir,name), 'utf8')) } catch { return null }
}
export async function start(config) {
  const history = await load('history.json')
  if (Array.isArray(history)) state.history = history.filter(row => Array.isArray(row) && row.length === 5 && row.every(Number.isFinite))
  const feed = await load('releases.json')
  if (feed?.items?.length) state.feed = feed
  let pending = false, syncing = false
  async function check() {
    if (pending) return
    pending = true
    try {
      const row = await probe(config)
      state.history = state.history.filter(r => r[0] > row[0] - 7*1440*minute && r[0] < row[0] - minute/2)
      state.history.push(row)
      await save('history.json', state.history)
    } finally { pending = false }
  }
  async function sync() {
    if (syncing) return
    syncing = true
    try {
      state.feed = { items: await releases(), at: Date.now() }
      state.stale = false
      await save('releases.json', state.feed)
    } catch { state.stale = true } finally { syncing = false }
  }
  void check()
  void sync()
  const timers = [setInterval(check, minute), setInterval(sync, 15*minute)]
  return () => timers.forEach(clearInterval)
}
