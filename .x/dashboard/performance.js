// Browser-only views of measurements. All snapshot input has passed readSnapshot.
'use strict'

const perfNumber = n => n.toLocaleString('en-US', {maximumFractionDigits:3})
const sameInput = (a,b,key) => a.inputs?.[key] === b.inputs?.[key]
const actionUrl = run => repo + '/actions/runs/' + run
const msSamples = xs => xs.map(t => t * 1000).sort((a,b) => a - b)
const median = xs => (xs[Math.floor((xs.length - 1) / 2)] +
  xs[Math.floor(xs.length / 2)]) / 2
const relative = (a,b) => (a / b - 1) * 100
function signed(n) {
  if (n === 0) return '0%'
  if (Math.abs(n) < .05) return '≈0%'
  return (n < 0 ? '−' : '+') + perfNumber(+Math.abs(n).toFixed(1)) + '%'
}

function performancePanel(p) {
  if (!p) return `<p class="hint">Performance · No measurements in this snapshot.
    Use Open JSON with progress.json from a
    <a class="external" ${away} href="${repo}/commit/${data.revision}/checks">resources run</a>.</p>
    ${awfyPanel()}`
  const prior = previous?.performance
  const mismatch = prior && prior.host !== p.host
  const base = mismatch ? null : prior
  const number = perfNumber
  const ms = value => number(value) + ' ms'
  const change = (value, old) => {
    if (!old || !value || value === old) return ''
    return `<small class="diff">${signed(relative(value,old))}</small>`
  }
  const row = (name, value, old, unit, note = '') => `<div class="measure">
    <span>${name}</span><b>${value == null ? 'Unavailable' :
      number(value) + ' ' + unit}</b>${change(value, old)}
    ${note && `<small>${note}</small>`}</div>`
  const spread = (runs, min, max, old) =>
    `${runs} runs · ${ms(min)} – ${ms(max)}${old ? ' · was ' + ms(old) : ''}`
  const timed = (id, name) => {
    const xs = msSamples(p.seconds[id])
    const old = base?.seconds && (id !== 'dag' || sameInput(base,p,'dag')) &&
      median(msSamples(base.seconds[id]))
    return row(name, median(xs), old, 'ms', spread(xs.length, xs[0], xs.at(-1), old))
  }
  const searches = () => {
    if (!p.search) return ''
    if (!p.searchSeconds) return `<p>Search probe ${p.search}</p>`
    const prior = base && sameInput(base,p,'search') && base.searchSeconds
    const regular = msSamples(p.searchSeconds.regular)
    const card = (key, name, xs, note = '') => {
      const old = prior && median(msSamples(prior[key]))
      return row(name, median(xs), old, 'ms', spread(xs.length, xs[0], xs.at(-1), old) + note)
    }
    const pure = msSamples(p.searchSeconds.pure)
    const delta = signed(relative(median(pure), median(regular)))
    return card('regular', 'vec.search', regular) +
      card('pure', 'vec.search_pure', pure, ` · ${delta} vs vec.search`)
  }
  const native = (name, field, input) => {
    const a = p[field]
    if (!a) return ''
    const b = base && sameInput(base,p,input) && base[field]
    const oldTime = b && b.medianNs / 1e6
    return row(name + ' · process', a.medianNs / 1e6, oldTime, 'ms',
      spread(a.samples, a.minNs / 1e6, a.maxNs / 1e6, oldTime)) +
      row(name + ' · executable', a.bytes, b?.bytes, 'B') +
      row(name + ' · peak RSS', a.peakKiB, b?.peakKiB, 'KiB')
  }
  const rss = p.buildKiB
  const sizes = new Map(base?.tools.map(t => [t.name, t.bytes]))
  const tools = [...p.tools].sort((a,b) => b.bytes / b.limit - a.bytes / a.limit)
  const tool = t => {
    const left = t.limit - t.bytes
    return `<div class="tool"><code>${esc(t.name)}</code>
      <span class="usage" aria-hidden="true"><i
        style="width:${Math.min(100, t.bytes * 100 / t.limit)}%"></i></span>
      <span>${fmt(t.bytes)} / ${fmt(t.limit)} B${change(t.bytes,sizes.get(t.name))}</span>
      <b>${fmt(Math.abs(left))} B ${left < 0 ? 'over' : 'left'}</b></div>`
  }
  const note = !previous ? '' : mismatch ? 'Different hosts. Card changes hidden.' :
    !base ? 'No measurements in the earlier snapshot.' :
    !sameInput(base,p,'mix') || !sameInput(base,p,'dag') ||
    (p.searchSeconds && base.searchSeconds && !sameInput(base,p,'search')) ||
    (p.full && base.full && !sameInput(base,p,'mixFull')) ?
      'Different benchmark inputs. Affected changes hidden.' :
    'Changes use comparable measurements in the earlier snapshot. Separate runs can vary.'
  return `<section class="performance panel" aria-label="Performance">
    <div class="panel-head"><h2>Performance</h2>
      <a class="external" ${away} href="${actionUrl(p.run)}">Run ${p.run}</a></div>
    <p class="hint">${esc(p.host)} · Median wall time with min–max range. ${note}</p>
    <div class="measures">
      ${native('Lyren full','full','mixFull')}
      ${p.program ? native('Lyren S0','program','mix') :
        `<p>Native probe ${p.native}</p>`}
      ${searches()}
      ${p.seconds ? timed('miss','Compiler build · miss') + timed('hit','Compiler build · hit')
        + timed('dag','Synthetic graph · 100k nodes') : `<p>Build and graph timing ${p.timing}</p>`}
      ${rss ? row('Build peak RSS · miss', rss.miss, base?.buildKiB?.miss, 'KiB') +
        row('Build peak RSS · hit', rss.hit, base?.buildKiB?.hit, 'KiB') :
        `<p>Build resources ${p.resources}</p>`}
    </div>
    <p class="hint">The native process runs the mix benchmark with startup and file I/O.
    Peak RSS comes from separate runs. ${source('.x/bench/README.md','Benchmarks')}</p>
    ${p.searchSeconds ? `<p class="hint">Both searches run the same two million
      ${source('.x/bench/std/search.lyr','random queries')} over 100,000 items.
      Repeated keys can favor vec.search.</p>` : ''}
    ${trendPanel(p)}
    ${peerPanel(p)}
    ${awfyPanel()}
    ${tools.length ? `<details><summary>Tool size budgets · ${tools.length} tools ·
      ${tools.filter(t => t.bytes > t.limit).length} over</summary>
      <div class="budgets">${tools.map(tool).join('')}</div></details>` : ''}
    </section>`
}

// Compare the same benchmark on the same runner class. A skipped probe has
// no sample, even when another job on the same day produced one.
const timeFor = key => p => p.seconds && median(msSamples(p.seconds[key]))
const metrics = {
  full:['Full process', 'ms', p => p.full && p.full.medianNs / 1e6, 'mixFull'],
  native:['S0 process', 'ms', p => p.program && p.program.medianNs / 1e6, 'mix'],
  search:['vec.search', 'ms', p => p.searchSeconds && median(msSamples(p.searchSeconds.regular)), 'search'],
  searchPure:['vec.search_pure', 'ms', p => p.searchSeconds && median(msSamples(p.searchSeconds.pure)), 'search'],
  miss:['Compiler build · miss', 'ms', timeFor('miss')],
  hit:['Compiler build · hit', 'ms', timeFor('hit')],
  dag:['Synthetic graph · 100k nodes', 'ms', timeFor('dag'), 'dag'],
  fullBytes:['Full executable', 'B', p => p.full?.bytes, 'mixFull'],
  fullPeak:['Full peak RSS', 'KiB', p => p.full?.peakKiB, 'mixFull'],
  bytes:['S0 executable', 'B', p => p.program?.bytes, 'mix'],
  peak:['S0 peak RSS', 'KiB', p => p.program?.peakKiB, 'mix'],
  missRSS:['Build peak RSS · miss', 'KiB', p => p.buildKiB?.miss],
  hitRSS:['Build peak RSS · hit', 'KiB', p => p.buildKiB?.hit]
}
let trendKey, trendDays = 7
const selectedMetric = p => trendKey || (p.full ? 'full' : 'native')

function historyWindow() {
  const end = Date.parse(data.generatedAt)
  const earliest = end - trendDays * 86400000
  const runs = new Map()
  const sources = [...(data.performanceHistory || []), ...(previous?.performanceHistory || []),
    ...comparisonRuns, previous, data]
  for (const source of sources) {
    if (!source?.performance) continue
    const {performance:r, generatedAt} = source
    const at = Date.parse(generatedAt)
    if (at > earliest && at <= end) runs.set(r.run, {at, r})
  }
  return [...runs.values()].sort((a,b) => a.at - b.at)
}

function series(rows, p, key) {
  const [,unit,read,input] = metrics[key]
  const points = []
  let host = 0, unavailable = 0, changed = 0
  for (const {at,r} of rows) {
    if (r.host !== p.host) { host++; continue }
    const value = read(r)
    if (value == null) { unavailable++; continue }
    if (input && !sameInput(p,r,input)) { changed++; continue }
    points.push({at, run:r.run, value})
  }
  const excluded = [host && (host === 1 ? '1 different host' : host + ' runs on other hosts'),
    changed && (changed === 1 ? '1 different input' : changed + ' runs with different inputs'),
    unavailable && unavailable + ' unavailable'].filter(Boolean).join(' · ')
  return {points, unit, excluded}
}

const runDate = at => new Date(at).toISOString().slice(0,16).replace('T',' ') + ' UTC'

function plot({points,unit,excluded}) {
  const n = points.length
  const missing = n && points.at(-1).run !== data.performance.run
  const note = `<p class="hint">${missing ? 'Current run unavailable. ' : ''}
    ${n} matching run${n === 1 ? '' : 's'}${excluded ?
    ' · Excluded ' + excluded : ''}. Use Compare to load earlier JSON files.</p>`
  if (n < 2) return `<p>${n ? 'One measurement. A trend needs two.' :
    'No matching measurements.'}</p>${note}`
  const label = value => perfNumber(value) + ' ' + unit
  const first = points[0], last = points.at(-1)
  const values = points.map(x => x.value)
  const low = Math.min(...values), high = Math.max(...values)
  const xy = v => [10 + 620 * (v.at - first.at) / (last.at - first.at || 1),
    high === low ? 63 : 112 - 98 * (v.value - low) / (high - low)]
  const path = points.map(v => xy(v).join(',')).join(' ')
  const nodes = points.map(v => {
    const [x,y] = xy(v)
    const title = runDate(v.at) + ' · ' + label(v.value) + ' · Run ' + v.run
    return `<a href="${actionUrl(v.run)}" ${away} aria-label="${title}">
      <title>${title}</title><circle cx="${x}" cy="${y}" r="5"/></a>`
  }).join('')
  return `<div class="plot-head"><p>${label(first.value)} → ${label(last.value)}
      <span class="diff">${signed(relative(last.value,first.value))}</span></p>
    <small>Range ${label(low)} – ${label(high)}</small></div>
    <svg viewBox="0 0 640 126" aria-label="Measurements over time">
      <path d="M10 14H630 M10 63H630 M10 112H630"/>
      <polyline points="${path}"/>${nodes}</svg>
    <div class="endpoints"><small>${runDate(first.at)}</small>
      <small>${runDate(last.at)}</small></div>${note}`
}

// These are candidates for a paired rerun. Never turn isolated CI times into
// a pass/fail decision, or attribute a change to the latest commit.
function increases(rows,p) {
  const changes = []
  for (const [key,[name]] of Object.entries(metrics)) {
    const {points,unit} = series(rows,p,key)
    const before = points.at(-2), now = points.at(-1)
    if (!before || now.run !== p.run || now.value <= before.value) continue
    const delta = relative(now.value,before.value)
    changes.push({name,unit,delta,before,now})
  }
  const list = changes.sort((a,b) => b.delta - a.delta).map(c =>
    `<li><a href="${actionUrl(c.before.run)}" ${away}>${c.name}</a>
      <span>${perfNumber(c.before.value)} → ${perfNumber(c.now.value)} ${c.unit}
      <b class="diff">${signed(c.delta)}</b></span></li>`).join('')
  return `<div class="increases"><h3>Increases to recheck</h3>
    <p class="hint">Current run against the preceding matching run for each metric.
    Follow a metric to its baseline.</p>
    ${list ? '<ul>' + list + '</ul>' : '<p class="hint">No comparable increases.</p>'}</div>`
}

function trendContent(p) {
  const rows = historyWindow()
  return `<div class="trend-body"><div>${plot(series(rows,p,selectedMetric(p)))}</div>
    ${increases(rows,p)}</div>`
}

function trendPanel(p) {
  const items = Object.entries(metrics).map(([id,[label]]) =>
    `<option value="${id}" ${selectedMetric(p) === id ? 'selected' : ''}>${label}</option>`)
  return `<section class="trend"><div class="panel-head"><h3>Trends</h3>
    <div class="trend-controls"><select aria-label="Trend metric">${items.join('')}</select>
      ${[7,30].map(d => `<button data-days="${d}" aria-pressed="${d === trendDays}">${d} days</button>`).join('')}
    </div></div>${trendContent(p)}</section>`
}

function bindPerformance() {
  const trend = $('.trend')
  if (trend) {
    const update = () => {
      for (const b of trend.querySelectorAll('[data-days]')) {
        b.setAttribute('aria-pressed', +b.dataset.days === trendDays)
      }
      $('.trend-body').outerHTML = trendContent(data.performance)
    }
    $('.trend select').onchange = event => { trendKey = event.target.value; update() }
    for (const b of trend.querySelectorAll('[data-days]')) {
      b.onclick = () => { trendDays = +b.dataset.days; update() }
    }
  }
  if ($('.awfy select')) $('.awfy select').onchange = event => {
    awfyTarget = event.target.value
    $('.awfy-results').innerHTML = awfyResults()
  }
}

const multiple = n => perfNumber(+n.toFixed(2)) + '×'

function comparisonTable(labels, rows) {
  const head = labels.map(label => `<th scope="col">${esc(label)}</th>`)
  const body = rows.map(row => '<tr>' + row.map((cell,i) =>
    `<td data-side="${esc(labels[i])}">${esc(cell)}</td>`).join('') + '</tr>')
  return `<div class="table-wrap"><table><thead><tr>${head.join('')}</tr></thead>
    <tbody>${body.join('')}</tbody></table></div>`
}

function peerPanel(p) {
  if (!p.program) return ''
  const names = {rust:'Rust', go:'Go', zig:'Zig'}
  const baseline = p.full || p.program
  const label = p.full ? 'Lyren full' : 'Lyren S0'
  const row = (name,x) => [name, perfNumber(x.medianNs / 1e6) + ' ms',
    multiple(baseline.medianNs / x.medianNs), fmt(x.bytes) + ' B',
    x.peakKiB ? fmt(x.peakKiB) + ' KiB' : 'Unavailable', x.samples]
  const rows = [row(label,baseline)]
  if (p.full) rows.push(row('Lyren S0',p.program))
  for (const [id,name] of Object.entries(names)) {
    if (p.peers?.[id]) rows.push(row(name,p.peers[id]))
  }
  if (rows.length === 1) return ''
  return `<section class="peers"><h3>Native process by implementation</h3>
    <p class="hint">Same run and verified workload, including startup and file I/O.
    Above 1× means ${label} took longer.</p>
    ${comparisonTable(['Program','Median',label + ' / peer','Executable','Peak RSS','Runs'],
      rows)}</section>`
}

// The archive has its own timing boundary and cannot enter the CI time series.
const awfyLanguages = ['C++','Rust','Go','Zig','MoonBit','Node']
let awfyTarget = 'Rust'
function readAwfy() {
  const archive = document.getElementById('awfy-archive')?.textContent || ''
  const [heading, conditions, ...blocks] = archive.trim().split(/\n\s*\n/)
  const date = heading.match(/^## Results on (.+)$/)?.[1].trim()
  const header = `| Benchmark | Lyren | ${awfyLanguages.join(' | ')} |`
  const table = blocks.find(block => block.startsWith(header + '\n'))
  if (!date || !conditions || !table) return
  const [,divider,...lines] = table.split('\n')
  if (!/^\|(?: *:?-{3,}:? *\|){8}$/.test(divider)) return
  if (!lines.every(line => /^\| `[^`|]+` \|.*\|$/.test(line))) return
  const rows = lines
    .map(line => line.split('|').slice(1,-1).map(x => x.trim()))
    .map(([name,...times]) => ({name:name.slice(1,-1), times:times.map(Number)}))
  if (rows.length !== 12 || new Set(rows.map(x => x.name)).size !== rows.length ||
      rows.some(x => x.times.length !== 1 + awfyLanguages.length ||
        x.times.some(t => !Number.isFinite(t) || t <= 0))) return
  return {date, conditions, rows}
}

const awfy = readAwfy()

function awfyResults() {
  const column = awfyLanguages.indexOf(awfyTarget) + 1
  const {rows} = awfy
  const ratios = rows.map(({times}) => times[0] / times[column])
  const mean = Math.exp(ratios.reduce((sum,r) => sum + Math.log(r),0) / ratios.length)
  return `<p>Geometric mean across ${rows.length} workloads
    <b class="diff">${multiple(mean)}</b></p>
    ${comparisonTable(['Benchmark','Lyren (ms)',awfyTarget + ' (ms)','Lyren / peer'],
      rows.map(({name,times},i) => [name,times[0],times[column],multiple(ratios[i])]))}`
}

function awfyPanel() {
  if (!awfy) return ''
  const options = awfyLanguages.map(lang =>
    `<option ${lang === awfyTarget ? 'selected' : ''}>${lang}</option>`)
  return `<details class="awfy">
    <summary>Are We Fast Yet? · ${awfy.rows.length} workloads · Archive · ${esc(awfy.date)}</summary>
    <p class="hint">${esc(awfy.conditions)}
    Above 1× means Lyren took longer.
    <a class="external" ${away} href="${repo}/blob/main/.x/bench/awfy/README.md">Method</a></p>
    <label>Compare Lyren with <select>${options.join('')}</select></label>
    <div class="awfy-results">${awfyResults()}</div></details>`
}
