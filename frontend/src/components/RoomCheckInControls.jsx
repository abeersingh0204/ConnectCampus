import { useEffect, useState } from 'react'
import { closeRoomCheckIn, startRoomCheckIn, submitRoomCheckIn, watchMyRoomAttendance, watchRoomCheckIn } from '../lib/firestore'

const initialNow = Date.now()

function RoomCheckInControls({ room, isHost, uid, displayName, firebaseReady }) {
  const [checkIn, setCheckIn] = useState(null)
  const [attendance, setAttendance] = useState(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(initialNow)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])

  const startsAt = room.startsAt ? new Date(room.startsAt).getTime() : NaN
  const checkInWindowOpen = !firebaseReady || (Number.isFinite(startsAt) && startsAt > now && startsAt - now <= 30 * 60_000)

  useEffect(() => {
    if (!firebaseReady || !uid) return undefined
    return isHost
      ? watchRoomCheckIn(room.id, setCheckIn, (watchError) => setError(watchError.message))
      : watchMyRoomAttendance(uid, room.id, setAttendance, (watchError) => setError(watchError.message))
  }, [firebaseReady, uid, room.id, isHost])

  const openCheckIn = async () => {
    setBusy(true); setError('')
    try {
      if (firebaseReady) await startRoomCheckIn(room.id, uid)
      else setCheckIn({ code: String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0'), open: true })
    } catch (actionError) { setError(actionError.message || 'Could not open check-in.') }
    finally { setBusy(false) }
  }

  const closeCheckIn = async () => {
    setBusy(true); setError('')
    try {
      if (firebaseReady) await closeRoomCheckIn(room.id)
      else setCheckIn((previous) => ({ ...previous, open: false }))
    } catch (actionError) { setError(actionError.message || 'Could not close check-in.') }
    finally { setBusy(false) }
  }

  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      if (firebaseReady) await submitRoomCheckIn(uid, room.id, code, displayName)
      else if (code !== checkIn?.code || !checkIn?.open) throw new Error('That code is incorrect or check-in is closed.')
      else setAttendance({ uid, roomId: String(room.id), displayName, checkedInAt: new Date().toISOString() })
      setCode('')
    } catch (actionError) {
      setError(actionError.code === 'permission-denied' ? 'That code is incorrect, check-in is closed, or you are not registered for this room.' : actionError.message || 'Could not check in.')
    } finally { setBusy(false) }
  }

  if (isHost) return <div className="room-checkin-control">
    {checkIn?.open ? <><span className="checkin-code-label">Share this check-in code</span><strong className="checkin-code">{checkIn.code}</strong><button className="checkin-secondary" type="button" disabled={busy} onClick={closeCheckIn}>{busy ? 'Closing…' : 'Close check-in'}</button></>
      : <button className="checkin-secondary" type="button" disabled={busy || !checkInWindowOpen} onClick={openCheckIn}>{busy ? 'Opening…' : checkInWindowOpen ? 'Start attendance check-in' : 'Check-in opens 30 min before start'}</button>}
    {error && <small className="checkin-error" role="alert">{error}</small>}
  </div>

  if (attendance) return <p className="checkin-success" role="status">✓ You’re checked in</p>
  if (!checkInWindowOpen) return <p className="checkin-window-note">Check-in opens 30 minutes before the room starts.</p>
  return <form className="room-checkin-form" onSubmit={submit}>
    <label htmlFor={`checkin-${room.id}`}>Have the host’s check-in code?</label>
    <div><input id={`checkin-${room.id}`} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} placeholder="6-digit code" required /><button type="submit" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Check in'}</button></div>
    {error && <small className="checkin-error" role="alert">{error}</small>}
  </form>
}

export default RoomCheckInControls
