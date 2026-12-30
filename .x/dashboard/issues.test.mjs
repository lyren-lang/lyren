// Run after ./x progress and ./x dashboard. No GitHub credentials needed.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright'
import model from './snapshot.js'

const work = new URL('../../.work/', import.meta.url)
const snapshot = JSON.parse(await readFile(new URL('progress.json', work), 'utf8'))
delete snapshot.openIssues
const rows = [
  { number: 1, labels: ['bug', 'question', 't0'] },
  { number: 2, labels: ['bug', 't2'] },
  { number: 3, labels: ['enhancement', 't0'] },
  { number: 4, labels: [] }
]

test('Only a complete set of open issues can become a snapshot', async t => {
  const bin = await mkdtemp('.work/github.')
  t.after(() => rm(bin, { recursive: true, force: true }))
  await writeFile(join(bin, 'gh'), '#!/bin/sh\ncat\n', { mode: 0o700 })
  function page(items, hasNextPage, totalCount = rows.length) {
    const nodes = items.map(({ number, labels }) => ({
      number, labels: { totalCount: labels.length, nodes: labels.map(name => ({ name })) }
    }))
    const issues = { totalCount, nodes, pageInfo: { hasNextPage } }
    return JSON.stringify({ data: { repository: { issues } } })
  }
  function collect(...pages) {
    return JSON.parse(execFileSync('bash', ['.x/progress/open_issues.sh'], {
      env: { ...process.env, PATH: bin + ':' + process.env.PATH },
      input: pages.join('\n'), stdio: 'pipe'
    }))
  }
  const first = page(rows.slice(0, 2), true)
  assert.deepEqual(collect(first, page(rows.slice(2), false)), rows)
  assert.deepEqual(collect(page([], false, 0)), [])
  assert.throws(() => collect(first))
  assert.throws(() => collect(first, page(rows.slice(1, 3), false)))
  assert.throws(() => collect(page(rows, false).replace('"totalCount":3', '"totalCount":4')))
})

test('Open issues are independent of linked issues and validated on import', () => {
  const read = openIssues => model.readSnapshot(JSON.stringify({ ...snapshot, openIssues }))
  assert.equal(read(undefined).backlog, undefined)
  assert.equal(read([]).backlog.total, 0)
  assert.throws(() => read([...rows, rows[0]]), /open issues/)
  assert.throws(() => read([{ number: 1, labels: [null] }]), /open issues/)
})

test('Only GitHub snapshots can refresh within the same revision', () => {
  const later = { ...snapshot, generatedAt: '2030-01-01T00:00:00Z' }
  assert.equal(model.watchTag(snapshot), '"' + snapshot.revision + '"')
  assert.equal(model.watchTag(snapshot), model.watchTag(later))
  assert.notEqual(model.watchTag({ ...snapshot, openIssues: rows }),
    model.watchTag({ ...later, openIssues: [] }))
})

test('Overview and Issues show unique open totals and filter links for bugs', async t => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(4000)
  await page.goto(new URL('dashboard.html', work).href)
  async function open(openIssues, action = 'open') {
    const chosen = page.waitForEvent('filechooser')
    await page.locator('[data-action=' + action + ']').click()
    await (await chosen).setFiles({ name: 'progress.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...snapshot, openIssues })) })
  }
  await open(rows)
  const panel = page.getByRole('region', { name: 'Open issues' })
  const total = panel.getByRole('heading').locator('b')
  await total.getByText('4', { exact: true }).waitFor()
  const counts = () => panel.locator('a').evaluateAll(links => Object.fromEntries(
    links.map(a => [new URL(a.href).searchParams.get('q'), a.innerText.trim()])))
  const results = await counts()
  assert.match(results['is:issue is:open'], /\b4\b/)
  for (const [filter, count] of [['label:bug', 2], ['label:bug label:t0', 1],
    ['label:bug label:t1', 0], ['label:bug label:t2', 1], ['label:question', 1],
    ['label:enhancement', 1], ['no:label', 1]]) {
    assert.match(results['is:issue is:open ' + filter], new RegExp('\\b' + count + '\\b'))
  }
  await page.locator('nav a[href="#issues"]').click()
  await page.locator('.issue-note').waitFor()
  assert.deepEqual(await counts(), results)
  await page.setViewportSize({ width: 360, height: 780 })
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth))
  await open(rows.slice(1), 'compare')
  await total.locator('.diff').getByText('+1').waitFor()
  await panel.locator('.bugs > a .diff').getByText('+1').waitFor()
  await open([])
  await total.getByText('0', { exact: true }).waitFor()
  await open(undefined)
  await panel.waitFor({ state: 'detached' })
})
