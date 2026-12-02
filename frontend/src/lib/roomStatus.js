export function getRoomLifecycle(room, now = Date.now()) {
  if (room.status === 'cancelled') return 'cancelled'
  if (room.status === 'completed') return 'completed'
  if (now == null) return 'upcoming'

  const startsAt = room.startsAt ? new Date(room.startsAt).getTime() : NaN
  if (!Number.isFinite(startsAt)) return 'upcoming'
  if (startsAt <= now) return 'completed'
  if (startsAt - now <= 30 * 60 * 1000) return 'starting'
  return 'upcoming'
}

export function roomLifecycleLabel(status) {
  if (status === 'cancelled') return 'Cancelled'
  if (status === 'completed') return 'Completed'
  if (status === 'starting') return 'Starting soon'
  return 'Open'
}

function timestampMillis(value) {
  if (value?.toMillis) return value.toMillis()
  if (value?.toDate) return value.toDate().getTime()
  if (value == null) return NaN
  return new Date(value).getTime()
}

export function shouldShowRoomInDirectory(room, now = Date.now()) {
  const lifecycle = getRoomLifecycle(room, now)
  if (lifecycle === 'completed') return false
  if (lifecycle !== 'cancelled') return true
  const cancelledAt = timestampMillis(room.cancelledAt)
  return Number.isFinite(cancelledAt) && now >= cancelledAt && now - cancelledAt < 10 * 60 * 1000
}
