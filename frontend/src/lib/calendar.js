function escapeCalendarText(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

function startTime(activity, kind) {
  if (activity.startsAt) {
    const date = new Date(activity.startsAt)
    return Number.isNaN(date.getTime()) ? null : date
  }
  if (kind !== 'event' || !activity.date) return null
  const match = String(activity.time || '').match(/^(\d{1,2}):(\d{2})\s*(AM|PM)/i)
  if (!match) return null
  let hours = Number(match[1]) % 12
  if (match[3].toUpperCase() === 'PM') hours += 12
  const date = new Date(`${activity.date}T00:00:00`)
  date.setHours(hours, Number(match[2]), 0, 0)
  return date
}

function eventEndTime(activity, start) {
  const matches = [...String(activity.time || '').matchAll(/(\d{1,2}):(\d{2})\s*(AM|PM)/gi)]
  if (matches.length < 2) return new Date(start.getTime() + 2 * 60 * 60 * 1000)
  const [, hourText, minuteText, meridiem] = matches[1]
  let hour = Number(hourText) % 12
  if (meridiem.toUpperCase() === 'PM') hour += 12
  const end = new Date(start)
  end.setHours(hour, Number(minuteText), 0, 0)
  if (end <= start) end.setDate(end.getDate() + 1)
  return end
}

function formatUtc(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

export function downloadCalendarInvite(activity, kind = 'room') {
  const start = startTime(activity, kind)
  if (!start) throw new Error('This activity needs a date and time before it can be added to a calendar.')
  const end = kind === 'event' ? eventEndTime(activity, start) : new Date(start.getTime() + 60 * 60 * 1000)
  const title = kind === 'event' ? activity.title : activity.activity
  const description = [activity.description, kind === 'event' ? `Hosted by ${activity.club || activity.host || 'CampusConnect'}` : `Hosted by ${activity.host || 'CampusConnect'}`].filter(Boolean).join('\n')
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CampusConnect//Campus Calendar//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${kind}-${activity.id}@campusconnect`, `DTSTAMP:${formatUtc(new Date())}`,
    `DTSTART:${formatUtc(start)}`, `DTEND:${formatUtc(end)}`, `SUMMARY:${escapeCalendarText(title || 'Campus activity')}`,
    `DESCRIPTION:${escapeCalendarText(description)}`, `LOCATION:${escapeCalendarText(kind === 'event' ? activity.venue : activity.location)}`,
    'END:VEVENT', 'END:VCALENDAR',
  ]
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = `${String(title || 'campus-activity').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()}.ics`
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(href)
}
