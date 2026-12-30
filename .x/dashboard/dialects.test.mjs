// Run after ./x progress and ./x dashboard with Playwright and Chromium.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { chromium } from 'playwright'
import model from './snapshot.js'

const work = new URL('../../.work/', import.meta.url)
const raw = await readFile(new URL('progress.json', work), 'utf8')
const snapshot = JSON.parse(raw)

test('Lyren dialects count all tracked sources and allow older snapshots', () => {
  const { sourceDialects, ...old } = snapshot
  const records = execFileSync('git', ['ls-tree', '-rz', '--full-tree', snapshot.revision],
    { encoding:'utf8', maxBuffer:32 * 1024 * 1024 }).split('\0')
  const sources = records.filter(r => /^100(644|755) blob /.test(r) && r.endsWith('.lyr'))
  assert.equal(Object.values(sourceDialects).reduce((a,b) => a+b), sources.length)
  assert.equal(sourceDialects.configurations,
    sources.filter(r => /[\t/]\.config\.lyr$/.test(r)).length)
  assert.equal(model.readSnapshot(JSON.stringify(old)).sourceDialects, undefined)
  for (const full of [-1, 0.5, '1', null, 2 ** 32]) {
    assert.throws(() => model.readSnapshot(JSON.stringify({
      ...old, sourceDialects:{...sourceDialects, full}
    })), /sourceDialects/)
  }
})

test('The Full share includes unresolved paths and configurations', async t => {
  const { sourceDialects, ...old } = snapshot
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  await page.goto(new URL('dashboard.html', work).href)
  async function load(value) {
    const selected = page.waitForEvent('filechooser')
    await page.locator('[data-action=open]').click()
    await (await selected).setFiles({
      name:'progress.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(value))
    })
  }
  const panel = page.getByRole('region', { name:'Lyren dialects' })
  assert.match(await panel.innerText(), /tracked .lyr files/)
  const counts = {full:1, s0:1, configurations:1, unresolved:1}
  await load({...old, sourceDialects:counts})
  await panel.getByText('25%', {exact:true}).waitFor()
  await load(old)
  await panel.waitFor({state:'detached'})
})
