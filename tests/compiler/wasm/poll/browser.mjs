// Only serve the generated modules and fixtures.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { after, test } from 'node:test'
import { chromium, firefox, webkit } from 'playwright'

const dir = mkdtempSync('.work/browser-poll-')
after(() => rmSync(dir, { recursive: true, force: true }))
const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
const files = new Map()
for (const name of ['stream', 'parallel', 'byte_stream', 'write']) {
  const parallel = name === 'parallel'
  const input = parallel ? 'stream' : name
  const source = readFileSync('tests/compiler/wasm/poll/' + input + '.lyr', 'utf8')
  const path = dir + '/' + name
  const program = parallel ? source
    .replace('async, future', 'async, future, scope, spawn')
    .replace('-> receive 0', `-> with (scope 2) (
    let first := spawn (future (u32 40));
    let x := first.await;
    let a := spawn (future (x + 2));
    let b := receive 0;
    (a.await, b)
  )`) : source
  writeFileSync(path + '.lyr', program)
  execFileSync(lyr, [
    'build', '--dialect', 'full', '--wasm-poll', '--js', ...(parallel ? ['--workers'] : []),
    path + '.lyr', '--out', path + '.wasm',
  ])
  for (const suffix of parallel ? ['.js', '.wasm', '.worker.js'] : ['.js', '.wasm']) {
    files.set('/' + name + suffix, readFileSync(path + suffix))
  }
}

const data = Buffer.from('あ𠮷\0'.repeat(10000))
const binary = Buffer.alloc(70001, 255)
const server = createServer((req, res) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
  if (req.url === '/') return res.setHeader('Content-Type', 'text/html').end('<!doctype html>')
  if (files.has(req.url)) {
    const type = req.url.endsWith('.js') ? 'text/javascript' : 'application/wasm'
    return res.setHeader('Content-Type', type).end(files.get(req.url))
  }
  if (req.url === '/text') {
    res.write(data.subarray(0, 2))
    return setImmediate(() => res.end(data.subarray(2)))
  }
  if (req.url === '/bytes') return res.end(binary)
  if (req.url === '/unfinished') return res.write('partial')
  res.writeHead(404).end()
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
after(() => {
  server.close()
  server.closeAllConnections()
})

for (const engine of [chromium, firefox, webkit]) {
  test(engine.name() + ' fetch, workers and cancellation', { timeout: 30000 }, async t => {
    const browser = await engine.launch()
    t.after(() => browser.close())
    const page = await browser.newPage()
    const children = []
    page.on('worker', worker => children.push(new URL(worker.url()).pathname))
    await page.goto('http://127.0.0.1:' + server.address().port)
    const results = await page.evaluate(async () => {
      const stream = await import('/stream.js')
      const parallel = await import('/parallel.js')
      const bytes = await import('/byte_stream.js')
      const from = (url, chunks = stream.textChunks) => chunks(async ({ signal }) => {
        const response = await fetch(url, { signal })
        return response.ok ? response.body : { errno: response.status }
      })
      const imports = { read_chunk: from('/text') }
      const single = await stream.run({ imports })
      const pair = await parallel.run({ imports })
      const read_chunk = from('/bytes', open =>
        bytes.byteChunks(open, { coalesce: true }))
      const raw = await bytes.run({ imports: { read_chunk } })
      // Even without a signal, let the page run a task during a stream of
      // already-resolved replies. Bound the stream so starvation fails at EOF.
      let ready = false, reads = 0
      const chunk = new Uint8Array(4096)
      await bytes.run({ imports: { async read_chunk() {
        if (++reads === 1) setTimeout(() => { ready = true }, 0)
        return ready || reads > 256 ? new Uint8Array() : chunk
      } } })
      if (!ready || reads > 256) throw new Error('Reached EOF before the page timer ran')
      const copy = await import('/write.js')
      let size = 0, writes = 0, closed = false
      const output = new WritableStream({
        write(chunk) {
          if (!chunk.every(b => b === 255)) throw new Error('Corrupt output')
          size += chunk.length
          writes++
        },
        close() { closed = true },
      })
      const sink = copy.byteSink(() => output)
      const copied = await copy.run({
        imports: { read_chunk, send: sink.write, finish: sink.close },
      })
      const missing = await stream.run({ imports: { read_chunk: from('/missing') } })
      const stop = new AbortController()
      const next = from('/unfinished')
      let calls = 0, lifetime
      const task = stream.run({
        signal: stop.signal,
        imports: { read_chunk(options) {
          lifetime = options.lifetime
          const result = next(options)
          if (++calls === 2) stop.abort(new Error('page closed'))
          return result
        } },
      })
      const cancelled = await task.catch(error => error === stop.signal.reason)
      return [single, pair, raw, copied, size, writes, closed, output.locked,
        missing, cancelled, lifetime.aborted]
    })
    assert.deepEqual(results, [
      'value ok ' + data.length + '\n', 'value (42, ok ' + data.length + ')\n',
      'value ok ' + binary.length + '\n', 'value ok ' + binary.length + '\n',
      binary.length, Math.ceil(binary.length / 4096), true, false,
      'value err 404\n', true, true,
    ])
    assert.deepEqual(children, ['/parallel.worker.js'])
  })
}
