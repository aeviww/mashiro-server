import test from 'node:test'
import assert from 'node:assert/strict'
import { parseTheme, themeFromHash, themeText, volumeModes, labels } from './file.js'

const palette = Object.fromEntries(Object.keys(labels).map(key => [key, [1, 2, 3]]))

test('volume modes survive native JSON export and import', () => {
  for (const volumeDisplay of Object.keys(volumeModes)) {
    const json = themeText({ name: 'Test', palette, volumeDisplay })
    assert.equal(JSON.parse(json).design.layout.player.volume.display, volumeDisplay)
    assert.equal(parseTheme(json).volumeDisplay, volumeDisplay)
  }
  const legacy = { palette, design: { layout: { player: { volume: { percent: true } } } } }
  assert.equal(parseTheme(JSON.stringify(legacy)).volumeDisplay, 'percent')
  assert.throws(() => parseTheme(JSON.stringify({ palette, volumeDisplay: 'no' })))
})

test('accent survives a file and stays optional', () => {
  assert.deepEqual(parseTheme(themeText({ name: 'Test', palette, accent: [4, 5, 6] })).accent, [4, 5, 6])
  assert.deepEqual(parseTheme(JSON.stringify({ palette, accent: '#040506' })).accent, [4, 5, 6])
  assert.equal(Object.hasOwn(parseTheme(JSON.stringify({ palette })), 'accent'), false)
  assert.throws(() => parseTheme(JSON.stringify({ palette, accent: [1, 2, 300] })))
})

test('the app can hand a theme over in the link fragment', () => {
  const link = data => '#theme=' + Buffer.from(JSON.stringify(data)).toString('base64url')
  const theme = themeFromHash(link({ name: 'Сумерки', description: '', accent: '#040506', palette, volumeDisplay: 'both' }))
  assert.equal(theme.name, 'Сумерки')
  assert.deepEqual(theme.accent, [4, 5, 6])
  assert.equal(themeFromHash(''), null)
  assert.equal(themeFromHash('#file'), null)
  assert.throws(() => themeFromHash(link({ palette: {} })))
  assert.throws(() => themeFromHash('#theme=abc'))
})
