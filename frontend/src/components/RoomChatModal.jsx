import { useEffect, useRef, useState } from 'react'
import { markRoomChatRead, sendRoomMessage, watchRoomMessages } from '../lib/firestore'

function RoomChatModal({ room, uid, displayName, firebaseReady, onClose }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const bottomRef = useRef(null)

  useEffect(() => {
    if (!firebaseReady || !uid) return undefined
    const unsubscribe = watchRoomMessages(room.id, (rows) => {
      setMessages(rows)
      markRoomChatRead(uid, room.id).catch(() => {})
    }, (watchError) => setError(watchError.message))
    return unsubscribe
  }, [firebaseReady, room.id, uid])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const send = async (event) => {
    event.preventDefault()
    if (!text.trim()) return
    setSending(true); setError('')
    try {
      if (firebaseReady) await sendRoomMessage(uid, room.id, displayName, text)
      else setMessages((previous) => [...previous, { id: `${Date.now()}`, senderUid: uid, senderName: displayName, text: text.trim(), createdAt: new Date().toISOString() }])
      setText('')
    } catch (sendError) { setError(sendError.message || 'Could not send your message.') }
    finally { setSending(false) }
  }

  return <div className="room-chat-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="room-chat-dialog" role="dialog" aria-modal="true" aria-labelledby="room-chat-title">
      <header className="room-chat-header"><div><span className="section-eyebrow">ROOM CHAT</span><h2 id="room-chat-title">{room.activity}</h2><p>Only this room’s host and members can read messages.</p></div><button type="button" aria-label="Close room chat" onClick={onClose}>×</button></header>
      <div className="room-chat-messages" aria-live="polite">
        {messages.length ? messages.map((message) => <article key={message.id} className={`room-chat-message ${message.senderUid === uid ? 'mine' : ''}`}>
          <div><strong>{message.senderUid === uid ? 'You' : message.senderName || 'Campus member'}</strong><time>{message.createdAt ? new Date(message.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : 'Sending…'}</time></div>
          <p>{message.text}</p>
        </article>) : <div className="room-chat-empty"><span>💬</span><strong>Start the conversation</strong><p>Coordinate where to meet or share a quick update.</p></div>}
        <div ref={bottomRef} />
      </div>
      {error && <p className="room-chat-error" role="alert">{error}</p>}
      <form className="room-chat-compose" onSubmit={send}><label className="sr-only" htmlFor="room-chat-input">Write a message</label><textarea id="room-chat-input" rows={2} maxLength={1000} value={text} onChange={(event) => setText(event.target.value)} placeholder="Message your room…" /><button type="submit" disabled={sending || !text.trim()}>{sending ? 'Sending…' : 'Send'}</button></form>
    </section>
  </div>
}

export default RoomChatModal
