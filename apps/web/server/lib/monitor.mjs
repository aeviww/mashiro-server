export const minute = 60000
export const services = ['auth', 'themes', 'share', 'addons']

export async function probe(config, send = fetch) {
  const paths = {
    auth: '/ready', share: '/ready/share', addons: '/api/v1/addons', themes: '/api/v1/themes',
  }
  const values = await Promise.all(services.map(async name => {
    const port = name === 'auth' ? config.authPort : config.apiPort
    const start = performance.now()
    try {
      const res = await send('http://127.0.0.1:' + port + paths[name], {
        signal: AbortSignal.timeout(4000), redirect: 'error',
      })
      if (name === 'auth' || name === 'share') {
        if (res.status !== 204) return -1
      } else {
        if (!res.ok) return -1
        const data = await res.json()
        if (!Array.isArray(data) || (name === 'themes' && !data.length) || !data.every(x => x.id && x.name && (name === 'themes' ? x.palette : x.type))) return -1
      }
      return Math.max(1, Math.round(performance.now() - start))
    } catch { return -1 }
  }))
  return [Date.now(), ...values]
}

// Missing samples stay unknown, including across restarts. Never count them as uptime.
export function report(history, hours, now = Date.now()) {
  const interval = hours * 3600000 / 48
  const start = now - 48 * interval
  const rows = history.filter(r => r[0] > start && r[0] <= now)
  const incidents = []
  const checks = services.map((name, index) => {
    const bins = Array.from({ length: 48 }, () => ({ n: 0, failed: 0, slow: 0 }))
    let passed = 0, last = null, at = 0, incident
    for (const row of rows) {
      const time = row[0], ms = row[index + 1]
      const bin = bins[Math.min(47, Math.floor((time - start) / interval))]
      bin.n++
      if (incident && time - at > 2 * minute) incident = null
      if (ms < 0) {
        bin.failed++
        if (!incident) {
          incident = { name, start: time, last: time, end: null, active: false }
          incidents.push(incident)
        }
        incident.last = time
      } else {
        passed++
        if (ms >= 1200) bin.slow++
        if (incident) incident.end = time
        incident = null
      }
      last = ms
      at = time
    }
    if (!at || now - at > 2 * minute) last = null
    if (incident && last !== null) incident.active = true
    return { name, last, passed, bins, total: rows.length }
  })
  return { checks, incidents: incidents.sort((a,b) => b.start - a.start), start, interval, now, at: rows.at(-1)?.[0] || null }
}
