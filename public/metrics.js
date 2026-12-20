export function summarize(rows) {
  let requests = 0, errors = 0, cents = 0, costs = 0
  for (const row of rows) {
    requests += row.requests
    errors += row.errors
    if (row.cost_usd != null) {
      cents += Math.round(row.cost_usd * 100)
      costs++
    }
  }
  return {
    requests: rows.length ? requests : null,
    errors: rows.length ? errors : null,
    rate: requests ? 100 * errors / requests : null,
    cost: costs ? cents / 100 : null,
    costs
  }
}

export function series(rows, dates) {
  return dates.map(date => {
    const day = rows.filter(row => row.date === date)
    return { date, ...summarize(day), count: day.length }
  })
}

// Compare like-sized, complete windows. A percentage point change avoids
// highlighting a tiny base rate that happened to double.
export function findIncrease(groups, dates) {
  const days = Math.min(7, Math.floor(dates.length / 2))
  if (days < 3) return null
  const recent = dates.slice(-days)
  const prior = dates.slice(-2 * days, -days)
  const rateFor = (rows, window) => {
    const subset = rows.filter(row => window.includes(row.date))
    if (new Set(subset.map(row => row.date)).size !== days) return null
    return summarize(subset).rate
  }
  const changes = groups.map(({service, rows}) => {
    const before = rateFor(rows, prior)
    const after = rateFor(rows, recent)
    if (before == null || after == null) return null
    return { service, before, after, change: after - before, days, recent, prior }
  })
  return changes.filter(x => x && x.change >= 0.5).sort((a,b) => b.change - a.change)[0] ?? null
}
