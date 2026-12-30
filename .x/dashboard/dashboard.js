// Static client for progress.json. Embedded, served and user-selected snapshots
// all cross the same validation boundary. No source files or Git access needed.
'use strict'

const logo = '<i class="mark"></i>'
const esc = v => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
const url = (page, args) => '#' + page + (args ? '?' + new URLSearchParams(args) : '')
const link = (page, label, args) =>
  `<a class="more" href="${esc(url(page, args))}">${esc(label)}</a>`
const away = 'target="_blank" rel="noopener"'
const source = (path, label) => `<a class="external" ${away}
  href="${repo}/blob/${data.revision}/${esc(path)}">${esc(label)}</a>`
const watchMode = document.documentElement.hasAttribute('data-watch')
let data, previous, watch
let comparisonRuns = []
const root = document.createElement('div')
root.className = 'enter'
document.body.append(root)
const $ = selector => root.querySelector(selector)
const date = d => new Date(d.generatedAt).toLocaleString('en-GB', {
  timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit'
}) + ' UTC'
const short = d => d.revision.slice(0, 9)

function delta(value, base) {
  if (!previous) return ''
  if (base == null) return '<small class="diff">new</small>'
  const change = value - base
  if (!change) return ''
  return `<small class="diff">${change > 0 ? '+' : ''}${fmt(change)}</small>`
}

const actions = `<button data-action="open">Open JSON</button>
  <button data-action="compare">Compare</button>
  <button data-action="download">Download JSON</button>`

function watchLabel() {
  if (!watchMode) return ''
  if (!watch) return `Local JSON ·
    <button class="more" data-action="follow">Follow origin/main</button><br>`
  return `<b id="watch" role="status" aria-label="Updates">${watch.message}</b><br>`
}

function render() {
  const [key, query] = location.hash.slice(1).split('?')
  const page = has(pages, key) ? key : 'overview'
  const nav = Object.entries(pages).map(([id, name]) =>
    `<a href="#${id}" ${page === id ? 'aria-current="page"' : ''}>${name}</a>`).join('')
  document.title = (page === 'overview' ? 'Progress' : pages[page]) + ' · Lyren'
  root.innerHTML = `
    <a class="skip" href="#${page}" data-action="skip">Skip to content</a>
    <header class="mast wrap"><a href="#overview" class="word">${logo}Lyren</a>
    <nav aria-label="Primary">${nav}</nav><a class="revision" ${away}
    href="${repo}/commit/${data.revision}">${short(data)}</a></header>
    <main><section class="cover wrap">
    <p class="eyebrow">${watchLabel()}Snapshot of ${date(data)}</p>
    ${page === 'overview' ? headline() : `<h1 tabindex="-1">${pages[page]}</h1>
    <div class="actions">${actions}</div>`}</section>
    <div class="wrap"><div role="alert"></div>
    ${previous ? `<aside>Changes from ${date(previous)} · ${short(previous)}.
    A line across a ring shows its share there.
    <button data-action="clear">Clear comparison</button></aside>` : ''}
    <div id="view"></div></div></main>
    <footer><span>Coverage reflects declared claims in the working tree.</span>
    ${source('.x/coverage.md','Evidence guide')}
    <a href="${repo}/actions" ${away}>CI runs</a>
    <a href="${repo}" ${away}>GitHub</a></footer>`
  if (page === 'overview') {
    $('#view').innerHTML = overview()
    bindPerformance()
    pluck($('.wheel'))
  } else explorer(page, new URLSearchParams(query))
}

// How far is it? The ring says it before any word does. The first question behind that
// is whether main is green, and a file cannot know. Lead to the commit where CI answers.
function headline() {
  const { pass, pending } = data.summary
  const title = !(pass + pending) ? 'No claims yet.' :
    !pending ? 'Every claim passes.' :
    fmt(pending) + (pending > 1 ? ' claims to go.' : ' claim to go.')
  const facts = [['check', 'pass', 'Passing claims', pass, previous?.summary.pass],
    ['clock', 'pending', 'Pending claims', pending, previous?.summary.pending]]
  return `<div class="says"><h1 tabindex="-1">${title}</h1>
    <p class="lede">A claim is what a case expects of one compiler phase. Is main green?
    Only a run can tell, so ask the checks of <code>${short(data)}</code>.</p>
    <div class="facts">${facts.map(([type, status, name, value, base]) =>
      `<a href="#cases?status=${status}"><i class="${type}"></i><span>${name}</span>
      <b>${fmt(value)}${delta(value, base)}</b></a>`).join('')}
      <a href="#cases"><i></i><span>Conformance cases</span>
      <b>${fmt(data.caseCount)}${delta(data.caseCount, previous?.caseCount)}</b></a></div>
    <div class="actions"><a class="paper" ${away}
    href="${repo}/commit/${data.revision}/checks">See the checks</a>${actions}</div></div>
    ${wheel()}`
}

// Count case/phase pairs. A new pending claim and a reopened one both increase
// the headline, but only the latter used to pass.
function claimChanges() {
  let resolved = 0, reopened = 0, added = 0, removed = 0
  for (const c of data.cases.values()) {
    const before = previous.cases.get(c.id)?.claims
    for (const [phase, status] of Object.entries(c.claims)) {
      if (status === 'pending') {
        if (before?.[phase] === 'pass') reopened++
        if (!before?.[phase]) added++
      } else if (before?.[phase] === 'pending') resolved++
    }
  }
  for (const c of previous.cases.values()) {
    for (const [phase, status] of Object.entries(c.claims)) {
      if (status === 'pending' && !data.cases.get(c.id)?.claims[phase]) removed++
    }
  }
  return `<p class="flow">Pending claims · ${fmt(resolved)} now pass · ${fmt(reopened)}
    reopened · ${fmt(added)} newly added · ${fmt(removed)} removed</p>`
}

function overview() {
  return `${previous ? claimChanges() : ''}
    ${openIssuesPanel()}
    ${dialectPanel()}
    ${performancePanel(data.performance)}
    <div class="grid shares">${phaseRings()}${topicRings()}</div>
    ${ruleSky()}
    <div class="grid ${data.tickets.size ? 'work' : ''}">
    ${data.tickets.size ? openWork() : ''}
    <section class="panel"><div class="panel-head"><h2>Next steps</h2>
      ${link('areas', 'All ' + data.areas.length + ' areas')}</div>
      <div class="area-links">${data.areas.map((a, i) => `<a href="#areas?area=${i}">
      <b>${esc(plain(a.area))}</b>
      <span>${esc(plain(a.next).replaceAll('`', ''))}</span></a>`).join('')}
      </div></section></div>`
}

function dialectPanel() {
  const counts = data.sourceDialects
  if (!counts) return ''
  const { full, s0, configurations, unresolved } = counts
  const files = full + s0 + configurations + unresolved
  const row = (label, key) =>
    `<span>${label} <b>${fmt(counts[key])}${delta(counts[key], previous?.sourceDialects?.[key])}</b></span>`
  return `<section class="panel dialects" aria-label="Lyren dialects">
    <div class="panel-head"><h2>Full dialect <b>${percent(full, files)}</b></h2>
    <small>${fmt(files)} tracked .lyr files including fixtures ·
      ${source('.x/languages/README.md#tracked-lyren-dialects', 'How we count')}</small></div>
    <div class="breakdown">
      ${row('Full', 'full')}${row('S0 sources', 's0')}
      ${row('S0 configurations', 'configurations')}${row('Unresolved', 'unresolved')}
    </div></section>`
}

function openIssuesPanel() {
  const counts = data.backlog, before = previous?.backlog
  if (!counts) return ''
  function metric(title, filter, value) {
    const q = 'is:issue is:open' + (filter ? ' ' + filter : '')
    const diff = before ? delta(value(counts), value(before)) : ''
    return `<a ${away} href="${repo}/issues?q=${encodeURIComponent(q)}">${title}
      <b>${fmt(value(counts))}${diff}</b></a>`
  }
  const byLabel = (name, title) =>
    metric(title, 'label:' + name, c => c.labels.get(name) || 0)
  const tiers = Object.keys(counts.bugs).map(tier =>
    metric(tier.toUpperCase(), 'label:bug label:' + tier, c => c.bugs[tier]))
  return `<section class="panel backlog" aria-label="Open issues">
    <div class="panel-head"><h2>${metric('Open issues', '', c => c.total)}</h2>
    <small>GitHub · An issue can have several labels</small></div>
    <div class="breakdown"><div class="bugs">
      ${byLabel('bug', 'Bugs')}
      <div role="group" aria-label="Bugs by priority">${tiers.join('')}</div>
    </div><div class="types">
      ${byLabel('enhancement', 'Enhancements')}
      ${byLabel('question', 'Questions')}
      ${byLabel('performance', 'Performance')}
      ${byLabel('research', 'Research')}
      ${byLabel('experiments', 'Experiments')}
      ${byLabel('documentation', 'Documentation')}
      ${metric('Unlabeled', 'no:label', c => c.unlabeled)}
    </div></div></section>`
}

function collectHint() {
  const fields = data.backlog ? 'linked issue titles and states' : 'issue counts, titles and states'
  return `Run <code>./x progress --github</code> for ${fields}.`
}

// What is in work. A snapshot that was made offline has no titles and no states.
function openWork() {
  const known = [...data.tickets.values()].some(t => t.state !== 'UNKNOWN')
  const weight = t => Object.values(t.refs).reduce((n, set) => n + set.size, 0)
  const list = [...data.tickets.values()].filter(t => !known || t.state === 'OPEN')
    .sort((a, b) => weight(b) - weight(a))
  const rows = list.slice(0, 9).map(t => `<a
    href="${esc(url('issues', { q: '#' + t.number }))}"><code>#${t.number}</code>
    <span>${esc(t.title || references(t)[0])}</span></a>`).join('')
  const note = !known ? collectHint() :
    list.length ? '' : 'No linked issue is open.'
  return `<section class="panel"><div class="panel-head"><h2>In work</h2>
    <a class="issue-summary" href="#issues"><small>${data.tickets.size} linked issues ·
    ${data.issueSummary}</small></a></div><div class="issue-list">${rows}</div>
    ${note && `<p class="note">${note}</p>`}</section>`
}

function phaseRings() {
  const rings = Object.entries(phases).map(([key, label]) =>
    medal(label, data.phases[key], previous?.phases[key], url('cases', { phase: key })))
  return `<section class="panel"><div class="panel-head"><h2>By phase</h2>
    ${link('cases', 'All cases')}</div>
    <div class="medals">${rings.join('')}</div></section>`
}

// The topic with the most left to do, for its size, comes first.
function topicRings() {
  const share = t => total(t) ? t.pass / total(t) : 1
  const rings = [...data.topics.values()].sort((a, b) => share(a) - share(b))
    .map(t => medal(esc(named(t.key)), t, previous?.topics.get(t.key),
      url('cases', { topic: t.key, ...t.pending && { status: 'pending' } })))
  return `<section class="panel"><div class="panel-head"><h2>By topic</h2>
    ${link('cases', 'All pending', { status: 'pending' })}</div>
    <div class="medals">${rings.join('')}</div></section>`
}

function ruleSky() {
  const { rules, groups } = data
  const wide = 24, high = Math.ceil(rules.length / wide)
  const sky = rules.map((rule, i) => `<a tabindex="-1"
    href="${esc(url('rules', { q: rule.id }))}"
    transform="translate(${i % wide * 20 + 10} ${(i / wide | 0) * 20 + 10})">
    <title>${esc(`${rule.id} ${rule.title}. ${evidence[category(rule)]}.`)}</title>
    <rect class="hit" x="-10" y="-10" width="20" height="20"/>
    ${glyphs[category(rule)]}</a>`).join('')
  const rows = Object.entries(evidence).map(([key, label]) => `
    <a href="#rules?group=${key}">
    <span class="dot">${star(key)}${label}</span>
    <b>${groups[key]}${delta(groups[key], previous?.groups[key])}</b>
    <small>${percent(groups[key], rules.length)}</small></a>`).join('')
  return `<section class="panel evidence"><div class="panel-head">
    <h2>Rules with evidence</h2>
    ${link('rules', 'All ' + rules.length + ' rules')}</div>
    ${ruleRing()}
    <div class="legend">${rows}<p class="hint">Compiler evidence counts acceptance and
    rejection separately. Each star of the map is a rule of the specification, in
    order.</p></div>
    <svg class="sky" viewBox="0 0 ${wide * 20} ${high * 20}"
    aria-hidden="true">${sky}</svg></section>`
}

// The handoff contains inline links and code. Keep raw HTML inert and only
// follow repository links, even when someone opens an untrusted JSON file.
function inline(text) {
  return esc(text.replaceAll('\\|', '|')).replace(
    /\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`/g, (_, label, path, code) => {
      if (code) return `<code>${code}</code>`
      const href = path.startsWith('../') ?
        `${repo}/${path.endsWith('/') ? 'tree' : 'blob'}/${data.revision}/${path.slice(3)}` : path
      if (!href.startsWith(repo + '/')) return label
      return `<a class="external" href="${href}" target="_blank" rel="noopener">${label}</a>`
    })
}

function select(name, label, options, params) {
  const value = params.get(name)
  const choices = Object.entries(options)
  if (value && !has(options, value)) choices.push([value, value + ' (unavailable)'])
  const items = choices.map(([id, option]) => `<option
    value="${esc(id)}" ${value === id ? 'selected' : ''}>${esc(option)}</option>`)
  return `<select name="${name}" aria-label="${label}"><option value="">${label}</option>
    ${items.join('')}</select>`
}

function issueBadges(kind, target) {
  const numbers = data.links[kind].get(target)
  if (!numbers) return ''
  return `<div class="badges">${[...numbers].map(n =>
    `<a class="tag" href="${url('issues',{q:'#'+n})}"
      title="${esc(data.tickets.get(n).title || 'Linked issue')}">#${n}</a>`).join('')}</div>`
}

function issueRow(ticket) {
  const { number, state, title } = ticket
  const destinations = { case:'cases', source:'cases', rule:'rules', area:'areas' }
  const links = referenceCounts(ticket).map(([kind, label]) => {
    const args = { q:'#' + number }
    if (destinations[kind] === 'cases') args.scope = kind
    return link(destinations[kind], label, args)
  })
  return `<tr><td><a class="external" target="_blank" rel="noopener"
    href="${issueUrl(number)}">#${number}</a>
    ${esc(title || references(ticket)[0])}</td>
    <td><span class="tag ${state}">${states[state]}</span></td>
    <td class="targets">${links.join(' ')}</td></tr>`
}

function explorer(page, params) {
  const topics = [...data.topics.keys()].map(k => [k, named(k)])
  const filters = {
    cases: select('phase', 'All phases', phases, params) +
      select('status', 'Any status', {pass:'Pass', pending:'Pending'}, params) +
      select('topic', 'All topics', Object.fromEntries(topics), params) +
      select('scope', 'All links', {case:'Case links', source:'File links'}, params),
    rules: select('group', 'All evidence',
      {compiler:'Compiler evidence', ...evidence}, params),
    areas: source('.github/START_HERE.md', 'Handoff notes'),
    issues: select('state', 'Any state', states, params)
  }
  const placeholder = {cases:'ID, file, claim or #issue', rules:'Rule, witness or #issue',
    areas:'Work area or #issue', issues:'Issue number, title or linked item'}
  $('#view').innerHTML = `${page === 'issues' ? openIssuesPanel() : ''}<section class="panel">
    ${page === 'issues' ? `<div class="issue-note">
      <b>${data.tickets.size} linked issues</b> ${data.issueSummary}
      ${data.issues?.length ? '' : '<p>' + collectHint() + '</p>'}
      <p>Add a line such as <code>RUN.PROG.142 #3114</code> to
      <code>.x/progress/issues.txt</code> and refresh the snapshot.</p></div>` : ''}
    <form class="filters"><label><input type="search" name="q"
      aria-label="${placeholder[page]}" placeholder="${placeholder[page]}"
      value="${esc(params.get('q') || '')}"></label>${filters[page]}
      <button type="reset">Reset</button></form><div id="results"></div></section>`
  const form = $('.filters')
  const change = () => {
    const values = new URLSearchParams(new FormData(form))
    for (const [k,v] of [...values]) if (!v) values.delete(k)
    history.replaceState(null, '', '#' + page + (values.size ? '?' + values : ''))
    results(page, values)
  }
  form.oninput = change
  form.onsubmit = e => e.preventDefault()
  form.onreset = e => {
    e.preventDefault()
    for (const control of form.querySelectorAll('input,select')) control.value = ''
    change()
  }
  results(page, params)
}

function results(page, params) {
  const q = (params.get('q') || '').trim().toLowerCase()
  const matches = str => str.toLowerCase().includes(q)
  const phase = params.get('phase'), status = params.get('status'), topic = params.get('topic')
  const group = params.get('group')
  const scope = params.get('scope'), state = params.get('state')
  const number = /^#\d+$/.test(q) ? Number(q.slice(1)) : null
  const related = (kind, target) => {
    const set = data.links[kind].get(target)
    return number === null ? !!set : set?.has(number)
  }
  let rows, heading, format
  if (page === 'cases') {
    rows = [...data.cases.values()].filter(c => {
      if (topic && topic !== c.topic) return false
      if (number === null && !matches(c.id + ' ' + c.path + ' ' + c.detail)) return false
      if ((scope || number !== null) && !(scope !== 'source' && related('case', c.id)) &&
        !(scope !== 'case' && related('source', c.path))) return false
      return Object.entries(c.claims).some(([p,s]) =>
        (!phase || phase === p) && (!status || s === status))
    })
    heading = ['Case', 'Phase claims', 'Source']
    format = c => {
      const tags = Object.entries(c.claims).map(([p,s]) =>
        `<span class="tag ${s}"><i class="${s === 'pass' ? 'check' : 'clock'}"></i>
        ${phases[p]} · ${s}</span>`).join('')
      return `<tr><td><code>${esc(c.id)}</code>${issueBadges('case',c.id)}</td>
        <td>${tags}<div class="detail">${esc(c.detail)}</div></td>
        <td>${source('lyren/.x/tests/' + c.path, c.path)}
        ${issueBadges('source',c.path)}</td></tr>`
    }
  } else if (page === 'rules') {
    rows = data.rules.filter(r => (!group || group === category(r) ||
      (group === 'compiler' && ['both','one'].includes(category(r)))) &&
      (number === null ? matches([r.id, r.title, r.accepts, r.rejects].join(' '))
        : related('rule', r.id)))
    heading = ['Rule', 'Evidence', 'Accepts', 'Rejects']
    format = r => `<tr>
      <td><code>${esc(r.id)}</code> ${esc(r.title)}${issueBadges('rule',r.id)}</td>
      <td><span class="dot">${star(category(r))}${evidence[category(r)]}</span></td>
      <td data-side="Accepts">${witness(r.accepts)}</td>
      <td data-side="Rejects">${witness(r.rejects)}</td></tr>`
  } else if (page === 'issues') {
    rows = [...data.tickets.values()].filter(t => (!state || t.state === state) &&
      (/^#?\d+$/.test(q) ? (number ?? Number(q)) === t.number :
        matches([t.title, ...references(t)].join(' '))))
    heading = ['Issue', 'State', 'Linked items']
    format = issueRow
  } else {
    rows = data.areas.filter(a => number === null
      ? matches([a.area,a.current,a.next].join(' '))
      : related('area', a.area))
    const open = a => q || params.get('area') === String(data.areas.indexOf(a))
    format = a => `<details ${open(a) ? 'open' : ''}>
      <summary data-area="${esc(a.area)}">${esc(plain(a.area))}</summary>
      <div class="columns"><div><h3>On main</h3>${inline(a.current)}</div>
      <div><h3>Next steps</h3>${inline(a.next)}</div></div>
      <div class="guide">${inline(a.area)}${issueBadges('area',a.area)}</div></details>`
    const target = data.areas[Number(params.get('area'))]
    if (target && params.has('area') && rows.includes(target)) {
      rows = [target, ...rows.filter(a => a !== target)]
    }
  }
  const count = rows.length, size = 25, pages = Math.ceil(count / size)
  const idx = Math.max(0, Math.min(pages - 1, (Number(params.get('p')) | 0) - 1))
  const from = idx * size, to = Math.min(count, from + size)
  const list = rows.slice(from, to).map(format).join('')
  const pager = `<div class="pagination"><span role="status">${count ?
    fmt(from + 1) + '–' + fmt(to) + ' of ' + fmt(count) : '0'} ${page}</span>
    ${pages > 1 ? `<div><button data-step="-1" ${!idx ? 'disabled' : ''}>Previous</button>
    <button data-step="1" ${to === count ? 'disabled' : ''}>Next</button></div>` : ''}</div>`
  const emptyMessage =
    '<p class="no-results">No matches. Try another search or reset the filters.</p>'
  $('#results').innerHTML = pager + (!count ? emptyMessage : page === 'areas' ? list :
    `<div class="table-wrap"><table><thead><tr>${heading.map(h => '<th>'+h+'</th>').join('')}
    </tr></thead><tbody>${list}</tbody></table></div>`)
  for (const button of root.querySelectorAll('[data-step]')) {
    button.onclick = () => {
      params.set('p', idx + 1 + Number(button.dataset.step))
      location.hash = page + '?' + params
    }
  }
}

function witness(text) {
  if (!text) return '—'
  const id = text.split(' ')[0]
  if (!data.cases.has(id)) return esc(text)
  return `<a class="external" href="${esc(url('cases',{q:id}))}">${esc(text)}</a>`
}

function errorMessage(err) {
  if (!data) {
    const intro = watchLabel() ||
      'Open a snapshot created with <code>./x progress</code>.'
    root.innerHTML = `<main class="wrap welcome">${logo}<h1>Lyren progress</h1>
      <p class="lede">${intro}</p>
      <div class="actions">
      <button class="paper" data-action="open">Open JSON</button></div>
      <p role="alert"></p></main>`
  }
  $('[role="alert"]').textContent = err?.message || ''
}

function openFile(compare) {
  const input = document.createElement('input')
  input.type = 'file'
  input.multiple = compare
  input.accept = '.json,application/json'
  input.onchange = async () => {
    if (!input.files.length) return
    try {
      if (compare) {
        const runs = []
        let latest
        for (const file of input.files) {
          const next = readSnapshot(await file.text())
          if (!latest || Date.parse(next.generatedAt) > Date.parse(latest.generatedAt)) {
            latest = next
          }
          if (next.performanceHistory) runs.push(...next.performanceHistory)
          if (next.performance) {
            runs.push({generatedAt:next.generatedAt, performance:next.performance})
          }
        }
        previous = latest
        comparisonRuns = runs
      } else {
        const snapshot = readSnapshot(await input.files[0].text())
        if (watch) {
          clearTimeout(watch.timer)
          watch.controller.abort()
          watch = null
        }
        data = snapshot
        previous = null
        comparisonRuns = []
      }
      if (location.hash !== '#overview') location.hash = 'overview'
      else render()
    } catch (err) { errorMessage(err) }
  }
  input.click()
}

root.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action
  if (action === 'open' || action === 'compare') openFile(action === 'compare')
  if (action === 'follow') follow()
  if (action === 'clear') { previous = null; comparisonRuns = []; render() }
  if (action === 'skip') { event.preventDefault(); $('h1').focus() }
  if (action === 'download') {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([data.json], {type: 'application/json'}))
    a.download = 'progress-' + short(data) + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
})

window.addEventListener('hashchange', () => {
  if (!data) return
  root.classList.remove('enter')
  render()
  window.scrollTo(0, 0)
  // The link that had the focus is gone. Go on from the heading of the new page.
  $('h1').focus({ preventScroll: true })
})

// The snapshot lies beside the page, or in .work if the repository is served.
async function load([place, ...others]) {
  const response = await fetch(place, { cache: 'no-store' })
  if (response.ok) return response.text()
  if (others.length) return load(others)
  throw new Error('Could not load progress.json.')
}

function follow() {
  const message = data ? 'Local JSON · Connecting to origin/main…' :
    'Waiting for origin/main…'
  watch = { message }
  if (data) render()
  else errorMessage()
  poll(watch)
}

async function poll(session) {
  const { etag } = session
  const headers = etag ? { 'If-None-Match': etag } : {}
  session.controller = new AbortController()
  const timeout = setTimeout(() => session.controller.abort(), 15000)
  let next, stale
  try {
    const response = await fetch('/progress.json', {
      cache: 'no-store', headers, signal: session.controller.signal
    })
    if (response.status === 200) {
      const snapshot = readSnapshot(await response.text())
      const tag = response.headers.get('ETag')
      requireField(tag === watchTag(snapshot), 'ETag')
      session.etag = tag
      next = snapshot
    } else if (response.status !== 304 || !etag) {
      throw new Error('Could not load progress.json.')
    }
    stale = response.headers.get('X-Lyren-Stale') === '1'
  } catch {
    stale = true
  }
  clearTimeout(timeout)
  // Opening a file can retire this request while its response is being read.
  if (session !== watch) return
  const message = session.etag ?
    'Following origin/main' + (stale ? ' · Stale snapshot' : '') :
    (data ? 'Local JSON · ' : '') + 'Retrying origin/main…'
  if (next) {
    session.message = message
    refresh(next)
  } else if (session.message !== message) {
    session.message = message
    $('#watch').textContent = message
  }
  session.timer = setTimeout(() => poll(session), 3000)
}

function keepAreaTarget(snapshot) {
  const [page, query] = location.hash.slice(1).split('?')
  const params = new URLSearchParams(query)
  if (!data || page !== 'areas' || !params.has('area')) return
  const index = Number(params.get('area'))
  const target = data.areas[index]?.area
  const next = snapshot.areas.findIndex(a => a.area === target)
  if (next === index) return
  if (next < 0) params.delete('area')
  else params.set('area', next)
  history.replaceState(null, '', url(page, params.size ? params : null))
}

function refresh(snapshot) {
  const active = document.activeElement
  const keys = ['name', 'data-action', 'data-step', 'data-area', 'type',
    'href', 'tabindex']
  const key = keys.find(name => active.hasAttribute(name))
  const scope = active.closest('nav') ? 'nav ' : ''
  const { selectionStart, selectionEnd, selectionDirection } = active
  const areas = new Map()
  for (const summary of root.querySelectorAll('summary[data-area]')) {
    areas.set(summary.dataset.area, summary.parentElement.open)
  }
  keepAreaTarget(snapshot)
  if (data) root.classList.remove('enter')
  data = snapshot
  render()
  for (const summary of root.querySelectorAll('summary[data-area]')) {
    const open = areas.get(summary.dataset.area)
    if (open !== undefined) summary.parentElement.open = open
  }
  if (!key) return
  const value = CSS.escape(active.getAttribute(key))
  const control = $(`${scope}${active.localName}[${key}="${value}"]`)
  control?.focus({ preventScroll: true })
  if (control?.type === 'search') {
    control.setSelectionRange(selectionStart, selectionEnd, selectionDirection)
  }
}

async function start() {
  if (watchMode) return follow()
  try {
    const saved = document.getElementById('snapshot')
    if (saved) data = readSnapshot(saved.textContent)
    else if (location.protocol === 'file:') return errorMessage()
    else {
      data = readSnapshot(await load(['progress.json', '../../.work/progress.json']))
    }
    render()
  } catch (err) { errorMessage(err) }
}
start()
