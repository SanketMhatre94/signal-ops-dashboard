import { clean } from './clean.js'
import { summarize, series, findIncrease } from './metrics.js'
import { drawChart, spark, format, num, short, isIncomplete } from './chart.js'

const $ = selector => document.querySelector(selector)
const icons = {
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  layers:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  database:'M3 5a9 3 0 1 0 18 0a9 3 0 1 0-18 0v14c0 4 18 4 18 0V5 M3 12c0 4 18 4 18 0',
  download:'M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5',
  calendar:'M4 5h16v16H4z M8 3v4m8-4v4 M4 10h16',
  down:'M6 9l6 6 6-6', right:'M9 6l6 6-6 6', arrow:'M3 12h17m-6-6 6 6-6 6',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
  x:'M6 6l12 12M6 18 18 6', up:'M12 20V4m-6 6 6-6 6 6',
  requests:'M2 12h5l4-9 4 18 3-9h4',
  rate:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v6m0 3v.1',
  cost:'M12 2v20 M17 6h-7a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H6',
  warning:'M10.4 4a1.8 1.8 0 0 1 3.2 0l8.3 14.5A1.7 1.7 0 0 1 20.4 21H3.6a1.7 1.7 0 0 1-1.5-2.5z M12 9v4m0 4v.1',
  sort:'M8 20V4L4 8m12-4v16l4-4', check:'M4 13l5 5L20 6',
  'web-gateway':'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M3 12h18M12 3a14 14 0 0 0 0 18 14 14 0 0 0 0-18',
  'auth-api':'M12 2l8 4v6q0 6-8 10-8-4-8-10V6z M9 12l2 2 4-4',
  'media-resize':'M3 4h18v16H3z M3 17l5-5 4 4 4-5 5 6M9 9h.1',
  'payments-api':'M2 5h20v14H2z M2 10h20 M6 15h3',
  notifications:'M4 17h16l-2-4v-3a6 6 0 0 0-12 0v3z M10 21h4M12 4V2',
  reports:'M4 3h16v18H4z M8 16v-3m4 3V8m4 8v-5', ledger:'M5 3h14v18H5z M9 3v18m3-13h4m-4 4h4'
}
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name] || icons.layers}"/></svg>`
document.querySelectorAll('[data-icon]').forEach(i => i.outerHTML = icon(i.dataset.icon))
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const names = { requests:'Requests', rate:'Error rate', cost:'Cost' }
const columns = {service:'Service', region:'Region', requests:'Requests', errors:'Errors', rate:'Error rate', latency:'Latest p95', cost:'Cost'}
const state = { key:'rate', sort:'rate', direction:-1 }
let data, dates, groups, days, totals, alert, visible

function rangeText(window) {
  const a = window[0], b = window.at(-1)
  if (a === b) return short(a)
  return short(a) + ' – ' + short(b)
}

function render() {
  const service = $('#service').value
  $('#reset').hidden = !service && dates.length === data.dates.length
  $('#range span').textContent = rangeText(dates) + ', ' + dates.at(-1).slice(0,4)
  const rows = data.rows.filter(r => dates.includes(r.date) && (!service || r.service === service))
  days = series(rows, dates)
  totals = summarize(rows)
  groups = data.services.filter(s => !service || service === s).map(service => {
    const subset = rows.filter(r => r.service === service)
    const last = subset.find(r => r.date === dates.at(-1))
    return { service, region:data.rows.find(r => r.service === service).region, rows:subset,
      ...summarize(subset), latency:last?.p95_ms ?? null, daily:series(subset, dates) }
  })
  alert = findIncrease(groups, dates)
  const expected = dates.length * groups.length
  $('#coverage').textContent = `${rows.length} of ${expected} service-days reported · ${totals.costs} with valid cost`
  const avg = key => totals[key] / days.filter(d => d[key] != null).length
  const cards = [
    ['requests', 'Total requests', totals.requests == null ? 'No data' : format('requests', avg('requests')) + ' avg. per day'],
    ['rate', 'Error rate', totals.errors == null ? 'No data' : num(totals.errors) + ' errors'],
    ['cost', 'Reported cost', totals.cost == null ? 'No verified costs' : format('cost', avg('cost')) + ' avg. per day']
  ]
  $('#cards').innerHTML = cards.map(([key,label,detail]) => `
    <article class="panel ${key}">
      <div class="metric"><span class="tile">${icon(key)}</span>${label}</div>
      <strong title="${key === 'requests' ? num(totals.requests) : label}">${format(key, totals[key])}</strong>
      <div class="muted">${detail}</div>
      ${spark(days.map(day => day[key]), key)}
    </article>`).join('')
  renderChart()
  renderInsight()
  renderTable()
}

function renderChart() {
  const key = state.key
  const avg = totals[key] == null ? null : key === 'rate' ? totals.rate : totals[key] / days.filter(d => d[key] != null).length
  $('#legend').innerHTML = `<span>${names[key]}</span><span>${key === 'rate' ? 'Period rate' : 'Daily average'} · ${format(key, avg)}</span>`
  document.querySelectorAll('[data-key]').forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.key === key))
  const plot = $('#plot')
  if (avg == null) {
    plot.onpointerdown = plot.onpointermove = plot.onpointerleave = plot.onfocus = plot.onblur = plot.onkeydown = null
    plot.innerHTML = '<p class="no-chart">No ' + names[key].toLowerCase() + ' data for this selection.</p>'
    return
  }
  const partial = days.filter(day => isIncomplete(day, key, groups.length))
  if (partial.length) {
    const note = document.createElement('button')
    note.className = 'partial'
    note.textContent = partial.length === 1 ? '1 incomplete day' : partial.length + ' incomplete days'
    note.onclick = () => {
      const items = partial.map(day => {
        const missing = groups.filter(g => g.daily.find(d => d.date === day.date)[key] == null)
        return `<li><b>${short(day.date)}</b> · ${missing.map(g => esc(g.service)).join(', ')}<br>${names[key]} unavailable</li>`
      })
      details('Incomplete days', `<p>The daily chart and totals include only reported values. A hollow marker indicates partial coverage. A dashed vertical line marks a date with no usable value.</p><ul>${items.join('')}</ul>`)
    }
    $('#legend').append(note)
  }
  drawChart(plot, days, key, avg, groups.length)
}

function renderInsight() {
  const el = $('#insight')
  if (!alert) {
    const shortRange = dates.length < 6
    const missing = days.some(d => d.count < groups.length)
    el.innerHTML = `<h2><span class="tile">${icon('check')}</span>Trend check</h2>
      <h3>${shortRange || missing ? 'Limited comparison' : 'No sharp increases'}</h3>
      <p>${shortRange ? 'Select at least six days to compare two equal periods.' :
        'No service with complete comparison windows rose by 0.50 percentage points or more.'}</p>
      <p>${missing ? 'Some services have missing observations.' : 'The check compares the last two equal windows of up to seven days each.'}</p>
      <button class="action">Review data notes ${icon('arrow')}</button>`
    el.querySelector('button').onclick = showNotes
    return
  }
  const { service, before, after, days: n, prior, recent } = alert
  const group = groups.find(g => g.service === service)
  const latency = date => group.rows.find(r => r.date === date)?.p95_ms
  const start = latency(prior.at(-1)), end = latency(recent.at(-1))
  const context = start != null && end > start
    ? `Daily p95 climbed from ${num(start)} to ${num(end)} ms between ${short(prior.at(-1))} and ${short(recent.at(-1))}.`
    : ''
  const badge = before ? (after / before).toFixed(1) + '×' : 'From zero'
  const bar = (window, rate) => `<div class="comparison"><span>${rangeText(window)}</span>
    <div><div style="width:${rate/after*100}%"></div></div><b>${format('rate',rate)}</b></div>`
  el.innerHTML = `<h2><span class="tile warn">${icon('warning')}</span>Needs attention</h2>
    <h3>${esc(service)} <span class="pill">${icon('up')} ${badge} error rate</span></h3>
    <p>Error rate rose from <b>${format('rate',before)}</b> to <b>${format('rate',after)}</b> in the last ${n} days. ${context}</p>
    <div class="bars">${bar(prior,before)}${bar(recent,after)}</div>
    <button class="action">Investigate ${esc(service)} ${icon('arrow')}</button>`
  el.querySelector('button').onclick = () => showService(group)
}

function renderTable() {
  const {sort,direction} = state
  const query = $('#query').value.trim().toLowerCase()
  visible = groups.filter(g => (g.service + ' ' + g.region).toLowerCase().includes(query)).sort((a,b) => {
    if (a[sort] == null || b[sort] == null) return Number(a[sort] == null) - Number(b[sort] == null)
    return direction * (typeof a[sort] === 'string' ? a[sort].localeCompare(b[sort]) : a[sort]-b[sort])
  })
  $('#count').textContent = visible.length
  $('#empty').hidden = !!visible.length
  $('#export').disabled = !visible.some(g => g.rows.length)
  $('#columns').innerHTML = Object.entries(columns).map(([key,label]) =>
    `<th aria-sort="${key !== sort ? 'none' : direction === 1 ? 'ascending' : 'descending'}">
    <button data-sort="${key}">${label}${icon(key === sort ? 'up' : 'sort')}</button></th>`).join('') + '<th></th>'
  $('#results').innerHTML = visible.map((g,i) => `<tr data-i="${i}">
    <td><button><span class="tile ${esc(g.service)}">${icon(g.service)}</span>${esc(g.service)}</button></td>
    <td>${esc(g.region)}</td><td>${num(g.requests)}</td><td>${num(g.errors)}</td>
    <td class="${g.service === alert?.service ? 'rising' : ''}">${spark(g.daily.map(d => d.rate), 's'+i)}${format('rate',g.rate)}</td>
    <td>${g.latency == null ? '—' : num(g.latency)+' ms'}</td><td>${format('cost',g.cost)}</td><td>${icon('right')}</td>
  </tr>`).join('')
}

function details(title, html) {
  $('#title').textContent = title
  $('#body').innerHTML = html
  $('#details').showModal()
  $('#details').scrollTop = 0
}
function showService(g) {
  const latency = dates.map(date => ({date, latency:g.rows.find(row => row.date === date)?.p95_ms ?? null}))
  const hasTrend = latency.filter(day => day.latency != null).length > 1
  const records = dates.slice().reverse().map(date => {
    const r = g.rows.find(row => row.date === date)
    return `<tr><td>${short(date)}</td><td>${num(r?.requests)}</td><td>${num(r?.errors)}</td>
      <td>${format('rate',r?.requests ? 100*r.errors/r.requests : null)}</td>
      <td>${r?.p95_ms == null ? '—' : num(r.p95_ms)+' ms'}</td><td>${format('cost',r?.cost_usd)}</td></tr>`
  })
  details(g.service, `<div class="sub">${esc(g.region)} · ${rangeText(dates)}<button class="primary" id="focusService">Filter dashboard</button></div>
    ${hasTrend ? `<section class="latency">
      <div class="row-title"><h3>Daily p95 latency</h3><span>${short(dates.at(-1))} · <b>${format('latency', g.latency)}</b></span></div>
      <div id="latency" tabindex="0" role="group" aria-label="Daily p95 latency. Use left and right arrows to inspect each date."></div>
    </section>` : ''}
    <div class="table-wrap"><table><thead><tr><th>Date</th><th>Requests</th><th>Errors</th><th>Error rate</th><th>p95</th><th>Cost</th></tr></thead>
    <tbody>${records.join('')}</tbody></table></div>`)
  if (hasTrend) {
    const plot = $('#latency')
    const observer = new ResizeObserver(() => drawChart(plot, latency, 'latency', null, 1))
    observer.observe(plot)
    $('#details').addEventListener('close', () => observer.disconnect(), {once:true})
  }
  $('#focusService').onclick = () => {
    $('#service').value = g.service
    $('#details').close()
    changeFilter()
    window.scrollTo(0,0)
  }
}
function showNotes() {
  details('Data notes', `<p>Full dataset · ${data.rows.length} of ${data.dates.length * data.services.length} expected service-days. Missing measurements are shown as dashes and excluded from calculations. Partial days contribute only reported values.</p>
    <ul>${data.notes.map(n => `<li><b>${short(n.date)} · ${esc(n.service)}</b><br>${esc(n.message)}</li>`).join('')}</ul>
    <p><b>Error rate</b> is total errors divided by total requests. The alert flags the largest rise of at least 0.50 percentage points (pp) between the last two complete, equal windows of 3–7 days. This is a review threshold, not an SLA.</p>
    <p><b>Latest p95</b> is the daily 95th percentile on the final selected date. Cost is in USD. Daily averages count dates with at least one valid value.</p>`)
}

function exportCSV() {
  const fields = ['date','service','region','requests','errors','p95_ms','cost_usd']
  const quote = v => '"' + String(v ?? '').replaceAll('"','""') + '"'
  const records = visible.flatMap(g => g.rows.map(row => fields.map(f => quote(row[f])).join(',')))
  const file = new Blob([[fields.join(','), ...records].join('\r\n')], {type:'text/csv'})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = `signal-${dates[0]}-${dates.at(-1)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function changeFilter() {
  $('#query').value = ''
  render()
}

function setup() {
  for (const s of data.services) $('#service').add(new Option(s,s))
  $('#service').onchange = changeFilter
  $('#reset').onclick = () => {
    dates = data.dates
    $('#service').value = ''
    changeFilter()
    $('#service').focus()
  }
  $('#query').oninput = renderTable
  $('#empty button').onclick = changeFilter
  $('#columns').onclick = e => {
    const key = e.target.closest('button')?.dataset.sort
    if (!key) return
    state.direction = key === state.sort ? -state.direction : ['service','region'].includes(key) ? 1 : -1
    state.sort = key
    renderTable()
    $(`[data-sort="${key}"]`).focus({preventScroll:true})
  }
  $('#results').onclick = e => {
    const row = e.target.closest('tr')
    if (row) showService(visible[row.dataset.i])
  }
  $('.tabs').onclick = e => {
    if (e.target.dataset.key) { state.key = e.target.dataset.key; renderChart() }
  }
  $('#notes').onclick = $('#footnotes').onclick = showNotes
  $('#export').onclick = exportCSV
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.querySelector('.close').onclick = () => dialog.close()
    dialog.onclick = e => { if (e.target === dialog) dialog.close() }
  })
  for (const input of [$('#from'), $('#to')]) {
    input.min = data.dates[0]
    input.max = data.dates.at(-1)
  }
  $('#range').onclick = () => {
    $('#from').value = dates[0]
    $('#to').value = dates.at(-1)
    $('#validation').textContent = ''
    $('#dates').showModal()
  }
  document.querySelectorAll('[data-days]').forEach(button => {
    button.onclick = () => {
      $('#from').value = data.dates.slice(-Number(button.dataset.days))[0]
      $('#to').value = data.dates.at(-1)
      $('#validation').textContent = ''
    }
  })
  $('form').onsubmit = e => {
    e.preventDefault()
    const selected = data.dates.filter(d => d >= $('#from').value && d <= $('#to').value)
    if (!selected.length) {
      $('#validation').textContent = 'Start date must be on or before the end date.'
      return
    }
    dates = selected
    $('#dates').close()
    changeFilter()
  }
  const updateNav = () => document.querySelectorAll('nav a').forEach(a => {
    const atTable = scrollY > 0 && ($('#services').getBoundingClientRect().top < innerHeight * .45 ||
      scrollY + innerHeight >= document.documentElement.scrollHeight - 1)
    a.classList.toggle('active', (a.hash === '#services') === atTable)
  })
  window.addEventListener('scroll', updateNav)
  new ResizeObserver(renderChart).observe($('#plot'))
}

async function start() {
  try {
    const response = await fetch('api/usage.json')
    if (!response.ok) throw Error('API returned ' + response.status)
    data = clean(await response.json())
    if (!data.rows.length) throw Error('No usable data')
    dates = data.dates
    $('#dashboard').hidden = false
    setup()
    render()
    $('#loading').hidden = true
  } catch (error) {
    console.error(error)
    $('#dashboard').hidden = true
    $('#loading').innerHTML = 'Service usage is unavailable. <button>Retry</button>'
    $('#loading button').onclick = () => location.reload()
  }
}
start()
