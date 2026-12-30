import test from 'node:test'
import assert from 'node:assert/strict'
import { parseTheme, themeText, volumeModes, labels } from './file.js'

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
