const DAY = 24 * 60 * 60 * 1000

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function daysAgo(iso: string) {
  return Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / DAY)
}

export function dayHeading(iso: string) {
  const n = daysAgo(iso)
  if (n === 0) return 'Dnes'
  if (n === 1) return 'Včera'
  const d = new Date(iso)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('cs-CZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

export function time(iso: string) {
  return new Date(iso).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })
}

export function relative(iso: string) {
  const n = daysAgo(iso)
  if (n === 0) return 'dnes'
  if (n === 1) return 'včera'
  if (n < 30) return `před ${n} dny`
  const m = Math.round(n / 30)
  if (m === 1) return 'před měsícem'
  if (m < 12) return `před ${m} měsíci`
  return new Date(iso).toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric' })
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export function groupByDay<T extends { createdAt: string }>(rows: T[]) {
  const groups: { day: string; rows: T[] }[] = []
  for (const r of rows) {
    const day = dayHeading(r.createdAt)
    const last = groups[groups.length - 1]
    if (last && last.day === day) last.rows.push(r)
    else groups.push({ day, rows: [r] })
  }
  return groups
}
