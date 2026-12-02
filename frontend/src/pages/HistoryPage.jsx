import { useEffect, useState } from 'react'
import { getRoomLifecycle, roomLifecycleLabel } from '../lib/roomStatus'

const initialClock = Date.now()

function formatRoomDate(room) {
  const value = room.startsAt || room.date
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const dateOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }
  if (room.startsAt) {
    return date.toLocaleString('en-IN', { ...dateOptions, hour: 'numeric', minute: '2-digit' })
  }
  const formattedDate = date.toLocaleDateString('en-IN', dateOptions)
  return room.time ? `${formattedDate} · ${room.time}` : formattedDate
}

function HistoryPage({ rooms = [], joinedRooms = [], currentUserId, ratings = [], onRateRoom }) {
  const [now, setNow] = useState(initialClock)
  const [ratingRoomId, setRatingRoomId] = useState(null)
  const [stars, setStars] = useState(5)
  const [feedback, setFeedback] = useState('')
  const [savingRating, setSavingRating] = useState(false)
  const [ratingError, setRatingError] = useState('')
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const history = rooms.flatMap((room) => {
    const hosted = room.hostUid === currentUserId || room.ownerId === currentUserId || room.host === 'You'
    const joined = joinedRooms.some((id) => String(id) === String(room.id))
    const lifecycle = getRoomLifecycle(room, now)
    if ((!hosted && !joined) || !['completed', 'cancelled'].includes(lifecycle)) return []
    return [{ room, role: hosted ? 'Hosted' : 'Joined', lifecycle }]
  }).sort((a, b) => new Date(b.room.startsAt || b.room.date || 0) - new Date(a.room.startsAt || a.room.date || 0))

  return (
    <main className="room-history-page">
      <header className="room-history-header">
        <span className="section-eyebrow">YOUR CAMPUS RECORD</span>
        <h1>Room history</h1>
        <p>Rooms you joined or hosted, kept in one simple list.</p>
      </header>
      {history.length ? <div className="room-history-table-wrap">
        <table className="room-history-table">
          <thead><tr><th>Room</th><th>Your role</th><th>Venue</th><th>Date</th><th>People</th><th>Status</th><th>Feedback</th></tr></thead>
          <tbody>{history.map(({ room, role, lifecycle }) => {
            const rating = ratings.find((item) => item.roomId === String(room.id))
            return <tr key={room.id}>
              <td data-label="Room"><strong>{room.activity || 'Campus room'}{role === 'Hosted' && <span className="history-role-label"> (hosted)</span>}</strong></td>
              <td data-label="Your role">{role}</td>
              <td data-label="Venue">{room.location || '—'}</td>
              <td data-label="Date">{formatRoomDate(room)}</td>
              <td data-label="People">{room.joined ?? room.joinedCount ?? '—'}{room.capacity ? ` / ${room.capacity}` : ''}</td>
              <td data-label="Status"><span className={`room-history-status ${lifecycle}`}>{roomLifecycleLabel(lifecycle)}</span></td>
              <td data-label="Feedback">{role === 'Joined' && lifecycle === 'completed' ? <div className="room-rating-cell">
                {rating?.status === 'rated' && ratingRoomId !== room.id && <span aria-label={`${rating.stars} out of 5 stars`}>{'★'.repeat(rating.stars)}{'☆'.repeat(5 - rating.stars)}</span>}
                {rating?.status === 'skipped' && <span className="rating-skipped">Skipped</span>}
                <button type="button" className="room-rating-toggle" onClick={() => { setRatingRoomId(ratingRoomId === room.id ? null : room.id); setStars(rating?.stars || 5); setFeedback(rating?.feedback || ''); setRatingError('') }}>{rating?.status === 'rated' ? 'Edit rating' : 'Rate host'}</button>
                {ratingRoomId === room.id && <form className="room-rating-form" onSubmit={async (event) => { event.preventDefault(); setSavingRating(true); setRatingError(''); try { await onRateRoom?.(room.id, stars, feedback); setRatingRoomId(null) } catch (error) { setRatingError(error.message || 'Could not save your rating.') } finally { setSavingRating(false) } }}>
                  <label>Your rating</label>
                  <div className="rating-star-picker" role="radiogroup" aria-label="Rate your host">{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={stars === value} aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`} className={value <= stars ? 'selected' : ''} onClick={() => setStars(value)}>★</button>)}</div>
                  <label htmlFor={`room-feedback-${room.id}`}>Feedback (optional)</label>
                  <textarea id={`room-feedback-${room.id}`} rows={3} maxLength={500} value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="How did it go?" />
                  {ratingError && <small role="alert">{ratingError}</small>}
                  <div className="rating-form-actions"><button type="submit" disabled={savingRating}>{savingRating ? 'Saving…' : 'Submit rating'}</button>{!rating && <button type="button" className="rating-skip-button" disabled={savingRating} onClick={async () => { setSavingRating(true); setRatingError(''); try { await onRateRoom?.(room.id, 0, '', 'skipped'); setRatingRoomId(null) } catch (error) { setRatingError(error.message || 'Could not skip.') } finally { setSavingRating(false) } }}>Skip</button>}</div>
                </form>}
              </div> : <span className="room-rating-unavailable">{role === 'Hosted' ? 'Host' : lifecycle === 'cancelled' ? 'Cancelled' : '—'}</span>}</td>
            </tr>
          })}</tbody>
        </table>
      </div> : <section className="room-history-empty"><span>🗂️</span><h2>No room history yet</h2><p>Rooms you join or host will show up here after they end.</p></section>}
    </main>
  )
}

export default HistoryPage
