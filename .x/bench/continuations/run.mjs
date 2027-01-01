// Builds the programs at each depth and times them in Chromium. See README.md.
import { execFileSync } from 'node:child_process'
import { copyFile, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'

const here = import.meta.dirname
const root = join(here, '../../..')
const { chromium } = createRequire(join(root, 'tests/compiler/wasm/poll/'))('playwright')
const depths = [0, 1, 2, 4, 8, 16, 32, 64]
const { WASM_AS = 'wasm-as', CHROMIUM } = process.env
const lyr = (await readFile(join(root, '.work/boot-path'), 'utf8')).trim()
const out = await mkdtemp(join(root, '.work/continuations.'))

// A state that waits has a finite size, so no function of the chain calls itself.
const deepen = (text, depth) => {
  const row = text.match(/let dive_0 : u32 -> u32 \/ (.*) :=/)[1]
  const levels = Array.from({ length: depth }, (_, k) => `
let dive_${k + 1} : u32 -> u32 / ${row} :=
  | n -> (
    let got := dive_${k} n;
    got ^ ${k + 1}
  )
`)
  return text.replace('dive_0 left', `dive_${depth} left`) + levels.join('')
}

const build = (mode, source, name) =>
  execFileSync(lyr, ['build', '--dialect', 'full', mode, '--js', source, '--out',
    join(out, `${name}.wasm`)], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] })

for (const name of ['turn', 'wait']) {
  execFileSync(WASM_AS, ['--all-features', join(here, `${name}.wat`), '-o',
    join(out, `${name}.wasm`)], { stdio: 'inherit' })
}
for (const name of ['wait', 'turn', 'quiet', 'once']) {
  const text = await readFile(join(here, `${name}.lyr`), 'utf8')
  for (const depth of depths) {
    const source = join(out, `${name}_${depth}.lyr`)
    await writeFile(source, deepen(text, depth))
    build('--wasm-poll', source, `${name}_poll_${depth}`)
    if (name === 'wait') build('--wasm-jspi', source, `${name}_jspi_${depth}`)
  }
}
await copyFile(join(here, 'page.mjs'), join(out, 'page.mjs'))

const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm' }
const server = createServer(async (request, response) => {
  const name = request.url.slice(1)
  response.setHeader('content-type', types[extname(name)] ?? 'text/html')
  response.end(extname(name) in types ? await readFile(join(out, name)) : '')
})
await new Promise(done => server.listen(0, '127.0.0.1', done))

const browser = await chromium.launch({
  executablePath: CHROMIUM,
  args: ['--js-flags=--wasm-wasmfx --no-liftoff'],
})
try {
  const page = await browser.newPage()
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  const rows = await page.evaluate(
    async options => (await import('/page.mjs')).default(options),
    { depths, samples: 15, warmups: 5 })
  console.log(`Chromium ${browser.version()}, ns for each turn, median (quartiles)`)
  console.log(['Case', ...depths].join('\t'))
  for (const name of new Set(rows.map(row => row.name))) {
    const cells = rows.filter(row => row.name === name)
      .map(({ median, low, high }) => `${median} (${low}–${high})`)
    console.log([name, ...cells].join('\t'))
  }
} finally {
  await browser.close()
  server.close()
}
