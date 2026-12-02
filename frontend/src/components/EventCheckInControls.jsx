import { useEffect, useState } from 'react'
import { closeEventCheckIn, listEventAttendees, startEventCheckIn, submitEventCheckIn, watchEventCheckIn, watchMyEventAttendance } from '../lib/firestore'

const initialNow = Date.now()

function EventCheckInControls({ event, isHost, uid, firebaseReady }) {
  const [checkIn, setCheckIn] = useState(null)
  const [attendance, setAttendance] = useState(null)
  const [attendees, setAttendees] = useState([])
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(initialNow)
  const startsAt = event.startsAt ? new Date(event.startsAt).getTime() : new Date(`${event.date}T${event.startTime || '23:59'}`).getTime()
  const windowOpen = Number.isFinite(startsAt) && startsAt > now && startsAt - now <= 30 * 60_000

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!firebaseReady || !uid) return undefined
    return isHost ? watchEventCheckIn(event.id, setCheckIn, (e) => setError(e.message)) : watchMyEventAttendance(uid, event.id, setAttendance, (e) => setError(e.message))
  }, [firebaseReady, uid, event.id, isHost])
  useEffect(() => {
    let active = true
    if (!firebaseReady || !isHost || !checkIn?.open) return undefined
    const refresh = () => listEventAttendees(event.id, uid).then((rows) => { if (active) setAttendees(rows) }).catch((e) => { if (active) setError(e.message) })
    refresh()
    const timer = window.setInterval(refresh, 5000)
    return () => { active = false; window.clearInterval(timer) }
  }, [firebaseReady, isHost, event.id, checkIn?.open, uid])

  const action = async (fn) => {
    setBusy(true); setError('')
    try { await fn() } catch (e) { setError(e.code === 'permission-denied' ? 'Check-in is closed, the code is incorrect, or you are not registered.' : e.message || 'Could not complete check-in.') }
    finally { setBusy(false) }
  }
  if (isHost) return <div className="event-checkin-panel">
    <strong>Event check-in</strong>
    {checkIn?.open ? <><span className="checkin-code-label">Share this code with attendees</span><b className="checkin-code">{checkIn.code}</b><button type="button" className="checkin-secondary" disabled={busy} onClick={() => action(() => closeEventCheckIn(event.id))}>Close check-in</button>
      <div className="event-attendee-roster"><strong>Registered attendees · {attendees.length}</strong>{attendees.length ? attendees.map((person) => <div key={person.id}><span>{person.displayName || 'Campus student'}</span><small className={person.checkedIn ? 'checked-in' : ''}>{person.checkedIn ? 'Checked in' : 'Not checked in'}</small></div>) : <p>No one registered yet.</p>}</div></>
      : <button type="button" className="checkin-secondary" disabled={busy || !windowOpen} onClick={() => action(() => startEventCheckIn(event.id, uid))}>{busy ? 'Opening…' : windowOpen ? 'Start event check-in' : 'Check-in opens 30 min before start'}</button>}
    {error && <small className="checkin-error" role="alert">{error}</small>}
  </div>
  if (attendance) return <p className="checkin-success" role="status">✓ You’re checked in for this event</p>
  if (!windowOpen) return <p className="checkin-window-note">Event check-in opens 30 minutes before it starts.</p>
  return <form className="room-checkin-form" onSubmit={(e) => { e.preventDefault(); action(async () => { await submitEventCheckIn(uid, event.id, code, event.hostUid); setCode('') }) }}>
    <label htmlFor={`event-checkin-${event.id}`}>Enter the host’s check-in code</label><div><input id={`event-checkin-${event.id}`} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="6-digit code" required /><button disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Check in'}</button></div>{error && <small className="checkin-error" role="alert">{error}</small>}
  </form>
}
export default EventCheckInControls
