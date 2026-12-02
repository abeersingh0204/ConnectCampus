
import { useEffect, useState } from 'react'
import { getRoomLifecycle, roomLifecycleLabel } from '../lib/roomStatus'
import ActivitySafetyActions from './ActivitySafetyActions'
import CalendarButton from './CalendarButton'
import RoomHostContact from './RoomHostContact'

function RoomDetails({ room, isJoined, isHost, joining, isWaitlisted, isBlocked, onJoin, onToggleWaitlist, onToggleBlock, onReport, onBack, firebaseReady, hostRatingSummary }) {
  const [now, setNow] = useState(null)
  useEffect(() => {
    const initialTick = window.setTimeout(() => setNow(Date.now()), 0)
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => { window.clearTimeout(initialTick); window.clearInterval(timer) }
  }, [])

  const lifecycle = getRoomLifecycle(room, now)
  const spotsLeft = room.capacity - room.joined
  const isFull = spotsLeft <= 0
  const unavailable = lifecycle === 'cancelled' || lifecycle === 'completed'

  let buttonText = 'Join Room'

  if (lifecycle === 'cancelled') {
    buttonText = 'Room cancelled'
  } else if (lifecycle === 'completed') {
    buttonText = 'Room ended'
  } else if (isHost) {
    buttonText = 'You are the Host'
  } else if (isJoined) {
    buttonText = 'Leave Room'
  } else if (isWaitlisted) {
    buttonText = isFull ? 'Leave waitlist' : 'Claim open spot'
  } else if (isFull) {
    buttonText = 'Join waitlist'
  }

  return (
    <main className="room-details-page">

      {/* Back Button */}
      <button className="back-button" onClick={onBack}>
        ← Back to Rooms
      </button>

      {/* Main Details Card */}
      <div className="details-layout">

        <section className="details-main">

          <div className="details-banner">
            <span className="details-emoji">{room.emoji}</span>

            <span className={`room-status ${unavailable || isFull ? 'full' : 'available'} ${lifecycle === 'starting' && !isFull ? 'starting' : ''}`}>
              {unavailable ? roomLifecycleLabel(lifecycle) : isFull ? 'Full' : roomLifecycleLabel(lifecycle)}
            </span>
          </div>

          <div className="details-content">
            <span className="section-eyebrow">CAMPUS ROOM</span>

            <h1>{room.activity}</h1>

            <p className="details-description">
              {room.description}
            </p>

            <div className="details-info-grid">
              <div className="details-info-item">
                <span>📍</span>
                <div>
                  <small>Location</small>
                  <strong>{room.location}</strong>
                </div>
              </div>

              <div className="details-info-item">
                <span>🕒</span>
                <div>
                  <small>Date & Time</small>
                  <strong>{room.time}</strong>
                </div>
              </div>

              <div className="details-info-item">
                <span>👥</span>
                <div>
                  <small>Participants</small>
                  <strong>{room.joined} / {room.capacity} people</strong>
                </div>
              </div>
            </div>

            <div className="details-host">
              <div className="host-avatar">
                {(room.host || 'Campus member').charAt(0)}
              </div>

              <div>
                <small>Room hosted by</small>
                <strong>{room.host || 'Campus member'}</strong>
              </div>
            </div>

            {hostRatingSummary?.ratingCount > 0 && <div className="host-rating-pill"><span>★</span> { (hostRatingSummary.totalStars / hostRatingSummary.ratingCount).toFixed(1) } <small>({hostRatingSummary.ratingCount} ratings)</small></div>}

            {isJoined && <RoomHostContact room={room} isJoined={isJoined} isHost={isHost} isBlocked={isBlocked} firebaseReady={firebaseReady} onReport={onReport} onToggleBlock={onToggleBlock} />}
            {room.startsAt && <CalendarButton activity={room} kind="room" />}
            {!isJoined && <ActivitySafetyActions activityType="room" activityId={room.id} hostUid={room.hostUid} hostName={room.host} isBlocked={isBlocked} isOwnActivity={isHost} onReport={onReport} onToggleBlock={onToggleBlock} />}

          </div>
        </section>

        {/* Joining Sidebar */}
        <aside className="details-sidebar">
          <h3>Room availability</h3>

          <div className="capacity-number">
            {room.joined}
            <span> / {room.capacity} people</span>
          </div>

          <div className="capacity-bar">
            <div
              className="capacity-progress"
              style={{
                width: `${Math.min(
                  (room.joined / room.capacity) * 100,
                  100
                )}%`,
              }}
            />
          </div>

          <p className="capacity-text">
            {lifecycle === 'cancelled' ? 'This room was cancelled.' : lifecycle === 'completed' ? 'This room has ended.' : isFull
              ? 'This room is full.'
              : lifecycle === 'starting' ? `Starting soon · ${spotsLeft} spots still available.` : `${spotsLeft} spots still available.`}
          </p>

          <button
            className={`join-button details-join-button ${
              isJoined ? 'joined' : ''
            } ${isHost ? 'host-button' : ''}`}
            onClick={() => {
              if (isHost || unavailable || joining) return
              if (isFull) onToggleWaitlist(room.id)
              else onJoin(room.id)
            }}
            disabled={isHost || joining || unavailable}
          >
            {joining ? 'Joining…' : buttonText}
          </button>

          <p className="details-note">
            {isHost
              ? 'You created this room.'
              : isJoined
                ? 'You are part of this room.'
                : 'Join this room to participate in the activity.'}
          </p>
        </aside>

      </div>
    </main>
  )
}

export default RoomDetails
