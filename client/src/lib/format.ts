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

// Poll dates are plain "YYYY-MM-DD" days, read as local dates.
export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const parseDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const weekday = (s: string) => parseDay(s).toLocaleDateString('cs-CZ', { weekday: 'long' })
export const weekdayShort = (s: string) => parseDay(s).toLocaleDateString('cs-CZ', { weekday: 'short' })
export const dayMonth = (s: string) => `${parseDay(s).getDate()}. ${parseDay(s).getMonth() + 1}.`
export const longDay = (s: string) => `${weekday(s)} ${dayMonth(s)}`

// Poll options are hour slots "YYYY-MM-DDT17" (17:00–18:00). Old polls hold plain days: 17:00–19:00.
export const POLL_HOURS = [17, 18]
export const slotKey = (day: string, hour: number) => `${day}T${hour}`
export const slotDay = (s: string) => s.slice(0, 10)
export const slotHour = (s: string) => (s.length > 10 ? Number(s.slice(11)) : 17)
export const slotRange = (s: string) =>
  s.length > 10 ? `${slotHour(s)}:00–${slotHour(s) + 1}:00` : '17:00–19:00'
export const slotLong = (s: string) => `${longDay(slotDay(s))} v ${slotHour(s)}:00`
