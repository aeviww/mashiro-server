const repo = 'https://github.com/aeviww/yandex-music-client/releases'
const endpoint = 'https://api.github.com/repos/aeviww/yandex-music-client/releases?per_page=100'

// Same tag prefixes as desktop/native/src/updates.rs. Historical Tauri tags lack the v2 prefix.
export function channel(tag) {
  const match = /^(noweb-v|v2-v|[abr])\d+\.\d+(?:\.\d+)?(?:[-+][\w.+-]+)?$/.exec(tag)
  return match && (match[1] === 'noweb-v' ? 'noweb' : 'v2')
}

export function normalize(items) {
  return items.filter(r => !r.draft && r.published_at && channel(r.tag_name)).map(r => {
    const tag = r.tag_name
    const base = repo + '/download/' + tag + '/'
    return {
      tag, branch: channel(tag), date: r.published_at, preview: !!r.prerelease,
      url: repo + '/tag/' + tag,
      notes: (r.body || '').slice(0, 32000).replace(/<[^>]*>/g, '').trim(),
      files: (r.assets || []).filter(a => a.browser_download_url?.startsWith(base) && /\.(zip|exe|msi|dmg|AppImage|deb|rpm|tar\.gz)$/i.test(a.name))
        .map(a => ({ name: a.name, url: a.browser_download_url, size: a.size,
          platform: /windows|\.exe$|\.msi$/i.test(a.name) ? 'Windows'
            : /macos|\.dmg$|\.app\.tar.gz$/i.test(a.name) ? 'macOS'
            : /linux|\.rpm$|\.deb$|\.AppImage$/i.test(a.name) ? 'Linux' : 'Другое' })),
    }
  }).sort((a,b) => b.date.localeCompare(a.date))
}

export async function releases(send = fetch) {
  const list = []
  for (let page = 1; page <= 10; page++) {
    const res = await send(endpoint + '&page=' + page, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'mashiro-web' },
      redirect: 'error', signal: AbortSignal.timeout(7000),
    })
    if (!res.ok) throw new Error('GitHub unavailable')
    const batch = await res.json()
    list.push(...batch)
    if (batch.length < 100) break
  }
  const items = normalize(list)
  if (!items.length) throw new Error('No matching releases')
  return items
}
