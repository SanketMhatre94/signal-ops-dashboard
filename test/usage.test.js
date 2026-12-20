import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { clean } from '../public/clean.js'
import { isIncomplete } from '../public/chart.js'
import { summarize, series, findIncrease } from '../public/metrics.js'

const input = JSON.parse(readFileSync(new URL('../data/service-usage.json', import.meta.url)))
const {rows, dates, services, notes} = clean(input)
const groups = services.map(service => ({service, rows: rows.filter(r => r.service === service)}))

test('only marks incomplete dates for the selected metric and services', () => {
  const all = series(rows, dates)
  const marked = (key) => all.filter(d => isIncomplete(d, key, services.length)).map(d => d.date)
  assert.deepEqual(marked('rate'), ['2026-10-19'])
  assert.deepEqual(marked('requests'), ['2026-10-19'])
  assert.deepEqual(marked('cost'), ['2026-10-09', '2026-10-19'])
  const search = series(groups.find(g => g.service === 'search').rows, dates)
  assert.equal(isIncomplete(search[8], 'cost', 1), true)
  assert.equal(isIncomplete(search[18], 'requests', 1), false)
})

test('deduplicates and resolves the spelling conflict independently of file order', () => {
  for (const result of [rows, clean([...input].reverse()).rows]) {
    assert.equal(result.length, 239)
    const payments = result.filter(r => r.service === 'payments-api')
    assert.equal(payments.length, 30)
    assert.equal(payments.find(r => r.date === '2026-10-19').requests, 95398)
  }
  assert.equal(notes.length, 6)
  assert.equal(services.length, 8)
  assert.equal(dates.length, 30)
})

test('unavailable fields stay null and other measurements survive', () => {
  assert.equal(rows.filter(r => r.p95_ms == null).length, 2)
  const search = rows.find(r => r.service === 'search' && r.date === '2026-10-09')
  assert.equal(summarize([search]).cost, null)
  assert.equal(search.errors, 1695)
  assert.equal(summarize(rows).cost, 16713.25)
  assert.equal(summarize(rows).requests, 44229319)
  assert.equal(summarize(rows).errors, 167518)
})

test('weights error rate by traffic and distinguishes zero from missing', () => {
  const traffic = [{requests: 10, errors: 1}, {requests: 90, errors: 0}]
  assert.equal(summarize(traffic).rate, 1)
  assert.equal(summarize([{requests: 0, errors: 0}]).rate, null)
  assert.equal(summarize([traffic[1]]).rate, 0)
  const gap = series(groups.find(g => g.service === 'web-gateway').rows, dates)[18]
  assert.equal(gap.requests, null)
  assert.equal(gap.rate, null)
})

test('flags the largest material increase in the selected window only', () => {
  const alert = findIncrease(groups, dates)
  assert.equal(alert.service, 'search')
  assert.equal(alert.before.toFixed(2), '0.84')
  assert.equal(alert.after.toFixed(2), '2.70')
  assert.equal(findIncrease(groups, dates.slice(0, 20)), null)
  assert.equal(findIncrease(groups, dates.slice(-5)), null)
  assert.equal(findIncrease(groups.filter(g => g.service !== 'search'), dates), null)
})

test('does not compare incomplete windows', () => {
  const missing = groups.map(g => ({...g, rows:g.rows.filter(r => r.date !== dates.at(-1))}))
  assert.equal(findIncrease(missing, dates), null)
})
