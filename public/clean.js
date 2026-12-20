// Each observation describes one service, region and calendar day.
// Prefer a source's usual spelling over a conflicting case variant.
export function clean(input) {
  const rows = [], notes = [], seen = new Map()
  const ordered = [...input].sort((a, b) => Number(isVariant(a)) - Number(isVariant(b)))
  for (const raw of ordered) {
    const service = raw.service.trim().toLowerCase()
    const { date, region, requests, errors } = raw
    const key = JSON.stringify([date, service, region])
    const note = message => notes.push({ date, service, message })
    const row = { date, service, region, requests, errors, p95_ms: raw.p95_ms, cost_usd: raw.cost_usd }
    if (seen.has(key)) {
      if (seen.get(key) === JSON.stringify(row)) {
        note('Removed one duplicate observation.')
      } else {
        note(`Excluded a conflicting row labeled “${raw.service}” (${requests.toLocaleString('en-US')} requests). Kept the first standard spelling. No reassignment to another service.`)
      }
      continue
    }
    if (![requests, errors].every(Number.isSafeInteger) || requests < 0 || errors < 0 || errors > requests) {
      note('Excluded an observation with impossible traffic counts.')
      continue
    }
    seen.set(key, JSON.stringify(row))
    if (isVariant(raw)) note(`Normalized the label “${raw.service}”.`)
    if (!Number.isFinite(row.cost_usd) || row.cost_usd < 0) {
      note(`Excluded unverified cost (${row.cost_usd} USD). Kept traffic and latency.`)
      row.cost_usd = null
    }
    if (!Number.isFinite(row.p95_ms) || row.p95_ms < 0) {
      note('Latency unavailable. Kept traffic and cost.')
      row.p95_ms = null
    }
    rows.push(row)
  }

  const dates = [...new Set(rows.map(r => r.date))].sort()
  const services = [...new Set(rows.map(r => r.service))].sort()
  for (const service of services) {
    const reported = new Set(rows.filter(r => r.service === service).map(r => r.date))
    for (const date of dates) {
      if (!reported.has(date)) notes.push({ date, service, message: 'No observation. Left a gap in this service’s history.' })
    }
  }
  return { rows, services, dates, notes: notes.sort((a,b) => a.date.localeCompare(b.date)) }
}

function isVariant({ service }) {
  return service !== service.trim().toLowerCase()
}
