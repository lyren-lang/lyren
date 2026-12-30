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
const cases = snapshot.shards.flatMap(s => s.cases)
const pending = cases.filter(c => Object.values(c.claims).includes('pending'))

test('Piping the terminal view prints a plain overview without a compiler', () => {
  const summary = execFileSync('./x', ['tui', '.work/progress.json'], {
    encoding:'utf8', env:{...process.env, LYREN:'/not-installed'}
  })
  assert.ok(summary.includes(snapshot.caseCount.toLocaleString('en-US') + ' cases'))
  assert.ok(summary.includes(pending.length.toLocaleString('en-US') + ' cases'))
  assert.match(summary, /Linked issues/)
  assert.ok(!summary.includes('\x1b'))
})

test('The generator agrees with the cases and the manifest', async () => {
  const runner = new URL('../../lyren/.x/runner/', import.meta.url)
  const first = await readFile(new URL('shards.txt', runner), 'utf8')
  const last = await readFile(new URL('shards_2.txt', runner), 'utf8')
  const paths = (first + last).trim().split('\n')
  assert.deepEqual(snapshot.shards.map(s => s.source), paths)
  assert.equal(new Set(cases.map(c => c.id)).size, snapshot.caseCount)
  for (const status of ['pass','pending']) {
    const claims = cases.flatMap(c => Object.values(c.claims))
    assert.equal(snapshot.claims[status], claims.filter(s => s === status).length)
    for (const [phase, counts] of Object.entries(snapshot.phases)) {
      assert.equal(counts[status], cases.filter(c => c.claims[phase] === status).length)
    }
  }
  assert.equal(snapshot.rules.length, Object.values(snapshot.ruleCounts).reduce((a,b) => a+b))
})

async function open(t, url) {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  t.after(() => assert.deepEqual(errors, []))
  await page.goto(url.href)
  return page
}

async function choose(page, action, value) {
  const selected = page.waitForEvent('filechooser')
  await page.locator('[data-action=' + action + ']').click()
  await (await selected).setFiles({
    name: 'progress.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value))
  })
}

test('The offline dashboard drills down to the cases, rules and handoff', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  assert.deepEqual(await page.locator('.medals').evaluateAll(all => all.map(m => m.children.length)),
    [Object.keys(snapshot.phases).length, new Set(snapshot.shards.map(s => s.source.split('/')[0])).size])
  await page.getByText('Pending claims', {exact:true}).click()
  assert.match(await page.getByRole('status').innerText(), new RegExp('of ' + pending.length + ' cases'))
  await page.getByRole('searchbox').fill(pending[0].id)
  assert.equal(await page.locator('tbody code').first().innerText(), pending[0].id)
  await page.getByText('Reset', {exact:true}).click()
  await page.getByText('Next', {exact:true}).click()
  await page.getByRole('status').filter({hasText: /^26–/}).waitFor()
  assert.equal(await page.locator('tbody code').first().innerText(), cases[25].id)
  await page.getByText('Overview', {exact:true}).click()
  await page.getByText('Models only', {exact:true}).click()
  await page.locator('select[name=group]').waitFor()
  const model = snapshot.ruleCounts.model
  assert.equal(await page.locator('tbody tr').count(), Math.min(model,25))
  await page.getByText('Overview', {exact:true}).click()
  await page.locator('.area-links a').first().click()
  await page.locator('details[open]').waitFor()
  assert.equal(await page.locator('details').count(), snapshot.areas.length)
  for (const width of [390, 1360]) {
    await page.setViewportSize({width, height:850})
    for (const pageName of ['Overview', 'Rules', 'Cases', 'Work areas', 'Issues']) {
      await page.getByRole('navigation').getByText(pageName).click()
      await page.locator('nav [aria-current]').filter({hasText:pageName}).waitFor()
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    }
  }
})

test('The standalone viewer can open and compare files without any build tools', async t => {
  const page = await open(t, new URL('index.html', import.meta.url))
  await choose(page, 'open', snapshot)
  await page.locator('.wheel').waitFor()
  const base = structuredClone(snapshot)
  const c = base.shards.flatMap(s => s.cases).find(c => c.id === pending[0].id)
  const phase = Object.keys(c.claims).find(p => c.claims[p] === 'pending')
  c.claims[phase] = 'pass'
  for (const counts of [base.claims, base.phases[phase]]) {
    counts.pass++
    counts.pending--
  }
  await choose(page, 'compare', base)
  assert.equal(await page.locator('.facts a:has(i.clock) .diff').innerText(), '+1')
  assert.match(await page.locator('.flow').innerText(), /1 reopened · 0 newly added/)
  assert.ok(await page.locator('.medal .was').count() > 0)
  await page.locator('[data-action=clear]').click()
  assert.equal(await page.locator('.was').count(), 0)
  assert.equal(await page.locator('.flow').count(), 0)
  await choose(page, 'open', { ...snapshot, caseCount: 0 })
  await page.locator('[role=alert]:not(:empty)').waitFor()
  assert.equal(await page.locator('.wheel').count(), 1)
  const unsafe = structuredClone(snapshot)
  unsafe.areas[0].next = '[bad](javascript:alert(1)) <img src=x onerror=alert(1)>'
  await choose(page, 'open', unsafe)
  await page.locator('.area-links a').first().click()
  await page.locator('details[open]').waitFor()
  assert.equal(await page.locator('img, a[href^="javascript:"]').count(), 0)
  assert.match(await page.locator('details[open]').innerText(), /<img/)
})

test('The served viewer picks up a new JSON file on reload', async t => {
  const page = await open(t, new URL('about:blank'))
  await page.clock.install()
  let reads = 0
  let value = snapshot
  await page.route('http://localhost/**', route => {
    const path = new URL(route.request().url()).pathname.slice(1)
    if (path === 'progress.json') {
      reads++
      return route.fulfill({ json: value })
    }
    if (['index.html','style.css','snapshot.js','rings.js','performance.js','dashboard.js'].includes(path)) {
      return route.fulfill({ path: '.x/dashboard/' + path })
    }
    return route.abort()
  })
  await page.goto('http://localhost/index.html')
  await page.locator('.revision').filter({hasText:snapshot.revision.slice(0, 9)}).waitFor()
  await page.clock.fastForward(10000)
  assert.equal(reads, 1)
  assert.equal(await page.locator('#watch, [data-action=follow]').count(), 0)
  value = { ...snapshot, revision: 'b'.repeat(40) }
  await page.reload()
  await page.locator('.revision').filter({hasText:'bbbbbbbbb'}).waitFor()
  value = { ...snapshot, schemaVersion: 999 }
  await page.reload()
  await page.getByRole('alert').filter({hasText:'schemaVersion'}).waitFor()
  assert.equal(await page.locator('.wheel').count(), 0)
})

async function watchPage(t) {
  const page = await open(t, new URL('about:blank'))
  await page.setContent('<!doctype html><html lang="en" data-watch></html>')
  await page.clock.install({time:0})
  await page.clock.pauseAt(60000)
  await page.evaluate(() => {
    window.requests = []
    window.fetch = (path, options) => new Promise((resolve, reject) => {
      const tag = new Headers(options.headers).get('If-None-Match')
      requests.push([path, options.cache, tag])
      options.signal.addEventListener('abort', () => reject(options.signal.reason))
      window.reply = ({body, status, headers}) => {
        if (!status) reject(new TypeError('Disconnected'))
        else resolve(new Response(body, {status, headers}))
      }
    })
  })
  for (const name of ['snapshot.js', 'rings.js', 'performance.js', 'dashboard.js']) {
    await page.addScriptTag({path:'.x/dashboard/' + name})
  }
  const reply = (status, value, stale = false) => {
    const headers = {}
    if (value) headers.ETag = model.watchTag(value)
    if (stale) headers['X-Lyren-Stale'] = '1'
    return page.evaluate(answer => window.reply(answer),
      {status, headers, body:value ? JSON.stringify(value) : null})
  }
  const requests = () => page.evaluate(() => window.requests)
  const tick = () => page.clock.fastForward(3000)
  return {page, reply, requests, tick}
}

test('Watch retries serially and keeps the last valid revision when stale', async t => {
  const {page, reply, requests, tick} = await watchPage(t)
  const first = ['/progress.json', 'no-store', null]
  const next = ['/progress.json', 'no-store', model.watchTag(snapshot)]
  await tick()
  assert.deepEqual(await requests(), [first])
  await reply(503)
  await page.getByText(/Retrying/).waitFor()
  await tick()
  await page.clock.fastForward(15000)
  await tick()
  assert.deepEqual(await requests(), [first, first, first])
  await reply(200, snapshot, true)
  const revision = await page.locator('.revision').elementHandle()
  const status = page.getByRole('status', {name:'Updates'})
  assert.match(await status.innerText(), /Following origin\/main.*stale/i)
  const invalid = {...snapshot, revision:'d'.repeat(40), caseCount:-1}
  for (const [code, value] of [[304], [0], [200, invalid]]) {
    await tick()
    await reply(304)
    assert.equal(await status.innerText(), 'Following origin/main')
    await tick()
    await reply(code, value, code === 304)
    await status.filter({hasText:/stale/i}).waitFor()
  }
  await tick()
  assert.deepEqual((await requests()).slice(3), Array(7).fill(next))
  assert.ok(await revision.evaluate(node => node.isConnected))
  await reply(304)
  assert.equal(await status.innerText(), 'Following origin/main')
})

test('Watch recovers from a malformed shard path while Cases is open', async t => {
  const {page, reply, tick} = await watchPage(t)
  await reply(200, snapshot)
  await visit(page, 'Cases')
  const invalid = structuredClone({...snapshot, revision:'c'.repeat(64), issueLinks:[], issues:[]})
  invalid.shards[0].source = '/' + invalid.shards[0].source
  await tick()
  await reply(200, invalid)
  await page.getByRole('status', {name:'Updates'}).filter({hasText:/stale/i}).waitFor()
  await tick()
  await reply(200, {...snapshot, revision:'b'.repeat(64)})
  await page.locator('.revision').filter({hasText:'bbbbbbbbb'}).waitFor()
})

test('Watch shows an active topic even while its last shard is absent', async t => {
  const {page, reply, tick} = await watchPage(t)
  const base = {...snapshot, issueLinks:[], issues:[]}
  const first = base.shards.find(s => s.cases.length)
  const topic = first.source.split('/')[0]
  await reply(200, base)
  await visit(page, 'Cases')
  const menu = page.locator('select[name=topic]')
  await menu.selectOption(topic)
  const selected = menu.locator('option:checked')
  const label = await selected.innerText()
  const url = page.url()
  const update = structuredClone({...base, revision:'c'.repeat(40)})
  for (const shard of update.shards) {
    if (shard.source.split('/')[0] === topic) shard.source = 'moved/' + shard.source
  }
  await tick()
  await reply(200, update)
  await page.locator('.no-results').waitFor()
  assert.equal(await menu.inputValue(), topic)
  assert.equal(await selected.innerText(), topic + ' (unavailable)')
  await tick()
  await reply(200, base)
  await page.locator('tbody tr').first().waitFor()
  assert.equal(await selected.innerText(), label)
  assert.equal(page.url(), url)
})

test('Watch keeps work areas open or closed by name across a reorder', async t => {
  const {page, reply, tick} = await watchPage(t)
  const areas = ['One', 'Two "quoted"', 'Three'].map(area =>
    ({area, current:'Now', next:'Next'}))
  const base = {...snapshot, areas, issueLinks:[], issues:[]}
  await reply(200, base)
  await page.locator('.area-links a').first().click()
  const summary = page.locator('details summary')
  const opened = () => page.locator('details[open] summary').allTextContents()
  await page.locator('details[open]').waitFor()
  await summary.nth(0).click()
  await summary.nth(2).click()
  await summary.nth(1).click()
  await tick()
  await reply(200, {...base, revision:'b'.repeat(40), areas:[...areas].reverse()})
  await page.locator('.revision').filter({hasText:'bbbbbbbbb'}).waitFor()
  assert.ok(page.url().endsWith('#areas?area=2'))
  assert.deepEqual(await opened(), ['Three', 'Two "quoted"'])
  assert.equal(await page.locator('summary:focus').innerText(), 'Two "quoted"')
  await tick()
  await reply(200, {...base, revision:'c'.repeat(40), areas:areas.slice(1)})
  await page.locator('.revision').filter({hasText:'ccccccccc'}).waitFor()
  assert.ok(page.url().endsWith('#areas'))
  assert.deepEqual(await opened(), ['Two "quoted"', 'Three'])
})

test('Watch updates preserve the comparison, filters and search selection', async t => {
  const {page, reply, tick} = await watchPage(t)
  await reply(200, snapshot)
  await choose(page, 'compare', {...snapshot, revision:'c'.repeat(40)})
  await page.locator('aside').waitFor()
  await visit(page, 'Cases')
  await page.locator('select[name=status]').selectOption('pending')
  const input = page.getByRole('searchbox')
  await input.fill(pending[0].id)
  await input.evaluate(node => node.setSelectionRange(1, 3))
  const hash = page.url()
  const update = structuredClone(snapshot)
  update.revision = 'b'.repeat(40)
  const row = update.shards.flatMap(s => s.cases).find(c => c.id === pending[0].id)
  row.detail = 'Changed upstream'
  await tick()
  await reply(200, update)
  await page.locator('.revision').filter({hasText:'bbbbbbbbb'}).waitFor()
  assert.equal(await page.locator('tbody .detail').first().innerText(), row.detail)
  assert.equal(page.url(), hash)
  assert.match(await page.locator('aside').innerText(), /ccccccccc/)
  assert.equal(await page.locator('select[name=status]').inputValue(), 'pending')
  assert.equal(await input.inputValue(), pending[0].id)
  const selection = await input.evaluate(node =>
    [document.activeElement === node, node.selectionStart, node.selectionEnd])
  assert.deepEqual(selection, [true, 1, 3])
})

test('Opening a local snapshot pauses even an outstanding watch request', async t => {
  const {page, reply, requests, tick} = await watchPage(t)
  await reply(200, snapshot)
  await choose(page, 'open', {schemaVersion:999})
  await page.getByRole('alert').filter({hasText:'schemaVersion'}).waitFor()
  await tick()
  await choose(page, 'open', {...snapshot, revision:'b'.repeat(40)})
  const resume = page.getByRole('button', {name:'Follow origin/main'})
  await resume.waitFor()
  await reply(200, {...snapshot, revision:'d'.repeat(40)})
  await tick()
  assert.equal((await requests()).length, 2)
  assert.equal(await page.locator('.revision').innerText(), 'bbbbbbbbb')
  await resume.click()
  assert.deepEqual((await requests()).at(-1), ['/progress.json', 'no-store', null])
  await reply(200, snapshot)
  const current = snapshot.revision.slice(0, 9)
  await page.locator('.revision').filter({hasText:current}).waitFor()
  assert.equal(await resume.count(), 0)
})

test('The collector preserves direct, file, rule and work area links', async () => {
  const data = await readFile(new URL('../progress/issues.txt', import.meta.url), 'utf8')
  const direct = data.split('\n').filter(Boolean).map(line => {
    const [target, number] = line.split(' #')
    const kind = /^R\d{3}$/.test(target) ? 'rule' : 'case'
    return {number:Number(number), kind, target}
  })
  assert.deepEqual(snapshot.issueLinks.slice(0, direct.length), direct)
  const linked = (n, kind) => snapshot.issueLinks.filter(x => x.number === n && x.kind === kind)
    .map(x => x.target)
  assert.ok(linked(3114, 'case').includes('RUN.PROG.142'))
  assert.ok(linked(77, 'source').includes('inference/operators/groups.lyr'))
  assert.ok(linked(77, 'area').some(name => name.includes('Syntax')))
  const numeric = linked(71, 'rule')
  assert.ok(numeric.includes('R096') && numeric.includes('R141') && numeric.includes('R190'))
  assert.ok(!numeric.includes('R142'))
  assert.ok(linked(66, 'rule').includes('R141'))
})

test('Issues lead to the exact cases, rules and work areas', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  await page.getByRole('navigation').getByText('Issues').click()
  await page.getByRole('searchbox').fill('#3114')
  const row = page.getByRole('row').filter({hasText: '#3114'})
  assert.equal(await row.locator('a.external').first().getAttribute('href'),
    'https://github.com/ubugeeei-prod/lyren/issues/3114')
  await row.locator('a[href^="#cases?"]').first().click()
  await page.locator('tbody code').filter({hasText:'RUN.PROG.142'}).waitFor()
  await page.getByRole('navigation').getByText('Rules').click()
  await page.getByRole('searchbox', {name:/Rule/}).fill('#71')
  await page.locator('tbody code').filter({hasText:'R096'}).waitFor()
  await page.getByRole('navigation').getByText('Work areas').click()
  await page.getByRole('searchbox', {name:/Work area/}).fill('#77')
  assert.equal(await page.locator('details').count(), 1)
  assert.match(await page.locator('details summary').innerText(), /Syntax/)
})

test('Issue metadata is optional, validated and rendered as text', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  const legacy = { ...snapshot, issueLinks:undefined, issues:undefined }
  await choose(page, 'open', legacy)
  await page.locator('.issue-summary').waitFor({state:'detached'})
  await choose(page, 'open', { ...snapshot, issues:undefined })
  await page.locator('.issue-summary').filter({hasText:'unverified'}).waitFor()
  const issue = { number:3114, state:'OPEN', title:'<img src=x> Example' }
  await choose(page, 'open', { ...snapshot, issues:[issue] })
  await page.locator('.issue-summary').filter({hasText:'1 open'}).click()
  await page.locator('select[name=state]').selectOption('OPEN')
  assert.equal(await page.locator('tbody tr').count(), 1)
  assert.equal(await page.locator('img').count(), 0)
  assert.match(await page.locator('tbody').innerText(), /<img src=x>/)
  await page.locator('a[href*="scope=source"]').first().click()
  await page.locator('select[name=scope]').waitFor()
  const paths = snapshot.issueLinks.filter(x => x.number === 3114 && x.kind === 'source')
  const expected = snapshot.shards.filter(s => paths.some(x => x.target === s.source))
  assert.ok(expected.length > 0)
  assert.equal(await page.locator('tbody code').first().innerText(), expected[0].cases[0].id)
  await choose(page, 'open', { ...snapshot, issues:[{ ...issue, state:'passing' }] })
  await page.getByRole('alert').filter({hasText:'issue metadata'}).waitFor()
  await choose(page, 'open', { ...snapshot, issueLinks:[{number:0, kind:'rule', target:'R001'}] })
  await page.getByRole('alert').filter({hasText:'issue link'}).waitFor()
})

const names = ['Overview', 'Cases', 'Rules', 'Work areas', 'Issues']

async function visit(page, name) {
  await page.getByRole('navigation').getByText(name).click()
  await page.locator('nav [aria-current]').filter({hasText:name}).waitFor()
}

test('The page has the colors and faces of the site and loads nothing', async t => {
  const page = await open(t, new URL('about:blank'))
  await page.clock.install()
  const asked = []
  page.on('request', r => asked.push(r.url()))
  await page.goto(new URL('dashboard.html', work).href)
  await page.locator('.wheel').waitFor()
  await page.clock.fastForward(10000)
  assert.equal(await page.locator('#watch, [data-action=follow]').count(), 0)
  assert.deepEqual(asked.filter(x => !/^(data|blob):/.test(x)), [page.url()])
  const palette = await readFile(new URL('../../site/ui/palette.css', import.meta.url), 'utf8')
  for (const [, name, value] of palette.matchAll(/(--[a-z]+): (.+);/g)) {
    assert.equal(await page.evaluate(name => getComputedStyle(document.documentElement)
      .getPropertyValue(name), name), value)
  }
  const faces = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).sort()
  })
  assert.deepEqual(faces, ['Bodoni', 'DM', 'Plex'])
  assert.ok(await page.evaluate(() => {
    const { backgroundImage } = getComputedStyle(document.querySelector('.mark'))
    return backgroundImage.startsWith('url("data:image/svg+xml')
  }))
})

// The least contrast of the visible texts, each against the nearest ground.
const faintest = () => {
  const parts = color => color.match(/[\d.]+/g).map(Number)
  const light = color => {
    const [r, g, b] = parts(color).map(v => v / 255)
      .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    return .2126 * r + .7152 * g + .0722 * b + .05
  }
  const ground = node => {
    if (!node) return getComputedStyle(document.documentElement).backgroundColor
    const color = getComputedStyle(node).backgroundColor
    return parts(color)[3] === 0 ? ground(node.parentElement) : color
  }
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let least = [21, '']
  while (texts.nextNode()) {
    const node = texts.currentNode.parentElement
    const text = texts.currentNode.data.trim()
    if (!text || node.closest('script, style, option, title, :disabled') ||
      !node.checkVisibility()) continue
    const { color, fill } = getComputedStyle(node)
    const [a, b] = [light(node.closest('svg') ? fill : color), light(ground(node))]
    const ratio = Math.max(a, b) / Math.min(a, b)
    if (ratio < least[0]) least = [ratio, text]
  }
  return least
}

test('Every text has the contrast of WCAG AA on the screen and on paper', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  await page.emulateMedia({reducedMotion:'reduce'})
  for (const name of names) {
    await page.emulateMedia({media:'screen'})
    await visit(page, name)
    for (const media of ['screen', 'print']) {
      await page.emulateMedia({media})
      const [ratio, text] = await page.evaluate(faintest)
      assert.ok(ratio >= 4.5, `${name}, ${media}: ${ratio.toFixed(2)} for ${text}`)
    }
  }
})

test('Shapes tell the states apart without their colors', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  const image = kind => page.locator('.facts i.' + kind)
    .evaluate(node => getComputedStyle(node).backgroundImage)
  assert.equal(await image('check'), 'none')
  assert.match(await image('clock'), /radial-gradient/)
  const dots = await page.locator('.wheel .close').evaluateAll(paths =>
    paths.map(path => path.getAttribute('d')).join(''))
  assert.equal(dots.match(/M/g)?.length ?? 0, snapshot.claims.pending)
  const { both, one, model, none } = snapshot.ruleCounts
  const count = selector => page.locator('.sky ' + selector).count()
  assert.equal(await count('a'), snapshot.rules.length)
  assert.equal(await count('path:not(.ray)'), both + one)
  assert.equal(await count('path.ray'), one)
  assert.equal(await count('circle.model'), model)
  assert.equal(await count('circle.none'), none)
})

test('A ring shows the share, and one pending claim keeps it open', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  const { pass, pending: waiting } = snapshot.claims
  const share = await page.locator('.wheel .share').textContent()
  assert.ok(Math.abs(parseFloat(share) - 100 * pass / (pass + waiting)) <= .1)
  const last = structuredClone(snapshot)
  const claims = last.shards.flatMap(s => s.cases).map(c => c.claims)
  for (const all of claims) for (const phase of Object.keys(all)) all[phase] = 'pass'
  const left = claims.findIndex(all => all.check)
  claims[left].check = 'pending'
  for (const [phase, counts] of Object.entries(last.phases)) {
    counts.pass += counts.pending - (phase === 'check')
    counts.pending = Number(phase === 'check')
  }
  last.claims = { pass:pass + waiting - 1, pending:1 }
  await choose(page, 'open', last)
  await page.getByRole('heading', {name:'1 claim to go.'}).waitFor()
  assert.equal(await page.locator('.wheel .share').textContent(), '99.9%')
  const medal = name => page.locator('.medal').filter({hasText:name}).first()
  assert.match(await medal('Type checking').innerText(), /1 to go/)
  assert.match(await medal('Type checking').locator('text').textContent(), /^99\.9%$/)
  assert.match(await medal('Native code').innerText(), /Complete/)
  const gap = name => medal(name).locator('.done').evaluate(path => {
    const [a, b] = [path.getPointAtLength(0), path.getPointAtLength(path.getTotalLength())]
    return Math.hypot(a.x - b.x, a.y - b.y)
  })
  assert.ok(await gap('Type checking') > 2)
  assert.ok(await gap('Native code') < .1)
})

test('The keyboard reaches the content and keeps its place on a new page', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  const focus = () => page.evaluate(() => document.activeElement.textContent.trim())
  await page.keyboard.press('Tab')
  assert.equal(await focus(), 'Skip to content')
  assert.ok((await page.locator('.skip').boundingBox()).y >= 0)
  await page.keyboard.press('Enter')
  assert.equal(await focus(), await page.locator('h1').innerText())
  await page.keyboard.press('Tab')
  assert.match(await focus(), /Passing claims/)
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle)
  assert.equal(ring, 'solid')
  await page.getByRole('navigation').getByText('Rules').focus()
  await page.keyboard.press('Enter')
  await page.getByRole('heading', {name:'Rules'}).waitFor()
  assert.equal(await focus(), 'Rules')
})

test('Nothing moves for a reader who asks for less motion', async t => {
  const page = await open(t, new URL('about:blank'))
  const moving = () => page.evaluate(() => document.getAnimations().length > 0)
  for (const [reducedMotion, expected] of [['no-preference', true], ['reduce', false]]) {
    await page.emulateMedia({reducedMotion})
    await page.goto(new URL('dashboard.html', work).href)
    assert.equal(await moving(), expected)
    await page.goto('about:blank')
  }
})

test('Long titles, a snapshot without cases and one without gaps fit a phone', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  const long = 'averyveryverylongwordwithoutanyspace'.repeat(8) + ' and words'.repeat(40)
  const wordy = structuredClone(snapshot)
  wordy.issues = wordy.issueLinks.map(x => x.number)
    .filter((n, i, all) => all.indexOf(n) === i)
    .map(number => ({ number, state:'OPEN', title:long }))
  wordy.rules[0].title = long
  wordy.areas[0].next = long
  const none = { pass:0, pending:0 }
  const rule = { ...snapshot.rules[0], accepts:null, rejects:null }
  const bare = { ...snapshot, caseCount:0, claims:none, issueLinks:[], issues:[],
    shards:[{ source:'types/empty.lyr', cases:[] }], rules:[rule],
    areas:[{ area:'Area', current:'', next:'' }],
    ruleCounts:{ both:0, one:0, model:0, none:1 },
    phases:Object.fromEntries(Object.keys(snapshot.phases).map(k => [k, none])) }
  const whole = structuredClone(snapshot)
  for (const c of whole.shards.flatMap(s => s.cases)) {
    for (const phase of Object.keys(c.claims)) c.claims[phase] = 'pass'
  }
  for (const counts of [whole.claims, ...Object.values(whole.phases)]) {
    counts.pass += counts.pending
    counts.pending = 0
  }
  for (const [value, title] of [[wordy, /claims to go/], [bare, /No claims/],
    [whole, /Every claim passes/]]) {
    await page.setViewportSize({width:1360, height:850})
    await choose(page, 'open', value)
    await page.getByRole('heading', {level:1}).filter({hasText:title}).waitFor()
    for (const name of names) {
      await visit(page, name)
      for (const width of [320, 390, 800, 1101, 1360]) {
        await page.setViewportSize({width, height:850})
        const wide = await page.evaluate(() => document.documentElement.scrollWidth)
        assert.equal(wide, width, name)
      }
    }
    await visit(page, 'Overview')
  }
})

test('A server at the root of the repository finds the snapshot in .work', async t => {
  const page = await open(t, new URL('about:blank'))
  await page.route('http://localhost/**', route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/.work/progress.json') return route.fulfill({ json: snapshot })
    if (/^\/(\.x\/dashboard|site)\/(?!.*progress\.json)/.test(pathname)) {
      return route.fulfill({ path: '.' + pathname })
    }
    return route.fulfill({ status:404, body:'' })
  })
  await page.goto('http://localhost/.x/dashboard/index.html')
  await page.locator('.wheel').waitFor()
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement)
    .backgroundColor), 'rgb(12, 12, 17)')
})

test('Performance compares matching hosts and distinguishes missing probes', async t => {
  const page = await open(t, new URL('index.html', import.meta.url))
  const perf = {
    revision:snapshot.revision, run:'123', host:'Linux x86_64 · CPU · 32 CPUs',
    native:'success', resources:'success', timing:'skipped',
    program:{bytes:1234, peakKiB:null, samples:7, medianNs:3e6, minNs:2e6, maxNs:4e6},
    buildKiB:{miss:3072, hit:768}, tools:[{name:'lsp_check', bytes:120, limit:128}]
  }
  const current = {...snapshot, performance:perf}
  await choose(page, 'open', current)
  const panel = page.locator('.performance')
  await panel.waitFor()
  assert.match(await panel.innerText(), /3 ms/)
  assert.match(await panel.innerText(), /7 runs/)
  assert.match(await panel.innerText(), /timing skipped/i)
  assert.doesNotMatch(await panel.innerText(), /0 KiB/)
  await panel.locator('summary').filter({hasText:'Tool size'}).click()
  assert.match(await panel.innerText(), /8 B left/)
  const base = {...perf, program:{...perf.program, medianNs:4e6}}
  await choose(page, 'compare', {...snapshot, performance:base})
  await panel.getByText('−25%').waitFor()
  await choose(page, 'compare', {...snapshot, performance:{...base, host:'different'}})
  await panel.getByText(/different hosts/i).waitFor()
  assert.doesNotMatch(await panel.innerText(), /−25%/)
  await choose(page, 'open', {...snapshot, performance:{...perf, revision:'0'.repeat(40)}})
  await page.getByRole('alert').filter({hasText:'performance'}).waitFor()
  assert.match(await panel.innerText(), /different hosts/i)
  const seconds = {miss:[.007,.009,.005], hit:[.001,.002], dag:[.015]}
  await choose(page, 'open', {...snapshot, performance:{...perf, timing:'success', seconds}})
  await panel.getByText('1.5 ms', {exact:true}).waitFor()
  assert.match(await panel.innerText(), /7 ms/)
  for (const width of [320, 390, 1360]) {
    await page.setViewportSize({width, height:850})
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await choose(page, 'open', {...snapshot, performance:undefined})
  await panel.waitFor({state:'detached'})
})

test('A failed probe cannot publish measurements or replace the last good report', async t => {
  const page = await open(t, new URL('index.html', import.meta.url))
  const perf = {
    revision:snapshot.revision, run:'12', host:'<b>local</b>', tools:[],
    native:'failure', resources:'cancelled', timing:'skipped'
  }
  await choose(page, 'open', {...snapshot, performance:perf})
  const panel = page.locator('.performance')
  await panel.getByText('Native probe failure').waitFor()
  assert.match(await panel.innerText(), /<b>local<\/b>/)
  for (const extra of [{buildKiB:{miss:20,hit:10}}, {timing:'success', seconds:{miss:[]}},
    {run:'<img>'}, {tools:[{name:'cli', bytes:300, limit:0}]}]) {
    await choose(page, 'open', {...snapshot, performance:{...perf,...extra}})
    await page.getByRole('alert').filter({hasText:'performance'}).waitFor()
    assert.match(await panel.innerText(), /Native probe failure/)
    await choose(page, 'open', {...snapshot, performance:perf})
    await page.locator('[role=alert]:empty').waitFor({state:'attached'})
  }
})
