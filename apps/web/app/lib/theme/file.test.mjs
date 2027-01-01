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

test('accent survives a file and stays optional', () => {
  assert.deepEqual(parseTheme(themeText({ name: 'Test', palette, accent: [4, 5, 6] })).accent, [4, 5, 6])
  assert.deepEqual(parseTheme(JSON.stringify({ palette, accent: '#040506' })).accent, [4, 5, 6])
  assert.equal(Object.hasOwn(parseTheme(JSON.stringify({ palette })), 'accent'), false)
  assert.throws(() => parseTheme(JSON.stringify({ palette, accent: [1, 2, 300] })))
})

test('a JSON theme retains the publication metadata', () => {
  const theme = parseTheme(themeText({ name: 'Сумерки', description: 'Вечерняя тема', accent: '#040506', palette }))
  assert.equal(theme.name, 'Сумерки')
  assert.equal(theme.description, 'Вечерняя тема')
  assert.deepEqual(theme.accent, [4, 5, 6])
  assert.throws(() => parseTheme(JSON.stringify({ palette: {} })))
})

test('player height survives export and rejects unsupported sizes', () => {
  for (const playerHeight of [60, 68, 78, 140]) {
    const json = themeText({ palette, playerHeight, author: 'aeviww' })
    assert.equal(JSON.parse(json).author, 'aeviww')
    assert.equal(parseTheme(json).playerHeight, playerHeight)
  }
  for (const playerHeight of [59, 141, 70.5, '60']) {
    assert.throws(() => parseTheme(JSON.stringify({ palette, playerHeight })))
  }
})

test('catalog download retains the sidebar, search, player and corners', () => {
  const design = {
    layout: { sidebar: { mode: 'hover' }, header: { position: 50 }, player: { top: true, height: 60 } },
    corners: { play: 6 },
  }
  assert.deepEqual(JSON.parse(themeText({ palette, design, playerHeight: 60 })).design, design)
  const bubble = { layout: { sidebar: { mode: 'icons' }, player: { volume: { display: 'both', read_only_percent: true } } } }
  const exported = parseTheme(themeText({ palette, design: bubble, playerHeight: 68 }))
  assert.equal(exported.playerHeight, 68)
  assert.deepEqual(exported.design, bubble)
})

test('image data and animation settings survive importing a native file', () => {
  const images = { knob: 'R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==' }
  const design = { effects: { scene: 'snow', density: 44 }, layout: { player: { top: true, height: 61 } } }
  const imported = parseTheme(themeText({ palette, design, images }))
  assert.deepEqual(imported.images, images)
  assert.deepEqual(imported.design, design)
  assert.equal(imported.playerHeight, 61)
  assert.throws(() => parseTheme(JSON.stringify({ palette, images: { logo: 'C:/image.png' } })))
})
