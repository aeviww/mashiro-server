// Treat GitHub notes as untrusted text. Render only headings, paragraphs and lists.
export function releaseNotes(source) {
  const groups = []
  let current
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim().replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1')
      .replace(/\s*\(`[a-f0-9]{7,40}`(?:,\s*`[a-f0-9]{7,40}`)*\)/gi, '')
      .replace(/\*\*|`/g, '').trim()
    if (!line || /^все изменения$/i.test(line)) continue
    if (/^#{1,6}\s/.test(line)) {
      current = { title: line.replace(/^#+\s+/, ''), lines: [] }
      groups.push(current)
    } else {
      if (!current) {
        current = { title: '', lines: [] }
        groups.push(current)
      }
      const text = line.replace(/^[-*+]\s+/, '')
      current.lines.push({ text, bullet: text !== line })
    }
  }
  return groups.filter(g => g.lines.length)
}
