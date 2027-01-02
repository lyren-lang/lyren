// Exercise the packaged viewer, including the archived table supplied by ./x dashboard.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const work = new URL('../../.work/', import.meta.url)
const snapshot = JSON.parse(await readFile(new URL('progress.json', work), 'utf8'))
const sample = ms => ({bytes:100, peakKiB:null, samples:7, medianNs:ms * 1e6,
  minNs:(ms - 1) * 1e6, maxNs:(ms + 1) * 1e6})
const measurement = (day, ms, changes = {}) => ({
  generatedAt:new Date(Date.UTC(2026, 11, day)).toISOString(),
  performance:{revision:snapshot.revision, run:String(day), host:'Linux · 32 CPUs',
    inputs:{mix:'a'.repeat(40), dag:'b'.repeat(40)}, native:'success', tools:[],
    timing:'skipped', resources:'skipped', program:sample(ms), ...changes}
})
const current = {...snapshot, ...measurement(30,12,{peers:{go:sample(4), rust:sample(2)}}),
  performanceHistory:[measurement(28,10), measurement(2,20),
    measurement(29,99,{host:'Other CPU'}), measurement(27,2,{native:'failure',program:null}),
    measurement(26,25,{inputs:{mix:'c'.repeat(40), dag:'b'.repeat(40)}})]}

async function choose(page, action, ...values) {
  const picker = page.waitForEvent('filechooser')
  await page.locator('[data-action=' + action + ']').click()
  await (await picker).setFiles(values.map((value,i) => ({
    name:i+'.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(value))
  })))
}

async function open(t) {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(3000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  t.after(() => assert.deepEqual(errors, []))
  await page.goto(new URL('dashboard.html', work).href)
  await choose(page, 'open', current)
  await page.locator('.performance').waitFor()
  return page
}

test('Trends select matching samples, sort by time and explain increases', async t => {
  const page = await open(t)
  const plot = page.locator('.trend')
  await plot.waitFor()
  assert.equal(await plot.locator('svg circle').count(), 2)
  assert.match(await plot.innerText(), /20%/)
  assert.match(await plot.innerText(), /Range 10 ms – 12 ms/)
  assert.equal(await plot.locator('.increases a').count(), 1)
  assert.match(await plot.locator('.increases a').getAttribute('href'), /\/actions\/runs\/28$/)
  assert.match(await plot.innerText(), /1 different host/)
  assert.match(await plot.innerText(), /1 different input/)
  assert.match(await plot.innerText(), /1 unavailable/)
  await page.getByRole('button',{name:'30 days'}).click()
  assert.equal(await plot.locator('svg circle').count(), 3)
  assert.match(await plot.innerText(), /−40%/)
  await page.getByLabel('Trend metric').selectOption('miss')
  assert.match(await plot.innerText(), /No matching measurements/)
  assert.equal(await plot.locator('svg').count(), 0)
  await page.getByLabel('Trend metric').selectOption('native')
  const previous = {...snapshot, ...measurement(28,10)}
  await choose(page, 'compare', previous, {...snapshot, ...measurement(25,9)})
  await page.locator('[data-action=clear]').waitFor()
  assert.equal(await plot.locator('svg circle').count(), 4)
  await page.locator('[data-action=clear]').click()
  assert.equal(await plot.locator('svg circle').count(), 3)
})

test('The language ratios use the Lyren median and skip missing compilers', async t => {
  const page = await open(t)
  const native = page.locator('.peers')
  await native.waitFor()
  assert.match(await native.innerText(), /Rust.*6×/s)
  assert.match(await native.innerText(), /Go.*3×/s)
  assert.doesNotMatch(await native.innerText(), /Zig/)
  await choose(page,'open',{...current, performanceHistory:[measurement(25,-1)]})
  await page.getByRole('alert').filter({hasText:'performance'}).waitFor()
  assert.match(await native.innerText(), /Rust.*6×/s)
})

test('The AWFY archive shows the published conditions and all six comparisons', async t => {
  const report = await readFile(new URL('../bench/awfy/README.md', import.meta.url), 'utf8')
  const section = report.slice(report.indexOf('## Results on ')).split('\n#')[0]
  const [,date,conditions] = section.match(/^## Results on (.+)\n\n([\s\S]+?)\n\n/)
  const table = section.match(/^\| Benchmark \| Lyren .*\n(?:\|.*\n)+/m)[0].trim()
  const [header,,...rows] = table.split('\n').map(line =>
    line.split('|').slice(1,-1).map(value => value.trim().replaceAll('`','')))
  assert.equal(rows.length, 12)
  assert.equal(header.length, 8)
  const page = await open(t)
  const archive = page.locator('.awfy')
  assert.ok((await archive.locator('summary').innerText()).endsWith(date.trim()))
  await archive.locator('summary').click()
  assert.ok((await archive.innerText()).includes(conditions.replaceAll('\n',' ')))
  const ratio = n => Number(n.toFixed(2)).toLocaleString('en-US') + '×'
  for (const peer of header.slice(2)) {
    await archive.getByLabel('Compare Lyren with').selectOption(peer)
    const col = header.indexOf(peer)
    const product = rows.reduce((p,row) => p * (row[1] / row[col]),1)
    assert.equal(await archive.locator('.diff').textContent(), ratio(product ** (1 / rows.length)))
    assert.deepEqual(await archive.locator('tbody td').allTextContents(),
      rows.flatMap(row => [row[0], String(+row[1]), String(+row[col]), ratio(row[1] / row[col])]))
  }
  for (const width of [320, 390, 820, 1360]) {
    await page.setViewportSize({width,height:900})
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width)
  }
})

test('AWFY conditions survive packaging and malformed archives stay hidden', async t => {
  const dir = await mkdtemp(new URL('archive.', work))
  t.after(() => rm(dir,{recursive:true,force:true}))
  await mkdir(dir + '/.x/bench/awfy',{recursive:true})
  await mkdir(dir + '/.work')
  for (const name of ['x.sh','site','.x/dashboard','.work/progress.json']) {
    await symlink(new URL('../' + name, work), dir + '/' + name)
  }
  const date = '1 January 2027'
  const note = 'Resolution < 1 ms & literal &lt; in </pre>.'
  const header = '| Benchmark | Lyren | C++ | Rust | Go | Zig | MoonBit | Node |'
  const separator = '|' + ' --- |'.repeat(8)
  const rows = Array.from({length:12},(_,i) => '| `case' + i + '` |' + ' 1 |'.repeat(7))
  const source = [`## Results on ${date}`,'',note,'',header,separator,...rows].join('\n')
  const page = await open(t)
  async function show(text) {
    await writeFile(dir + '/.x/bench/awfy/README.md', text)
    execFileSync('./x.sh', ['dashboard'], {cwd:dir})
    await page.goto(pathToFileURL(dir + '/.work/dashboard.html').href)
    return page.locator('.awfy')
  }
  const archive = await show(source)
  await archive.locator('summary').click()
  assert.ok((await archive.innerText()).includes(note))
  for (const bad of [source.replace(date,'  '),source.replace(separator,rows[0]),
    source.replace(rows[1],rows[0]),source.replace(' | 1 |',' | 0 |')]) {
    assert.equal(await (await show(bad)).count(), 0)
  }
})

test('Full and S0 times have separate baselines, source IDs and ratios', async t => {
  const page = await open(t)
  const full = (day, ms, id = 'd') => measurement(day, 40, {
    inputs:{...current.performance.inputs, mixFull:id.repeat(40)},
    full:sample(ms), peers:{rust:sample(2)}
  })
  await choose(page,'open',{...snapshot, ...full(30,3),
    performanceHistory:[full(26,6),full(27,99,'e'),measurement(28,12)]})
  const table = page.locator('.peers')
  await table.getByText('Lyren full', {exact:true}).waitFor()
  assert.match(await table.innerText(), /Lyren S0.*40 ms/s)
  assert.match(await table.innerText(), /Rust.*1\.5×/s)
  const chart = page.locator('.trend')
  await page.getByLabel('Trend metric').selectOption('full')
  assert.equal(await chart.locator('circle').count(), 2)
  assert.match(await chart.innerText(), /6 ms → 3 ms.*−50%/s)
  await page.getByLabel('Trend metric').selectOption('native')
  assert.equal(await chart.locator('circle').count(), 4)
  await choose(page,'compare',current)
  await page.locator('[data-action=clear]').waitFor()
  assert.doesNotMatch(await page.locator('.measures').innerText(), /−75%/)
  await choose(page,'open',current)
  await table.getByText('Lyren full', {exact:true}).waitFor({state:'detached'})
  assert.match(await table.innerText(), /Lyren S0.*Rust.*6×/s)
})

test('Malformed peers and unbounded histories never replace the last good data', async t => {
  const page = await open(t)
  for (const patch of [
    {search:'success'}, {search:'failure',searchSeconds:{}},
    {search:'success',inputs:{...current.performance.inputs,search:'a'.repeat(40)},
      searchSeconds:{regular:Array(7).fill(1),pure:[1]}},
    {peers:{rust:sample(-3)}}, {peers:{extra:sample(1)}}, {inputs:{mix:'bad'}},
    {full:sample(3)}, {full:sample(-3),inputs:{...current.performance.inputs,mixFull:'a'.repeat(40)}}
  ]) {
    await choose(page,'open',{...current,performance:{...current.performance,...patch}})
    await page.getByRole('alert').filter({hasText:'performance'}).waitFor()
    assert.equal(await page.locator('.trend circle').count(), 2)
    await choose(page,'open',current)
    await page.getByRole('alert').filter({hasText:'performance'}).waitFor({state:'detached'})
  }
  await choose(page,'open',{...current,performanceHistory:Array(31).fill(measurement(26,10))})
  await page.getByRole('alert').filter({hasText:'performance history'}).waitFor()
  assert.equal(await page.locator('.trend circle').count(), 2)
})

test('Search timings compare the same input and exclude failed and older probes', async t => {
  const page = await open(t)
  const lookups = (day, ms, hash = 'e') => measurement(day, 30, {
    inputs:{...current.performance.inputs, search:hash.repeat(64)}, search:'success',
    searchSeconds:{regular:Array(7).fill(0.1),
      pure:[1,ms,ms,ms,ms,ms,2].map(n => n / 1000)}
  })
  const failed = lookups(29,10)
  failed.performance.search = 'failure'
  failed.performance.searchSeconds = null
  await choose(page,'open',{...snapshot, ...lookups(30,50),
    performanceHistory:[lookups(26,80),lookups(27,99,'a'),measurement(28,9),failed]})
  const cards = page.locator('.measures')
  await cards.getByText('vec.search_pure',{exact:true}).waitFor()
  assert.match(await cards.innerText(), /vec.search\s+100 ms/)
  assert.match(await cards.innerText(), /vec.search_pure\s+50 ms/)
  assert.match(await cards.innerText(), /−50% vs vec.search/)
  const trend = page.locator('.trend')
  await page.getByLabel('Trend metric').selectOption('searchPure')
  assert.equal(await trend.locator('circle').count(), 2)
  assert.match(await trend.innerText(), /80 ms → 50 ms/)
  await page.getByLabel('Trend metric').selectOption('search')
  assert.match(await trend.innerText(), /100 ms → 100 ms/)
  await choose(page,'open',{...snapshot, ...failed})
  await cards.getByText('Search probe failure').waitFor()
  assert.doesNotMatch(await cards.innerText(), /vec.search/)
})
