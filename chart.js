const formats = {
  requests: value => value >= 1e6 ? +(value / 1e6).toFixed(2) + 'M' : value >= 1000 ? +(value / 1000).toFixed(1) + 'K' : String(value),
  rate: value => value.toFixed(2) + '%',
  latency: value => num(value) + ' ms',
  cost: value => '$' + value.toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2})
}
export const format = (key, value) => value == null ? '—' : formats[key](value)
export const num = n => n == null ? '—' : n.toLocaleString('en-US')
export const short = date => new Date(date + 'T00:00Z').toLocaleDateString('en-US', {month:'short', day:'numeric', timeZone:'UTC'})

// Keep holes in the series. Use a separate area path for each continuous run.
function lines(points, bottom, id, endDot) {
  let drawing = `<defs><linearGradient id="${id}" x2="0" y2="1">
    <stop stop-color="currentColor" stop-opacity=".2"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/></linearGradient></defs>`
  let run = []
  for (const point of [...points, null]) {
    if (point) run.push(point)
    else if (run.length) {
      const d = 'M' + run.map(p => p.join(',')).join(' L')
      drawing += `<path d="${d} V${bottom} H${run[0][0]} Z" fill="url(#${id})"/>
        <path d="${d}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${endDot ? 2.7 : 1.9}"/>`
      if (run.length === 1 || endDot) {
        const [x,y] = run.at(-1)
        drawing += `<circle cx="${x}" cy="${y}" r="${endDot ? 4.5 : 2}" fill="currentColor" stroke="white" stroke-width="1.5"/>`
      }
      run = []
    }
  }
  return drawing
}

export function spark(values, id) {
  const valid = values.filter(v => v != null)
  if (!valid.length) return ''
  const min = Math.min(...valid), spread = Math.max(...valid) - min
  const points = values.map((v, i) => v == null ? null :
    [values.length === 1 ? 56 : 3 + 106 * i / (values.length - 1), spread ? 35 - 30 * (v - min) / spread : 20])
  return `<svg class="spark" viewBox="0 0 112 44" aria-hidden="true">${lines(points, 44, id, false)}</svg>`
}

function tickStep(value) {
  const base = 10 ** Math.floor(Math.log10(value || 1))
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(n => n * base >= value) * base
}

export function isIncomplete(day, key, serviceCount) {
  return day[key] == null || (key === 'cost' ? day.costs : day.count) < serviceCount
}

export function drawChart(plot, days, key, average, serviceCount) {
  const values = days.map(day => day[key])
  const width = plot.clientWidth, height = plot.clientHeight
  const left = key === 'latency' ? 63 : 53, right = width - 19, top = 12, bottom = height - 29
  const step = tickStep(Math.max(...values) / 4)
  const x = i => left + (right - left) * (days.length === 1 ? 0.5 : i / (days.length - 1))
  const y = v => bottom - (bottom - top) * v / (4 * step)
  const points = values.map((v,i) => v == null ? null : [x(i), y(v)])
  const labels = Math.max(2, Math.floor((right - left) / 82) + 1)
  let svg = ''
  for (let i = 0; i <= 4; i++) {
    const value = i * step
    const label = key === 'cost' ? '$' + +value.toFixed(2) : format(key, value)
    svg += `<text x="${left-12}" y="${y(value)+4}" text-anchor="end">${label}</text>
      <path d="M${left} ${y(value)} H${right}" stroke="#e5eae9" stroke-dasharray="${i ? '4 4' : 'none'}"/>`
  }
  const ticks = Math.min(labels, days.length)
  for (let j = 0; j < ticks; j++) {
    const i = Math.round(j * (days.length-1) / Math.max(ticks-1, 1))
    svg += `<text x="${x(i)}" y="${height-4}" text-anchor="middle">${short(days[i].date)}</text>`
  }
  if (average != null) svg += `<path d="M${left} ${y(average)} H${right}" stroke="#96a29f" stroke-dasharray="5 5" stroke-width="1.4"/>`
  const markers = days.map((day,i) => {
    if (!isIncomplete(day,key,serviceCount)) return ''
    if (!points[i]) return `<path d="M${x(i)} ${top} V${bottom}" stroke="#c5790c" stroke-dasharray="3 4"/>`
    return `<circle cx="${x(i)}" cy="${points[i][1]}" r="4.5" fill="white" stroke="#c5790c" stroke-width="2"/>`
  }).join('')
  plot.innerHTML = `<svg width="100%" height="100%" aria-hidden="true">${svg}${lines(points, bottom, plot.id+'Fill', true)}${markers}</svg>
    <div class="guide" hidden></div><div class="point" hidden></div><div role="status" class="tip" hidden></div>`
  const tip = plot.querySelector('.tip'), guide = plot.querySelector('.guide')
  const point = plot.querySelector('.point')
  let current = days.length - 1
  function show(index) {
    current = Math.max(0, Math.min(days.length-1, index))
    const day = days[current]
    const count = key === 'cost' ? day.costs : day.count
    const value = key === 'requests' ? num(day.requests) : format(key, day[key])
    tip.innerHTML = `<strong>${short(day.date)}</strong> · ${day[key] == null ? 'Unavailable' : value}
      ${count && count < serviceCount ? `<br>${count} of ${serviceCount} services reported` : ''}`
    tip.hidden = guide.hidden = false
    point.hidden = day[key] == null
    point.style.left = x(current) + 'px'
    point.style.top = y(day[key]) + 'px'
    guide.style.left = x(current) + 'px'
    tip.style.left = Math.max(0, Math.min(width-tip.offsetWidth, x(current) - tip.offsetWidth/2)) + 'px'
    tip.style.top = (day[key] != null && y(day[key]) < height/2 ? bottom-tip.offsetHeight-4 : top) + 'px'
  }
  plot.onpointermove = plot.onpointerdown = e => show(Math.round((e.clientX - plot.getBoundingClientRect().left - left) / (right-left) * (days.length-1)))
  plot.onblur = () => { tip.hidden = guide.hidden = point.hidden = true }
  plot.onpointerleave = e => { if (e.pointerType !== 'touch') plot.onblur() }
  plot.onfocus = () => show(current)
  plot.onkeydown = e => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      show(current + (e.key === 'ArrowLeft' ? -1 : 1))
    }
  }
}
