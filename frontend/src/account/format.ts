export function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  const first = Array.from(parts[0])[0] || ''
  const last = parts.length > 1 ? Array.from(parts.at(-1)!)[0] : ''
  return (first + last).toUpperCase()
}

export function dateLabel(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso))
}

export function signInTime(iso: string) {
  const date = new Date(iso)
  const day = date.toDateString() === new Date().toDateString() ? 'Today' : dateLabel(iso)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const locale = ['Asia/Kolkata', 'Asia/Calcutta'].includes(zone) ? 'en-IN' : 'en-US'
  const time = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  })
    .format(date)
    .toUpperCase()
  return day + ', ' + time
}
