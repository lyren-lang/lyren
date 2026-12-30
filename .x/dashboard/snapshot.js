// Shared by the browser and terminal. No I/O or markup.
'use strict'

const repo = 'https://github.com/lyren-lang/lyren'
const phases = {
  syntax: 'Syntax', check: 'Type checking', execute: 'Evaluation',
  native: 'Native code', editor: 'Editor', model: 'Model'
}
const evidence = {
  both: 'Both sides', one: 'One side', model: 'Models only', none: 'No evidence'
}
const pages = { overview: 'Overview', cases: 'Cases', rules: 'Rules', areas: 'Work areas', issues: 'Issues' }
const sourcePath = /^(?:[\w-]+\/)*[\w-]+\.lyr$/
const fmt = v => v.toLocaleString('en-US')
const percent = (a, b) => b ? +(a * 100 / b).toFixed(1) + '%' : '—'
const has = (obj, key) => Object.hasOwn(obj, key)
const total = item => item.pass + item.pending
const empty = () => ({ pass: 0, pending: 0 })

function requireField(ok, field) {
  if (!ok) throw new Error('Invalid progress snapshot — check ' + field + '.')
}

// A rule can have a compiler witness on just one side. A reference model
// and the literal adapter never count as a compiler, even together.
function category(rule) {
  const sides = [rule.accepts, rule.rejects].filter(Boolean)
  const count = sides.filter(s => !/\((model|literal adapter|model, literal adapter)\)$/.test(s))
  return count.length === 2 ? 'both' : count.length ? 'one' : sides.length ? 'model' : 'none'
}

// Resource jobs attach measurements from this revision only. A failed step may
// have written partial output, which must never look like a completed probe.
function checkPerformance(p, revision) {
  const positive = n => Number.isSafeInteger(n) && n > 0
  const valid = ok => requireField(ok, 'performance')
  valid(p?.revision === revision && typeof revision === 'string'
    && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision)
    && typeof p.run === 'string' && /^[1-9]\d*$/.test(p.run)
    && typeof p.host === 'string' && p.host.trim())
  const search = has(p,'search') || has(p,'searchSeconds') || has(p.inputs || {},'search')
  if (has(p, 'inputs') || has(p, 'full') || search) {
    const inputs = ['mix', 'dag']
    if (has(p, 'full') || p.inputs?.mixFull !== undefined) inputs.push('mixFull')
    if (search) inputs.push('search')
    for (const key of inputs) {
      const id = p.inputs?.[key]
      valid(typeof id === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id))
    }
  }
  const steps = [p.native, p.resources, p.timing]
  if (search) steps.push(p.search)
  for (const step of steps) {
    valid(['success', 'skipped', 'failure', 'cancelled'].includes(step))
  }
  const names = new Set()
  valid(Array.isArray(p.tools))
  for (const t of p.tools) {
    valid(typeof t?.name === 'string' && /^[\w-]+$/.test(t.name) && !names.has(t.name)
      && positive(t.bytes) && positive(t.limit))
    names.add(t.name)
  }
  function program(a) {
    valid(positive(a?.bytes) && positive(a.samples) && [a.minNs, a.medianNs, a.maxNs]
      .every(positive) && a.minNs <= a.medianNs && a.medianNs <= a.maxNs
      && (a.peakKiB === null || positive(a.peakKiB)))
  }
  if (p.native === 'success') {
    program(p.program)
    if (p.inputs?.mixFull) {
      program(p.full)
      valid(p.full.samples === 7 && p.program.samples === 7)
    }
    if (has(p, 'peers')) {
      valid(p.peers && typeof p.peers === 'object' && !Array.isArray(p.peers))
      for (const [key, value] of Object.entries(p.peers)) {
        valid(['rust', 'go', 'zig'].includes(key))
        program(value)
        if (p.full) valid(value.samples === p.full.samples)
      }
    }
  } else valid(p.program == null && p.full == null && p.peers == null)
  if (p.resources === 'success') {
    valid(positive(p.buildKiB?.miss) && positive(p.buildKiB.hit))
  } else valid(p.buildKiB == null)
  const samples = times => Array.isArray(times) && times.length &&
    times.every(t => typeof t === 'number' && t > 0 && Number.isFinite(t * 1000))
  if (p.search === 'success') {
    for (const key of ['regular', 'pure']) {
      const times = p.searchSeconds?.[key]
      valid(samples(times) && times.length === 7)
    }
  } else valid(p.searchSeconds == null)
  if (p.timing === 'success') {
    for (const key of ['miss', 'hit', 'dag']) {
      valid(samples(p.seconds?.[key]))
    }
  } else valid(p.seconds == null)
}

// Issue labels may change between two polls of the same commit.
function watchTag(d) {
  const stamp = d.openIssues ? '-' + Date.parse(d.generatedAt) : ''
  return '"' + d.revision + stamp + '"'
}

function readSnapshot(json) {
  const d = JSON.parse(json)
  requireField(d?.schemaVersion === 1, 'schemaVersion')
  requireField(typeof d.revision === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(d.revision), 'revision')
  requireField(typeof d.generatedAt === 'string' && Number.isFinite(Date.parse(d.generatedAt)), 'generatedAt')
  if (has(d, 'sourceDialects')) {
    const counts = d.sourceDialects
    for (const key of ['full', 's0', 'configurations', 'unresolved']) {
      const n = counts?.[key]
      requireField(Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff, 'sourceDialects')
    }
  }
  if (has(d, 'performance')) checkPerformance(d.performance, d.revision)
  if (has(d, 'performanceHistory')) {
    requireField(Array.isArray(d.performanceHistory) && d.performanceHistory.length <= 30,
      'performance history')
    for (const row of d.performanceHistory) {
      requireField(typeof row?.generatedAt === 'string' && Number.isFinite(Date.parse(row.generatedAt)),
        'performance history')
      checkPerformance(row.performance, row.performance?.revision)
    }
  }
  requireField(Array.isArray(d.shards) && d.shards.length, 'shards')
  requireField(Array.isArray(d.rules) && d.rules.length, 'rules')
  requireField(Array.isArray(d.areas) && d.areas.length, 'areas')
  const byPhase = Object.fromEntries(Object.keys(phases).map(p => [p, empty()]))
  const topics = new Map(), cases = new Map(), summary = empty()
  let waiting = 0
  for (const shard of d.shards) {
    requireField(typeof shard.source === 'string' && sourcePath.test(shard.source)
      && Array.isArray(shard.cases), 'source')
    const key = shard.source.split('/')[0]
    if (!topics.has(key)) topics.set(key, { key, cases: 0, ...empty() })
    const topic = topics.get(key)
    for (const c of shard.cases) {
      requireField(typeof c.id === 'string' && !cases.has(c.id), 'case IDs')
      requireField(typeof c.detail === 'string' && Object.keys(c.claims).length, c.id)
      for (const [phase, status] of Object.entries(c.claims)) {
        requireField(has(phases, phase) && ['pass', 'pending'].includes(status), c.id)
        byPhase[phase][status]++
        topic[status]++
        summary[status]++
      }
      if (Object.values(c.claims).includes('pending')) waiting++
      cases.set(c.id, { ...c, topic: key, path: shard.source })
      topic.cases++
    }
  }
  requireField(cases.size === d.caseCount, 'caseCount')
  requireField(d.claims?.pass === summary.pass && d.claims?.pending === summary.pending, 'claims')
  requireField(d.phases && Object.keys(d.phases).length === Object.keys(phases).length, 'phases')
  for (const [phase, counts] of Object.entries(byPhase)) {
    const row = d.phases[phase]
    requireField(row?.pass === counts.pass && row?.pending === counts.pending, phase)
  }
  const groups = { both: 0, one: 0, model: 0, none: 0 }
  const ids = new Set()
  for (const rule of d.rules) {
    requireField(typeof rule.id === 'string' && /^R\d{3}$/.test(rule.id) && !ids.has(rule.id), 'rule IDs')
    requireField(typeof rule.title === 'string' && [rule.accepts, rule.rejects]
      .every(s => s === null || typeof s === 'string'), rule.id)
    groups[category(rule)]++
    ids.add(rule.id)
  }
  for (const [key, count] of Object.entries(groups)) {
    requireField(d.ruleCounts?.[key] === count, 'ruleCounts')
  }
  for (const a of d.areas) {
    requireField([a.area, a.current, a.next].every(v => typeof v === 'string'), 'areas')
  }
  return { ...d, ...issueIndex(d, cases, ids), json, topics, cases, groups: d.ruleCounts, summary: d.claims, waiting }
}

function plain(text) {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replaceAll('\\|','|')
}

const states = { OPEN: 'Open', CLOSED: 'Closed', UNKNOWN: 'Unverified' }
const kinds = { case: 'case', source: 'file', rule: 'rule', area: 'area' }
const issueUrl = number => repo + '/issues/' + number

// Repository totals are independent of the curated issue links. Missing
// metadata means the snapshot cannot tell us how many issues are open.
function openCounts(rows) {
  if (rows === undefined) return
  requireField(Array.isArray(rows), 'open issues')
  const seen = new Set()
  const labels = new Map(), bugs = { t0: 0, t1: 0, t2: 0 }
  let unlabeled = 0
  for (const row of rows) {
    requireField(Number.isSafeInteger(row?.number) && row.number > 0 && !seen.has(row.number)
      && Array.isArray(row.labels) && row.labels.every(s => typeof s === 'string' && s.trim()),
      'open issues')
    seen.add(row.number)
    const names = new Set(row.labels.map(s => s.toLowerCase()))
    if (!names.size) unlabeled++
    for (const name of names) labels.set(name, (labels.get(name) || 0) + 1)
    if (names.has('bug')) {
      for (const tier in bugs) if (names.has(tier)) bugs[tier]++
    }
  }
  return { total: seen.size, labels, bugs, unlabeled }
}

// Optional in v1. An association says nothing about an issue's current state.
function issueIndex(d, cases, rules) {
  const targets = { case: cases, rule: rules, source: new Set(d.shards.map(s => s.source)),
    area: new Set(d.areas.map(a => a.area)) }
  const links = Object.fromEntries(Object.keys(kinds).map(k => [k, new Map()]))
  const tickets = new Map()
  const { issueLinks = [], issues = [] } = d
  requireField(Array.isArray(issueLinks) && Array.isArray(issues), 'issue links')
  for (const { number, kind, target } of issueLinks) {
    requireField(Number.isSafeInteger(number) && number > 0 && number <= 999999999 &&
      typeof kind === 'string' && has(targets, kind) && targets[kind].has(target), 'issue link')
    if (!tickets.has(number)) {
      const refs = Object.fromEntries(Object.keys(kinds).map(k => [k, new Set()]))
      tickets.set(number, { number, state: 'UNKNOWN', title: '', refs })
    }
    tickets.get(number).refs[kind].add(target)
    if (!links[kind].has(target)) links[kind].set(target, new Set())
    links[kind].get(target).add(number)
  }
  for (const { number, state, title } of issues) {
    const ticket = tickets.get(number)
    requireField(ticket?.state === 'UNKNOWN' && ['OPEN','CLOSED'].includes(state)
      && typeof title === 'string', 'issue metadata')
    Object.assign(ticket, { state, title })
  }
  const counts = { OPEN: 0, CLOSED: 0, UNKNOWN: 0 }
  for (const ticket of tickets.values()) counts[ticket.state]++
  const issueSummary = Object.entries(counts).filter(([, n]) => n)
    .map(([k,n]) => n + ' ' + states[k].toLowerCase()).join(' · ')
  return { links, tickets, issueSummary, backlog: openCounts(d.openIssues) }
}

function references(ticket) {
  return Object.values(ticket.refs).flatMap(set => [...set]).map(plain)
}

function referenceCounts(ticket) {
  return Object.entries(ticket.refs).filter(([, set]) => set.size)
    .map(([kind, set]) => [kind, set.size + ' ' + kinds[kind] + (set.size > 1 ? 's' : '')])
}

if (typeof module !== 'undefined') {
  module.exports = { readSnapshot, watchTag, sourcePath, pages, phases, category, evidence, states, issueUrl,
    plain, references, referenceCounts, fmt, percent, total }
}
