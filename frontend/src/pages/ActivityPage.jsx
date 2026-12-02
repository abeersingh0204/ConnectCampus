
import { useEffect, useState } from 'react'
import { getRoomLifecycle } from '../lib/roomStatus'
import { watchLatestRoomMessage } from '../lib/firestore'
import RoomChatModal from '../components/RoomChatModal'
import RoomCheckInControls from '../components/RoomCheckInControls'
import EventCheckInControls from '../components/EventCheckInControls'
import RoomHostContact from '../components/RoomHostContact'
import CalendarButton from '../components/CalendarButton'

const initialActivityClock = Date.now()

function ProfilePage({
  rooms,
  joinedRooms,
  onLeaveRoom,
  onCancelRoom,
  onUpdateRoom,
  onLoadRoomParticipants,
  waitlists = [],
  reminders = [],
  blockedUsers = [],
  onToggleWaitlist,
  onToggleReminder,
  onUnblockUser,
  events,
  registeredEvents,
  setRegisteredEvents,
  setEvents,
  currentUserId,
  authUid,
  firebaseReady = false,
  chatReads = [],
  onLeaveEvent,
  onCancelEvent,
  hostRatingSummaries = {},
  onReport,
  onToggleBlock,
  profile = {},
}) {
  const [activityClock, setActivityClock] = useState(initialActivityClock)
  useEffect(() => {
    const timer = window.setInterval(() => setActivityClock(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  const [openParticipantsRoom, setOpenParticipantsRoom] = useState(null)
  const [participantsByRoom, setParticipantsByRoom] = useState({})
  const [loadingParticipantsRoom, setLoadingParticipantsRoom] = useState(null)
  const [latestRoomMessages, setLatestRoomMessages] = useState({})
  const [activeChatRoom, setActiveChatRoom] = useState(null)
  const isCurrentRoom = (room) => !['completed', 'cancelled'].includes(getRoomLifecycle(room, activityClock))
  const myJoinedRooms = rooms.filter((room) => joinedRooms.some((id) => String(id) === String(room.id)) && isCurrentRoom(room))

  const myHostedRooms = rooms.filter((room) => (room.hostUid === currentUserId || room.ownerId === currentUserId || room.host === 'You') && isCurrentRoom(room))
  const myJoinedEvents = events.filter((event) => registeredEvents.includes(event.id))
  const myHostedEvents = events.filter((event) => event.hostUid === currentUserId)

  useEffect(() => {
    if (!firebaseReady || !authUid) return undefined
    const relevantRooms = rooms.filter((room) => (joinedRooms.some((id) => String(id) === String(room.id))
      || room.hostUid === currentUserId || room.ownerId === currentUserId || room.host === 'You')
      && !['completed', 'cancelled'].includes(getRoomLifecycle(room, activityClock)))
    const subscriptions = relevantRooms.map((room) => watchLatestRoomMessage(room.id, (message) => {
      setLatestRoomMessages((previous) => ({ ...previous, [room.id]: message }))
    }, () => {}))
    return () => subscriptions.forEach((unsubscribe) => unsubscribe())
  }, [firebaseReady, authUid, rooms, joinedRooms, currentUserId, activityClock])

  const unreadForRoom = (roomId) => {
    const marker = chatReads.find((item) => item.roomId === String(roomId))?.lastReadAt || 0
    const latest = latestRoomMessages[roomId]
    return Number(Boolean(latest && latest.senderUid !== authUid && new Date(latest.createdAt || 0).getTime() > marker))
  }

  const leaveEvent = async (eventId) => {
    if (onLeaveEvent) return onLeaveEvent(eventId)
    setRegisteredEvents((previous) => previous.filter((id) => id !== eventId))
    setEvents((previous) => previous.map((event) => event.id === eventId ? { ...event, attendees: Math.max(0, event.attendees - 1) } : event))
  }

  const cancelEvent = async (eventId) => {
    if (!window.confirm('Are you sure you want to cancel this event?')) return
    if (onCancelEvent) return onCancelEvent(eventId)
    setEvents((previous) => previous.filter((event) => event.id !== eventId))
    setRegisteredEvents((previous) => previous.filter((id) => id !== eventId))
  }

  const toggleParticipants = async (room) => {
    if (openParticipantsRoom === room.id) {
      setOpenParticipantsRoom(null)
      return
    }
    setOpenParticipantsRoom(room.id)
    if (Array.isArray(participantsByRoom[room.id])) return
    setLoadingParticipantsRoom(room.id)
    try {
      const participants = await onLoadRoomParticipants?.(room.id)
      setParticipantsByRoom((previous) => ({ ...previous, [room.id]: participants || [] }))
    } catch (error) {
      setParticipantsByRoom((previous) => ({ ...previous, [room.id]: { error: error.message } }))
    } finally {
      setLoadingParticipantsRoom(null)
    }
  }

  const totalActivities = myJoinedRooms.length + myHostedRooms.length + myJoinedEvents.length + myHostedEvents.length

  return (
    <main className="profile-page">

      {/* Profile Header */}
      <section className="profile-header">
        <div className="profile-avatar-large">{profile.photo ? <img src={profile.photo} alt="" /> : (profile.name || 'U').trim().charAt(0).toUpperCase()}</div>

        <div className="profile-header-info">
          <span className="section-eyebrow">MY ACCOUNT</span>
          <h1>Your Activity</h1>
          <p>Manage your campus activities, rooms, and events.</p>
        </div>

        <div className="profile-edit-button">
          <span>✦</span> Campus Member
        </div>
      </section>

      {/* Profile Stats */}
      <section className="profile-stats">
        <div className="profile-stat-card">
          <span className="stat-icon">🎯</span>
          <div>
            <h2>{totalActivities}</h2>
            <p>Total activities</p>
          </div>
        </div>

        <div className="profile-stat-card">
          <span className="stat-icon">🤝</span>
          <div>
            <h2>{myJoinedRooms.length + myJoinedEvents.length}</h2>
            <p>Rooms and events joined</p>
          </div>
        </div>

        <div className="profile-stat-card">
          <span className="stat-icon">⭐</span>
          <div>
            <h2>{myHostedRooms.length + myHostedEvents.length}</h2>
            <p>Rooms and events hosted</p>
          </div>
        </div>
      </section>

      {/* Joined Rooms */}
      <section className="my-rooms-section">
        <div className="my-rooms-heading">
          <div>
            <span className="section-eyebrow">YOUR ACTIVITIES</span>
            <h2>Joined Rooms</h2>
            <p>Rooms you've decided to be part of.</p>
          </div>

          <span className="room-count-badge">
            {myJoinedRooms.length}
          </span>
        </div>

        {myJoinedRooms.length > 0 ? (
          <div className="my-rooms-grid">
            {myJoinedRooms.map((room) => (
              <div className="my-room-card" key={room.id}>
                <div className="my-room-top">
                  <span className="my-room-emoji">{room.emoji}</span>
                  <span className="my-room-tag">Joined</span>
                </div>

                <h3>{room.activity}</h3>
                <p>{room.description}</p>
                <RoomHostContact room={room} isJoined firebaseReady={firebaseReady} isBlocked={blockedUsers.some((item) => (item.blockedUid || item) === room.hostUid)} onReport={onReport} onToggleBlock={onToggleBlock} />

                <div className="my-room-info">
                  <span>📍 {room.location}</span>
                  <span>🕒 {room.time}</span>
                  <span>👥 {room.joined}/{room.capacity} people</span>
                </div>

                <button className="reminder-toggle" type="button" disabled={reminders.some((reminder) => reminder.activityType === 'room' && reminder.activityId === String(room.id) && reminder.status === 'delivered')} onClick={() => onToggleReminder?.('room', room)}>
                  {reminders.some((reminder) => reminder.activityType === 'room' && reminder.activityId === String(room.id) && reminder.status === 'scheduled') ? '✓ Reminder set · 30 min before' : reminders.some((reminder) => reminder.activityType === 'room' && reminder.activityId === String(room.id) && reminder.status === 'delivered') ? '✓ Reminder sent' : 'Set a 30-minute reminder'}
                </button>

                <button className="room-chat-open" type="button" onClick={() => setActiveChatRoom(room)}>Room chat{unreadForRoom(room.id) > 0 && <span className="room-chat-unread">{unreadForRoom(room.id) > 9 ? '9+' : unreadForRoom(room.id)}</span>}</button>
                <RoomCheckInControls room={room} isHost={false} uid={authUid || currentUserId} displayName={profile.name} firebaseReady={firebaseReady} />

                <button
                  className="leave-room-button"
                  onClick={() => onLeaveRoom(room.id)}
                >
                  Leave Room
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="profile-empty-state">
            <span>🤝</span>
            <h3>You haven't joined any rooms yet</h3>
            <p>Explore campus activities and find your people!</p>
          </div>
        )}
      </section>

      {/* Joined Events */}
      <section className="my-rooms-section">
        <div className="my-rooms-heading"><div><span className="section-eyebrow">YOUR ACTIVITIES</span><h2>Joined Events</h2><p>Events you’ve registered for.</p></div><span className="room-count-badge">{myJoinedEvents.length}</span></div>
        {myJoinedEvents.length ? <div className="my-rooms-grid">{myJoinedEvents.map((event) => <div className="my-room-card" key={event.id}>
          <div className="my-room-top"><span className="my-room-emoji">{event.emoji}</span><span className="my-room-tag">Registered</span></div>
          <h3>{event.title}</h3><p>{event.description}</p>
          <div className="my-room-info"><span>🏛️ {event.club}</span><span>📍 {event.venue}</span><span>🗓️ {new Date(`${event.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' })} · {event.time}</span><span>Duty leave: {event.dutyLeave || 'Not specified'}</span></div>
          <button className="reminder-toggle" type="button" disabled={reminders.some((reminder) => reminder.activityType === 'event' && reminder.activityId === String(event.id) && reminder.status === 'delivered')} onClick={() => onToggleReminder?.('event', event)}>{reminders.some((reminder) => reminder.activityType === 'event' && reminder.activityId === String(event.id) && reminder.status === 'scheduled') ? '✓ Reminder set · 30 min before' : reminders.some((reminder) => reminder.activityType === 'event' && reminder.activityId === String(event.id) && reminder.status === 'delivered') ? '✓ Reminder sent' : 'Set a 30-minute reminder'}</button>
          <EventCheckInControls event={event} uid={authUid || currentUserId} firebaseReady={firebaseReady} />
          <CalendarButton activity={event} kind="event" />
          <button className="leave-room-button" onClick={() => leaveEvent(event.id)}>Cancel registration</button>
        </div>)}</div> : <div className="profile-empty-state"><span>🎟️</span><h3>You haven’t joined any events yet</h3><p>Explore Club Events and register for something happening on campus.</p></div>}
      </section>

      <section className="my-rooms-section">
        <div className="my-rooms-heading"><div><span className="section-eyebrow">IF A SPOT OPENS</span><h2>Your Waitlists</h2><p>We’ll let you know in CampusConnect when a place becomes available.</p></div><span className="room-count-badge">{waitlists.length}</span></div>
        {waitlists.length ? <div className="my-rooms-grid">{waitlists.map((item) => <div className="my-room-card waitlist-activity-card" key={item.id}><div className="my-room-top"><span className="my-room-tag">Waitlisted</span></div><h3>{item.activityName}</h3><p>{item.activityType === 'room' ? 'Campus room' : 'Club event'}</p><button className="leave-room-button" onClick={() => onToggleWaitlist?.(item.activityType, item.activityId)}>Leave waitlist</button></div>)}</div> : <div className="profile-empty-state"><span>⌛</span><h3>You’re not on any waitlists</h3><p>When an activity is full, join its waitlist to hear when a spot opens.</p></div>}
      </section>

      {/* Hosted Events */}
      <section className="my-rooms-section">
        <div className="my-rooms-heading"><div><span className="section-eyebrow">YOUR CREATIONS</span><h2>Hosted Events</h2><p>Events you’ve shared with campus.</p></div><span className="room-count-badge">{myHostedEvents.length}</span></div>
        {myHostedEvents.length ? <div className="my-rooms-grid">{myHostedEvents.map((event) => <div className="my-room-card" key={event.id}>
          <div className="my-room-top"><span className="my-room-emoji">{event.emoji}</span><span className="my-room-tag hosted">Host</span></div>
          <h3>{event.title}</h3><p>{event.description}</p>
          <div className="my-room-info"><span>🏛️ {event.club}</span><span>📍 {event.venue}</span><span>🗓️ {new Date(`${event.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' })} · {event.time}</span><span>👥 {event.attendees} registered · Host: {event.host}</span><span>Duty leave: {event.dutyLeave || 'Not specified'}</span></div>
          <CalendarButton activity={event} kind="event" />
          <EventCheckInControls event={event} isHost uid={authUid || currentUserId} firebaseReady={firebaseReady} />
          <button className="cancel-room-button" onClick={() => cancelEvent(event.id)}>Cancel Event</button>
        </div>)}</div> : <div className="profile-empty-state"><span>✨</span><h3>You haven’t hosted any events</h3><p>Host an event to bring your campus community together.</p></div>}
      </section>

      {/* Hosted Rooms */}
      <section className="my-rooms-section">
        <div className="my-rooms-heading">
          <div>
            <span className="section-eyebrow">YOUR CREATIONS</span>
            <h2>Hosted Rooms</h2>
            <p>Rooms you've created for other students.</p>
          </div>

          <span className="room-count-badge">
            {myHostedRooms.length}
          </span>
        </div>

        {myHostedRooms.length > 0 ? (
          <div className="my-rooms-grid">
            {myHostedRooms.map((room) => (
              <div className="my-room-card" key={room.id}>
                <div className="my-room-top">
                  <span className="my-room-emoji">{room.emoji}</span>
                  <span className="my-room-tag hosted">Host</span>
                </div>

                <h3>{room.activity}</h3>
                <p>{room.description}</p>

                <div className="my-room-info">
                  <span>📍 {room.location}</span>
                  <span>🕒 {room.time}</span>
                  <span>👥 {room.joined}/{room.capacity} people</span>
                </div>

                <div className="host-room-tools">
                  {hostRatingSummaries[room.hostUid]?.ratingCount > 0 && <div className="host-rating-pill">★ {(hostRatingSummaries[room.hostUid].totalStars / hostRatingSummaries[room.hostUid].ratingCount).toFixed(1)} <span>host rating · {hostRatingSummaries[room.hostUid].ratingCount}</span></div>}
                  <div className="host-capacity-control">
                    <label htmlFor={`room-capacity-${room.id}`}>Room size</label>
                    <select
                      id={`room-capacity-${room.id}`}
                      value={room.capacity}
                      aria-label={`Set capacity for ${room.activity}`}
                      onChange={(event) => onUpdateRoom?.(room.id, { capacity: Number(event.target.value) })}
                      disabled={room.status !== 'upcoming' || (room.startsAt && new Date(room.startsAt).getTime() <= Date.now())}
                    >
                      {[...new Set([room.capacity, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 30, 50, 100])]
                        .filter((size) => size >= Number(room.joined || 1))
                        .sort((a, b) => a - b)
                        .map((size) => <option key={size} value={size}>{size} people</option>)}
                    </select>
                  </div>
                  <button className="participants-toggle" type="button" onClick={() => toggleParticipants(room)}>
                    {openParticipantsRoom === room.id ? 'Hide participants' : `View participants (${Math.max(0, Number(room.joined || 1) - 1)})`}
                  </button>
                  <button className="room-chat-open" type="button" onClick={() => setActiveChatRoom(room)}>Room chat{unreadForRoom(room.id) > 0 && <span className="room-chat-unread">{unreadForRoom(room.id) > 9 ? '9+' : unreadForRoom(room.id)}</span>}</button>
                  <RoomCheckInControls room={room} isHost uid={authUid || currentUserId} displayName={profile.name} firebaseReady={firebaseReady} />
                </div>

                {openParticipantsRoom === room.id && <div className="room-participants-panel" aria-live="polite">
                  {loadingParticipantsRoom === room.id ? <p>Loading participants…</p> : Array.isArray(participantsByRoom[room.id])
                    ? participantsByRoom[room.id].length
                      ? participantsByRoom[room.id].map((participant) => <div className="room-participant" key={participant.id}>
                        <span className="participant-avatar">{participant.photoUrl ? <img src={participant.photoUrl} alt="" /> : (participant.displayName || 'S').charAt(0).toUpperCase()}</span>
                        <span>{participant.displayName || 'Campus student'}</span>
                        <small className={`participant-checkin ${participant.checkedIn ? 'checked-in' : ''}`}>{participant.checkedIn ? 'Checked in' : 'Not checked in'}</small>
                      </div>)
                      : <p>No one has joined this room yet.</p>
                    : <p role="alert">{participantsByRoom[room.id]?.error || 'Could not load participants.'}</p>}
                </div>}

                {room.status === 'upcoming' && <button
                  className="cancel-room-button"
                  onClick={() => onCancelRoom(room.id)}
                >Cancel Room and notify participants</button>}
              </div>
            ))}
          </div>
        ) : (
          <div className="profile-empty-state">
            <span>✨</span>
            <h3>You haven't hosted any rooms</h3>
            <p>Create your first room and bring people together!</p>
          </div>
        )}
      </section>

      {blockedUsers.length > 0 && <section className="my-rooms-section blocked-accounts-section"><div className="my-rooms-heading"><div><span className="section-eyebrow">YOUR SAFETY SETTINGS</span><h2>Blocked accounts</h2><p>Blocked students’ activities won’t appear in your listings.</p></div><span className="room-count-badge">{blockedUsers.length}</span></div><div className="blocked-account-list">{blockedUsers.map((item) => <div className="blocked-account-row" key={item.blockedUid}><span>{item.displayName || 'Campus student'}</span><button type="button" onClick={() => onUnblockUser?.(item.blockedUid, item.displayName || 'Campus student')}>Unblock</button></div>)}</div></section>}

      {activeChatRoom && <RoomChatModal room={activeChatRoom} uid={authUid || currentUserId} displayName={profile.name || 'Campus member'} firebaseReady={firebaseReady} onClose={() => setActiveChatRoom(null)} />}

    </main>
  )
}

export default ProfilePage
