import { useEffect, useState } from 'react'
import { watchRoomHostContact } from '../lib/firestore'
import ActivitySafetyActions from './ActivitySafetyActions'

function RoomHostContact({ room, isJoined, isHost = false, isBlocked = false, firebaseReady = false, onReport, onToggleBlock }) {
  const [contact, setContact] = useState(null)

  useEffect(() => {
    if (!firebaseReady || !isJoined || isHost || !room.hostUid) return undefined
    return watchRoomHostContact(room.id, setContact, () => setContact(null))
  }, [firebaseReady, isJoined, isHost, room.id, room.hostUid])

  if (!isJoined || isHost) return null
  return <section className="room-host-contact" aria-label="Host contact details">
    <div className="room-host-contact-avatar">{(contact?.hostName || room.host || 'H').trim().charAt(0).toUpperCase()}</div>
    <div className="room-host-contact-info"><span className="section-eyebrow">ROOM HOST</span><strong>{contact?.hostName || room.host || 'Campus host'}</strong>
      {contact?.hostEmail ? <a href={`mailto:${contact.hostEmail}`}>{contact.hostEmail}</a> : <small>Host email is not available yet.</small>}
    </div>
    {contact?.hostEmail && <a className="room-host-email-button" href={`mailto:${contact.hostEmail}`}>Email host</a>}
    <ActivitySafetyActions activityType="room" activityId={room.id} hostUid={room.hostUid} hostName={contact?.hostName || room.host} isBlocked={isBlocked} isOwnActivity={false} onReport={onReport} onToggleBlock={onToggleBlock} />
  </section>
}

export default RoomHostContact
