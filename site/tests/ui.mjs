import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const published = process.env.LYREN_PUBLIC || 'site/public'
const file = path => readFileSync(resolve(published, path), 'utf8')

test('keyboard selection keeps tabs, visible panels and focus synchronized', async () => {
  const document = { documentElement: { lang: 'en' }, querySelector: () => null }
  const context = { document, TextEncoder, TextDecoder, WebAssembly }
  const script = file('ui.js').replace(/^import .*$/m, '')
  const client = file('client.js')
  runInNewContext((client + '\n' + script).replaceAll('export ', ''), context)
  const wasm = new WebAssembly.Module(readFileSync(resolve(published, 'client.wasm')))
  const app = await context.createClient(wasm)
  class Element extends EventTarget {
    setAttribute(key, value) { this[key] = String(value) }
    focus() { document.activeElement = this }
  }
  const [list, a, b, one, two] = Array.from({ length: 5 }, () => new Element())
  list.children = [a, b]
  context.attachTabs(app, { children: [list, one, two] })
  assert.equal(a.tabIndex, 0)
  assert.equal(two.hidden, true)
  a.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowLeft' }))
  assert.equal(document.activeElement, b)
  assert.equal(a['aria-selected'], 'false')
  assert.equal(b['aria-selected'], 'true')
  assert.deepEqual([one.hidden, two.hidden], [true, false])
  b.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Home' }))
  assert.equal(document.activeElement, a)
  assert.deepEqual([a.tabIndex, b.tabIndex], [0, -1])
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
    const init = { key: 'ArrowRight', [modifier]: true }
    const event = Object.assign(new Event('keydown', { cancelable: true }), init)
    a.dispatchEvent(event)
    assert.equal(event.defaultPrevented, false, modifier)
    assert.equal(document.activeElement, a, modifier)
    assert.equal(a['aria-selected'], 'true', modifier)
  }
  app.dispose()
})

test('the gallery copies each published component and refuses an HTML page', async () => {
  const names = [...file('ui/index.html').matchAll(/data-copy="([^"]+)"/g)].map(m => m[1])
  assert.ok(names.length)
  const copied = []
  let reply
  const context = {
    document: { querySelector: () => null }, setTimeout() {}, clearTimeout() {},
    navigator: { clipboard: { writeText: async text => { copied.push(text) } } },
    fetch: async () => ({ ok: true, text: async () => reply })
  }
  const script = file('ui.js').replace(/^import .*$/m, '').replaceAll('export ', '')
    .replace('const gallery', 'var gallery')
  runInNewContext(script, context)
  context.gallery = { dataset: { copied: 'Copied', download: 'Download' } }
  async function press(source) {
    reply = source
    const parentElement = { querySelector: () => ({ href: '' }) }
    const button = { textContent: 'Copy source', parentElement }
    context.copyButton(button)
    await button.onclick()
    return button.textContent
  }
  for (const name of names) {
    const source = file(`ui/${name}.lyr`)
    assert.equal(await press(source), 'Copied', name)
    assert.equal(copied.pop(), source, name)
  }
  assert.equal(await press('<!doctype html>'), 'Download')
  assert.deepEqual(copied, [])
})

for (const [root, label] of [['', 'Core Team'], ['ja/', 'コアチーム']]) {
  test(`primary navigation and home footer link to ${label}`, () => {
    const href = `/${root}contributors/`
    const link = `<a href="${href}">${label}</a>`
    const paths = ['', 'contributors/', 'learn/reading/', 'learn/hello/',
      'playground/', 'ui/']
    for (const path of paths) {
      const page = file(root + path + 'index.html')
      const nav = page.match(/<nav id="primary"[^>]*>([\s\S]*?)<\/nav>/)?.[1]
      assert.ok(nav, root + path)
      const current = [...nav.matchAll(/href="([^"]+)" aria-current="page"/g)]
      const active = path ? [`/${root}${path}`] : []
      assert.deepEqual(current.map(m => m[1]), active, root + path)
      const links = nav.match(/<a href="[^"]*\/contributors\/"[^>]*>[^<]*<\/a>/g)
      const expected = path === 'contributors/'
        ? `<a href="${href}" aria-current="page">${label}</a>` : link
      assert.deepEqual(links, [expected], root + path)
      if (!path) {
        const footer = page.match(/<footer>([\s\S]*?)<\/footer>/)?.[1]
        assert.ok(footer?.includes(link), root + 'footer')
      }
    }
  })
}

const team = ['ubugeeei', 'mizchi', 'wogikaze', 't3tra-dev']
const repository = 'https://github.com/lyren-lang/lyren'
const contributors = ['ryoppippi', 'kazupon', 'wattanx', 'naokihaba', 'takymt', 'tanahiro2010']
const handles = { 't3tra-dev': 't3tra_x', wattanx: 'pontaxx', takymt: 'tarte_engineer' }
const photo = 'https://pbs.twimg.com/profile_images/2507664307/viccruw2m1zb0xkkisil_400x400.jpeg'

for (const ja of [false, true]) {
  const root = ja ? 'ja/' : ''
  const title = ja ? 'コアチーム' : 'Core Team'
  const others = ja ? 'コントリビューター' : 'Contributors'
  const sponsor = ja ? 'スポンサーになる' : 'Sponsor'
  const work = ja ? '主な貢献' : 'Selected work'

  test(`${title} groups profiles and links only public Sponsors listings`, () => {
    const html = file(root + 'contributors/index.html')
    assert.ok(html.includes(`<title>${title} &middot; Lyren</title>`))
    assert.ok(html.includes(`<h1>${title}</h1>`))
    const sections = html.split(`<h2 class="others">${others}</h2>`)
    assert.equal(sections.length, 2)
    for (const [section, names, level] of [[sections[0], team, 2], [sections[1], contributors, 3]]) {
      const entries = section.split(`<h${level}><a href="https://github.com/`).slice(1)
      assert.equal(entries.length, names.length)
      for (const [i, name] of names.entries()) {
        const entry = entries[i]
        assert.ok(entry.startsWith(name + '">'), name)
        const image = name === 'mizchi' ? photo : `https://avatars.githubusercontent.com/${name}?s=192`
        assert.ok(entry.includes(`<img src="${image}"`), name)
        const profiles = entry.match(/<ul class="profiles">([\s\S]*?)<\/ul>/)[1]
        const anchors = /<a href="(https:[^"]+)"\s+aria-label="([^"]+)"(?: title="([^"]+)")?>(.*?)<\/a>/gs
        const links = [...profiles.matchAll(anchors)].map(([, href, label, title, body]) => {
          const text = body.replace(/<svg [^>]*aria-hidden="true".*?<\/svg>/s, '').trim()
          if (href.startsWith('https://github.com/sponsors/')) assert.equal(text, sponsor)
          if (title || href.startsWith('https://github.com/sponsors/')) {
            assert.match(body, /<svg [^>]*aria-hidden="true"[^>]*>\s*<path /)
          }
          assert.ok(title || text)
          assert.equal(label, (title ?? text) + ' · ' + name)
          return { href, text: title ?? text }
        })
        assert.equal(links.length, profiles.match(/<a /g).length)
        assert.ok(links.some(({ href, text }) =>
          href === 'https://x.com/' + (handles[name] ?? name) && text === 'X'), name)
        const sponsors = links.filter(({ href }) => href.startsWith('https://github.com/sponsors/'))
        assert.deepEqual(sponsors, name === 'takymt' ? [] :
          [{ href: `https://github.com/sponsors/${name}`, text: sponsor }])
        const [visible, details] = entry.split('<details>')
        assert.ok(details?.includes('</details>'), name)
        const lead = visible.match(/<p>([^<]+)<\/p>\s*$/)[1].trim()
        assert.match(lead, ja ? /^[^．]+．$/ : /^.+\.$/)
        if (!ja) assert.ok(!lead.includes('. '), name)
        assert.ok(!visible.includes('/lyren/commit/'))
        const body = details.split('</details>')[0]
        assert.ok(body.includes(`<summary aria-label="${work} · ${name}">${work}</summary>`))
        assert.match(body, /<p>[^<]+<\/p>\s*<ul class="work">/)
        assert.ok(body.includes(`href="${repository}/commits/main/?author=${name}"`))
        assert.ok(body.match(/\/lyren\/commit\/[a-f0-9]{12}"/g).length >= 4)
      }
    }
    assert.equal(html.match(/href="https:\/\/github.com\/sponsors\//g).length, 9)
    const commits = [...html.matchAll(/href="([^"]+\/lyren\/commit\/[a-f0-9]{12})"/g)]
    assert.equal(commits.length, 59)
    for (const [, url] of commits) assert.ok(url.startsWith(repository + '/commit/'))
  })
}

test('only the two team pages extend the default image policy', () => {
  const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')
  const rules = headers.trim().split('\n\n').filter(rule => rule.includes('Content-Security-Policy'))
  const policy = rules[0].split('\n')[1]
  assert.ok(policy.includes("img-src 'self';"))
  const images = `img-src 'self' https://avatars.githubusercontent.com ${photo};`
  const extended = policy.replace("img-src 'self';", images)
  assert.deepEqual(rules.slice(1), ['/contributors/', '/ja/contributors/'].map(path =>
    path + '\n  ! Content-Security-Policy\n' + extended))
})
