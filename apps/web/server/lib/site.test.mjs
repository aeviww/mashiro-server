import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { channel, normalize, releases } from './releases.mjs'
import { report, probe, minute } from './monitor.mjs'
import { releaseNotes } from '../../app/lib/releaseNotes.mjs'

test('native channels, draft filtering, download origin and note cleanup', () => {
  for (const tag of ['a0.1','b1.3','r1.4.0','v2-v1.2.3']) assert.equal(channel(tag),'v2')
  assert.equal(channel('noweb-v0.3.0-beta.1'),'noweb')
  for (const tag of ['main','noweb-vnext','r1','b1.2/../']) assert.equal(channel(tag),null)
  const raw = { tag_name:'noweb-v0.3.0', published_at:'2026-01-01', prerelease:true,
    body:'<img src=x>\n## Новое\n- Плеер (`0123abc`)', assets:[{ name:'bad.exe',browser_download_url:'https://example.com/bad.exe' }] }
  const rows = normalize([raw,{ ...raw,draft:true }])
  assert.equal(rows.length,1)
  assert.equal(rows[0].files.length,0)
  assert.equal(rows[0].preview,true)
  assert.deepEqual(releaseNotes(rows[0].notes),[{title:'Новое',lines:[{text:'Плеер',bullet:true}]}])
})
test('unavailable source does not replace the cache with an empty release list', async () => {
  await assert.rejects(releases(async () => Response.json([])))
  await assert.rejects(releases(async () => new Response(null,{status:503})))
})
test('probes check semantics and isolate failures', async () => {
  const [,auth,themes,share,addons] = await probe({apiPort:3001,authPort:3002},async url => {
    if (url.endsWith('3002/ready')) return new Response(null,{status:204})
    if (url.endsWith('/themes')) return Response.json([{id:'broken'}])
    if (url.endsWith('/addons')) return Response.json([])
    throw new Error('test failure')
  })
  assert.ok(auth>0 && addons>0)
  assert.equal(themes,-1)
  assert.equal(share,-1)
})
test('incident recovery, interruption, slow response and stale data', () => {
  const now=Date.now()
  const rows=[[-10,-1],[-9,-1],[-8,1],[-7,-1],[-1,1300],[0,-1]].map(([offset,ms])=>[now+offset*minute,ms,2,3,4])
  const r=report(rows,24,now)
  assert.equal(r.incidents.length,3)
  assert.ok(r.incidents[0].active)
  assert.equal(r.incidents[1].end,null)
  assert.equal(r.incidents[2].end,now-8*minute)
  assert.equal(r.checks[0].bins[47].slow,1)
  assert.equal(r.checks[0].passed,2)
  assert.equal(report(rows,168,now+3*minute).checks[0].last,null)
  assert.equal(report([],24).checks[0].total,0)
})

// The production proxy sends every /api request to the core service, so Nuxt never sees them.
test('site data is served outside /api', () => {
  const server = new URL('../', import.meta.url)
  for (const [page, name] of [['status', 'status'], ['updates', 'releases']]) {
    assert.equal(existsSync(new URL('api/' + name + '.get.ts', server)), false)
    assert.ok(existsSync(new URL('routes/site/' + name + '.get.ts', server)))
    assert.ok(readFileSync(new URL('../app/pages/' + page + '.vue', server), 'utf8').includes("useFetch('/site/" + name + "'"))
  }
})
