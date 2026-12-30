// The terminal host translates a validated snapshot and key presses for tui.lyr. It
// puts the lyre of ./x boot beside the overview if that boot has built its painter.
// No HTML, package dependencies or network access.
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { emitKeypressEvents } from 'node:readline'
import { stdin, stdout } from 'node:process'
import model from './snapshot.js'

const { readSnapshot, phases, category, evidence, states, issueUrl, plain,
  references, referenceCounts, fmt, percent, total } = model
const clean = s => String(s).replace(/[\p{Cc}\p{Cf}]/gu, ' ')
const field = (s, width) => clean(s).padEnd(width)
const { LC_ALL, LC_CTYPE, LANG, LYREN_MOTION } = process.env
const glyphs = /utf-?8/i.test(LC_ALL || LC_CTYPE || LANG)
const bits = stdout.isTTY ? stdout.getColorDepth() : 1
// The painter and the page have forms for no color, for 256 and for all of them.
const depth = bits > 8 ? 2 : bits > 4 ? 1 : 0
const still = LYREN_MOTION === 'reduced'
const names = numbers => [...numbers || []].map(n => '#' + n).join(' ')

// A string as in ./x boot, thick for what passes and thin for what waits. Neither part
// vanishes by rounding.
function string({ pass, pending }, pair) {
  if (!pass && !pending) return ' '.repeat(17)
  const thick = Math.round(pass * 16 / (pass + pending))
  const n = Math.min(pending ? 15 : 16, Math.max(pass ? 1 : 0, thick))
  return pair[0].repeat(n) + pair[1].repeat(16 - n) + ' '
}

function overview(d, pair) {
  const rows = []
  const add = (label, value, jump) => rows.push([field(label, 19) + value, jump])
  add('Conformance cases', `${fmt(d.caseCount)} cases in ${d.shards.length} files`, '2')
  add('Pending claims', `${fmt(d.claims.pending)} across ${fmt(d.waiting)} cases`, '2@pending')
  add('Passing claims', `${fmt(d.claims.pass)} / ${fmt(total(d.claims))} recorded`, '2@pass')
  for (const [key, label] of Object.entries(phases)) {
    const row = d.phases[key]
    add(label, string(row, pair) + field(percent(row.pass, total(row)), 8)
      + field(fmt(row.pass), 6) + 'pass   ' + fmt(row.pending) + ' pending', '2@' + key)
  }
  for (const [key, label] of Object.entries(evidence)) {
    add(label, `${d.groups[key]} / ${d.rules.length} rules`, '3@' + key)
  }
  add('Work areas', `${d.areas.length} areas with next steps`, '4')
  if (d.backlog) {
    const { total, labels, bugs } = d.backlog
    add('Open issues', `${fmt(total)}   ${labels.get('bug') || 0} bugs` +
      `   T0 ${bugs.t0}   T1 ${bugs.t1}   T2 ${bugs.t2}`, '0')
  }
  add('Linked issues', `${d.tickets.size}   ${d.issueSummary}`, '5')
  return rows
}

// Rows are page, destination with optional query, exact tags, label and detail.
// No user text can introduce a field, row or terminal control sequence.
function encode(d, heading, summary) {
  const lines = [heading]
  const add = (page, label, detail = '', tags = '', jump = '0') =>
    lines.push(`${page}${clean(jump)}\t${tags.trim()}\t${clean(label)}\t${clean(detail)}`)
  for (const [label, jump] of summary) add(1, label, '', '', jump)
  for (const c of d.cases.values()) {
    const direct = names(d.links.case.get(c.id))
    const files = names(d.links.source.get(c.path))
    const source = c.path + (files ? '  File issues ' + files : '')
    const claims = new Set([...Object.keys(c.claims), ...Object.values(c.claims)])
    const tags = [direct, files.replaceAll('#','%'), ...[...claims].map(s => '@' + s)]
    add(2, field(c.id, 24) + (direct && direct + '  ') + c.detail, source, tags.join(' '))
  }
  for (const rule of d.rules) {
    const ids = names(d.links.rule.get(rule.id))
    add(3, rule.id + '   ' + field(evidence[category(rule)], 15) + rule.title,
      `${ids}  Accepts  ${rule.accepts || '-'}    Rejects  ${rule.rejects || '-'}`.trim(),
      ids + ' @' + category(rule))
  }
  for (const area of d.areas) {
    const ids = names(d.links.area.get(area.area))
    add(4, plain(area.area) + '   ' + ids,
      'Next  ' + plain(area.next) + '    On main  ' + plain(area.current), ids)
  }
  for (const t of d.tickets.values()) {
    const id = '#' + t.number
    const counts = referenceCounts(t).map(([, label]) => label).join('   ')
    add(5, field(id, 8) + field(states[t.state], 13) + (t.title || references(t)[0]),
      issueUrl(t.number) + '   ' + counts, id, '6' + id)
  }
  // An issue about a file gets one file row, irrespective of its case count.
  for (const [path, numbers] of d.links.source) {
    add(6, 'File   ' + path, names(numbers), names(numbers), '2' + path)
  }
  return Buffer.from(lines.join('\n') + '\n')
}

const keys = { up:1, down:2, left:4, right:5, pageup:6, pagedown:7, backspace:8,
  tab:9, return:13, escape:27, home:11, end:12 }

// The painter of ./x boot, with one string for each phase of the snapshot. It takes a
// line for each order and ends a frame by leaving the synchronized mode of terminals.
// .x/lyre/painter.lyr lists the orders. The picture has 14 to 27 rows and stands right
// of the overview.
const left = 76, synchronized = '\x1b[?2026l'

function lyre(program, d) {
  const stdio = ['ignore', 'ignore', 'ignore', 'pipe', 'pipe', 'pipe']
  const child = spawn(program, { stdio })
  const [, , , orders, picture, answers] = child.stdio
  const strings = Object.keys(phases).map(key => d.phases[key])
  let text = '', shown = '', room = null, page = '', row = -1
  let ready = false, busy = false, late = false, moves = 0, timer = null
  const gone = () => { child.killed = true; clearTimeout(timer); flush('') }
  for (const stream of [child, orders, picture, answers]) stream.on('error', gone)
  child.on('exit', gone)
  answers.resume()

  // The page and the picture go out together, so that neither flickers.
  function flush(frame) {
    if (page + frame) stdout.write(page + frame)
    page = ''
  }
  function ask() {
    late = busy
    if (busy || child.killed || !room) return
    busy = true
    // Ending a turn at once puts the sway back, so that the picture at rest stays put.
    orders.write(!still ? 'f\n' : ready ? 'e 0\nq\n' : 'q\n')
  }
  picture.setEncoding('utf8').on('data', part => {
    text += part
    const end = text.lastIndexOf(synchronized)
    if (end < 0) return
    const frame = text.slice(0, end + synchronized.length)
    text = text.slice(end + synchronized.length)
    busy = false
    ready = true
    // The painter counts columns from the left edge of its picture.
    flush(room === null ? '' : `\x1b[${room};${left}H` + frame.replace(/\x1b\[(\d+)G/g,
      (_, column) => `\x1b[${Number(column) + left - 1}G`))
    // A hand on the strings for the last frames, so that they come to rest.
    if (moves === 24) orders.write('h 18\n')
    // A page that came during a frame has gone over it, so paint again.
    if (late) return ask()
    if (!still && moves-- > 0) timer = setTimeout(ask, 30)
  })

  // Tell the layout, and forget the last picture because the page went over it.
  function show(frame, next) {
    const free = (stdout.rows >= 28 ? 2 : 0) + 8
    const wide = Math.min(56, stdout.columns - left)
    const high = Math.min(27, stdout.rows - free, wide >> 1)
    if (!next || child.killed || high < 14) {
      room = null
      page += frame
      return flush('')
    }
    const layout = `c 0 ${wide} 0 ${strings.length} ${depth} ${high} ${wide}`
    if (layout !== shown) {
      orders.write(layout + '\n' + strings.map(({ pass, pending }, i) =>
        `s ${i} ${!pass ? 'w' : pending ? 'r' : 'd'}\n`).join(''))
      shown = layout
      moves = 48
    }
    orders.write('r\n')
    const string = next - 5
    if (!still && row !== next && strings[string]?.pass) {
      orders.write(`h 0\np ${string} ${12 + next * 7 % 24} 32\n`)
      moves = Math.max(moves, 70)
    }
    row = next
    room = free - 4
    page += frame
    if (!ready) flush('')
    clearTimeout(timer)
    ask()
  }
  return { show, stop: () => { room = null; clearTimeout(timer); orders.end('x\n') } }
}

async function display(program, data, art) {
  const child = spawn(program, { stdio:['pipe', 'pipe', 'inherit'] })
  const send = key => {
    const event = Buffer.alloc(12)
    event.writeUInt32LE(key)
    event.writeUInt32LE(stdout.columns || 80, 4)
    event.writeUInt32LE(stdout.rows || 24, 8)
    child.stdin.write(event)
  }
  const resize = () => send(0)
  const press = (s, key) => {
    if (key.ctrl && ['c','d'].includes(key.name)) send(3)
    else if (Object.hasOwn(keys, key.name)) send(keys[key.name])
    else if (s && /^[ -~]$/.test(s)) send(s.charCodeAt(0))
  }
  // A zero byte ends a page, and the byte after it says what the lyre does.
  let rest = Buffer.alloc(0)
  child.stdout.on('data', part => {
    rest = Buffer.concat([rest, part])
    for (let end; (end = rest.indexOf(0)) >= 0 && end + 1 < rest.length;) {
      const page = rest.toString('utf8', 0, end)
      if (art) art.show(page, rest[end + 1])
      else stdout.write(page)
      rest = rest.subarray(end + 2)
    }
  })
  const head = Buffer.alloc(12)
  head.writeUInt32LE(data.length)
  head.writeUInt32LE(depth ? 1 : 0, 4)
  head.writeUInt32LE(glyphs ? 1 : 0, 8)
  child.stdin.on('error', e => { if (e.code !== 'EPIPE') throw e })
  child.stdin.write(head)
  child.stdin.write(data)
  resize()
  stdout.on('resize', resize)
  stdin.on('keypress', press)
  const end = () => child.stdin.end()
  stdin.on('end', end)
  try {
    return await new Promise((resolve, reject) => {
      child.on('error', reject)
      child.on('exit', code => resolve(code ?? 1))
    })
  } finally {
    art?.stop()
    stdout.off('resize', resize)
    stdin.off('keypress', press)
    stdin.off('end', end)
  }
}

const [, , file, program, painter] = process.argv
const live = program && stdin.isTTY && stdout.isTTY && process.env.TERM !== 'dumb'
let active = false
function restore() {
  if (!active) return
  active = false
  stdin.setRawMode(false)
  stdin.pause()
  stdout.write('\x1b[0m\x1b[?25h\x1b[?1049l')
}

try {
  do {
    const d = readSnapshot(readFileSync(file, 'utf8'))
    const heading = ['progress', d.revision.slice(0,9), clean(d.generatedAt),
      'recorded claims'].join(', ')
    const summary = overview(d, live && glyphs ? '━─' : '=-')
    if (!live) {
      console.log('Lyren  ' + heading + '\n' + summary.map(([text]) => text).join('\n'))
      break
    }
    if (!active) {
      emitKeypressEvents(stdin)
      stdin.setRawMode(true)
      active = true
      process.on('exit', restore)
      for (const signal of ['SIGINT','SIGTERM','SIGHUP']) process.on(signal, () => process.exit(1))
      stdout.write('\x1b[?1049h\x1b[?25l')
    }
    const art = painter && glyphs ? lyre(painter, d) : null
    const status = await display(program, encode(d, heading, summary), art)
    if (status !== 42) {
      process.exitCode = status
      break
    }
  } while (true)
} catch (error) {
  restore()
  console.error('Cannot open progress snapshot. ' + clean(error.message))
  process.exitCode = 1
} finally {
  restore()
}
