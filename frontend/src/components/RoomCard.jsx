
import { useEffect, useState } from 'react'
import { getRoomLifecycle, roomLifecycleLabel } from '../lib/roomStatus'
import ActivitySafetyActions from './ActivitySafetyActions'

function RoomCard({ room, hostRatingSummary, isJoined, isHost, joining, isWaitlisted, isBlocked, onJoin, onToggleWaitlist, onToggleBlock, onReport, onViewDetails }) {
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
    buttonText = 'Your Room'
  } else if (isJoined) {
    buttonText = 'Leave Room'
  } else if (isWaitlisted) {
    buttonText = isFull ? 'Leave waitlist' : 'Claim open spot'
  } else if (isFull) {
    buttonText = 'Join waitlist'
  }

  return (
    <div className="room-card">

      <div className="room-card-top">
        <div className="activity-icon">{room.emoji}</div>

        <span className={`room-status ${unavailable || isFull ? 'full' : 'available'} ${lifecycle === 'starting' && !isFull ? 'starting' : ''}`}>
          {isFull && !unavailable ? 'Full' : roomLifecycleLabel(lifecycle)}
        </span>
      </div>

      <div className="room-info">
        <h3>{room.activity}</h3>
        <p className="room-description">{room.description}</p>
      </div>

      <div className="room-details">
        <div className="room-detail">
          <span>📍</span>
          <span>{room.location}</span>
        </div>

        <div className="room-detail">
          <span>🕒</span>
          <span>{room.time}</span>
        </div>

        <div className="room-detail">
          <span>👥</span>
          <span>{room.joined}/{room.capacity} people</span>
        </div>
      </div>

      <div className="room-card-footer">
        <div className="room-host">
          <div className="host-avatar">
            {(room.host || 'Campus member').charAt(0)}
          </div>
          <span>{room.host || 'Campus member'}</span>
        </div>

        <span className="spots-left">
          {unavailable ? 'Not accepting joins' : isWaitlisted ? 'You’re on the waitlist' : isFull ? 'No spots left' : lifecycle === 'starting' ? `Starts soon · ${spotsLeft} spots left` : `${spotsLeft} spots left`}
        </span>
      </div>

      {hostRatingSummary?.ratingCount > 0 && <div className="room-card-rating" aria-label={`Host rating ${(hostRatingSummary.totalStars / hostRatingSummary.ratingCount).toFixed(1)} out of 5`}><span>★</span> {(hostRatingSummary.totalStars / hostRatingSummary.ratingCount).toFixed(1)} <small>host rating · {hostRatingSummary.ratingCount}</small></div>}

      <button
        className="view-details-button"
        onClick={() => onViewDetails(room.id)}
      >
        View Details →
      </button>

      <ActivitySafetyActions activityType="room" activityId={room.id} hostUid={room.hostUid} hostName={room.host} isBlocked={isBlocked} isOwnActivity={isHost} onReport={onReport} onToggleBlock={onToggleBlock} />

      <button
        className={`join-button ${
          isJoined || isWaitlisted ? 'joined' : ''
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

    </div>
  )
}

export default RoomCard
