import { useMemo, useState } from 'react'
import ActivitySafetyActions from '../components/ActivitySafetyActions'
import CalendarButton from '../components/CalendarButton'

const filters = ['All events', 'Arts & Culture', 'Technology', 'Sports', 'Community']

function formatDate(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short', month: 'short', day: 'numeric',
  })
}

function formatEventTime(time) {
  if (!/^\d{2}:\d{2}$/.test(time)) return time
  return new Date(`2000-01-01T${time}:00`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
}

function EventCard({ event, registered, waitlisted, isBlocked, isOwnActivity, onRegister, onDetails, onReport, onToggleBlock }) {
  const full = event.attendees >= event.capacity
  return (
    <article className="event-card">
      <div className={`event-art ${event.tone}`}>
        <span className="event-art-emoji" aria-hidden="true">{event.emoji}</span>
        <span className="event-category">{event.category}</span>
        <span className="event-date-tile"><strong>{new Date(`${event.date}T12:00:00`).getDate()}</strong><small>{new Date(`${event.date}T12:00:00`).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</small></span>
      </div>
      <div className="event-card-body">
        <span className="event-club">{event.club}</span>
        <h3>{event.title}</h3>
        <div className="event-meta"><span>◷</span>{formatDate(event.date)} · {event.time}</div>
        <div className="event-meta"><span>⌖</span>{event.venue}</div>
        <div className="event-card-footer">
          <span className="event-attendees">👥 {event.attendees} going</span>
          <button className="event-details-link" onClick={() => onDetails(event.id)}>Details <span>→</span></button>
        </div>
        <ActivitySafetyActions activityType="event" activityId={event.id} hostUid={event.hostUid} hostName={event.host} isBlocked={isBlocked} isOwnActivity={isOwnActivity} onReport={onReport} onToggleBlock={onToggleBlock} />
        <button className={`event-register-button ${registered || waitlisted ? 'registered' : ''}`} disabled={registered || ['cancelled', 'completed'].includes(event.status)} onClick={() => onRegister(event.id)}>
          {event.status === 'cancelled' ? 'Cancelled' : event.status === 'completed' ? 'Completed' : registered ? '✓ Registered' : waitlisted ? full ? 'Leave waitlist' : 'Claim open spot' : full ? 'Join waitlist' : 'Register for free'}
        </button>
        <CalendarButton activity={event} kind="event" />
      </div>
    </article>
  )
}

function EventsPage({ events, setEvents, registeredEvents, waitlists = [], blockedUsers = [], currentUserId, hostName, onCreateEvent, onRegisterEvent, onToggleWaitlist, onReport, onToggleBlock }) {
  const registeredIds = registeredEvents
  const [activeFilter, setActiveFilter] = useState('All events')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [notice, setNotice] = useState('')
  const [showHostForm, setShowHostForm] = useState(false)
  const [sortBy, setSortBy] = useState('soonest')
  const [nearbyLocation, setNearbyLocation] = useState('')

  const blockedIds = useMemo(() => blockedUsers.map((item) => typeof item === 'string' ? item : item.blockedUid), [blockedUsers])
  const isWaitlisted = (eventId) => waitlists.some((item) => item.activityType === 'event' && item.activityId === String(eventId))

  const filteredEvents = useMemo(() => events.filter((event) => {
    const matchesFilter = activeFilter === 'All events' || event.category === activeFilter
    const query = search.trim().toLowerCase()
    const matchesSearch = !query || [event.title, event.club, event.venue, event.category].some((value) => String(value || '').toLowerCase().includes(query))
    const matchesLocation = !nearbyLocation.trim() || String(event.venue || '').toLowerCase().includes(nearbyLocation.trim().toLowerCase())
    return matchesFilter && matchesSearch && matchesLocation && !blockedIds.includes(event.hostUid)
  }).sort((a, b) => {
    if (sortBy === 'popular') return Number(b.attendees || 0) - Number(a.attendees || 0)
    if (sortBy === 'nearby') {
      const query = nearbyLocation.trim().toLowerCase()
      return Number(!String(a.venue || '').toLowerCase().includes(query)) - Number(!String(b.venue || '').toLowerCase().includes(query))
    }
    return new Date(a.startsAt || '9999-12-31').getTime() - new Date(b.startsAt || '9999-12-31').getTime()
  }), [events, activeFilter, search, nearbyLocation, sortBy, blockedIds])

  const register = async (id) => {
    const event = events.find((item) => item.id === id)
    if (!event || registeredIds.includes(id)) return
    if (event.attendees >= event.capacity) {
      const wasWaitlisted = isWaitlisted(id)
      try {
        const changed = await onToggleWaitlist?.('event', id)
        if (changed === false) return
        setNotice(wasWaitlisted ? 'You left the event waitlist.' : `You’re on the waitlist for ${event.title}.`)
      } catch (error) { setNotice(error.message) }
      window.setTimeout(() => setNotice(''), 3500)
      return
    }
    try {
      if (onRegisterEvent) await onRegisterEvent(id)
    } catch (error) {
      setNotice(error.message)
      window.setTimeout(() => setNotice(''), 3500)
      return
    }
    setNotice(`You're registered for ${event.title}.`)
    window.setTimeout(() => setNotice(''), 3500)
  }

  const hostEvent = async (formData) => {
    const newEvent = {
      ...formData,
      id: Date.now(),
      hostUid: currentUserId,
      attendees: 0,
      capacity: Number(formData.capacity),
      tone: 'mint',
    }
    try {
      const createdEvent = onCreateEvent ? await onCreateEvent(newEvent) : newEvent
      if (!onCreateEvent) setEvents((previous) => [createdEvent, ...previous])
    } catch (error) {
      setNotice(error.message)
      window.setTimeout(() => setNotice(''), 3500)
      return
    }
    setActiveFilter('All events')
    setSearch('')
    setShowHostForm(false)
    setNotice('Your event is now listed in Club Events.')
    window.setTimeout(() => setNotice(''), 3500)
  }

  const selectedEvent = events.find((event) => event.id === selectedId)

  return (
    <main className="events-page">
      <section className="events-hero">
        <div className="events-hero-copy">
          <span className="events-eyebrow"><span className="eyebrow-dot" /> CAMPUS LIFE, TOGETHER</span>
          <h1>Make room for<br /><span>something memorable.</span></h1>
          <p>Discover the workshops, performances, and little campus moments worth showing up for.</p>
          <a className="events-hero-link" href="#discover-events">Explore upcoming events <span>↓</span></a>
        </div>
        <div className="events-hero-art" aria-hidden="true">
          <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
          <div className="hero-sticker sticker-star">✳</div><div className="hero-sticker sticker-sparkle">✦</div>
          <div className="hero-ticket"><span>YOU’RE INVITED</span><strong>Show up<br />& see.</strong><small>GOOD THINGS HAPPEN HERE</small></div>
          <div className="hero-confetti confetti-one">✦</div><div className="hero-confetti confetti-two">●</div>
        </div>
        <div className="hero-bottom-note"><span>✳</span> Your next favourite memory is on campus.</div>
      </section>

      <section className="events-discover" id="discover-events">
        <div className="events-section-heading">
          <div><span className="events-section-kicker">THE CAMPUS CALENDAR</span><h2>Find your next thing.</h2><p>Good people, good plans, right around the corner.</p></div>
          <button className="host-event-button" onClick={() => setShowHostForm(true)}>＋ Host an event</button>
        </div>

        <div className="events-toolbar">
          <div className="events-search"><span aria-hidden="true">⌕</span><input aria-label="Search events" placeholder="Search events, clubs, venues..." value={search} onChange={(event) => setSearch(event.target.value)} />{search && <button aria-label="Clear search" onClick={() => setSearch('')}>×</button>}</div>
          <div className="events-nearby-sort"><label><span>⌖</span><input aria-label="Filter by nearby campus venue" placeholder="Near a campus venue" value={nearbyLocation} onChange={(event) => setNearbyLocation(event.target.value)} /></label><select aria-label="Sort events" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="soonest">Soonest</option><option value="popular">Most popular</option><option value="nearby">Location match</option></select></div>
          <div className="events-filters" aria-label="Filter events">
            {filters.map((filter) => <button key={filter} className={activeFilter === filter ? 'active' : ''} onClick={() => setActiveFilter(filter)}>{filter}</button>)}
          </div>
        </div>

        <div className="events-results-line"><span><strong>{filteredEvents.length}</strong> upcoming {filteredEvents.length === 1 ? 'event' : 'events'}</span><span>ON CAMPUS <i>✦</i></span></div>

        {filteredEvents.length ? <div className="events-grid">{filteredEvents.map((event) => <EventCard key={event.id} event={event} registered={registeredIds.includes(event.id)} waitlisted={isWaitlisted(event.id)} isBlocked={blockedIds.includes(event.hostUid)} isOwnActivity={event.hostUid === currentUserId} onRegister={register} onDetails={setSelectedId} onReport={onReport} onToggleBlock={onToggleBlock} />)}</div> : <div className="events-empty"><span>✳</span><h3>No events found</h3><p>Try another search or choose a different category.</p></div>}
      </section>

      {notice && <div className="event-toast" role="status">✓ {notice}</div>}

      {showHostForm && <HostEventModal onClose={() => setShowHostForm(false)} onSubmit={hostEvent} hostName={hostName} />}

      {selectedEvent && !blockedIds.includes(selectedEvent.hostUid) && <div className="event-modal-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null) }}>
        <section className="event-modal" role="dialog" aria-modal="true" aria-labelledby="event-modal-title">
          <button className="event-modal-close" aria-label="Close event details" onClick={() => setSelectedId(null)}>×</button>
          <div className={`event-modal-art ${selectedEvent.tone}`}><span>{selectedEvent.emoji}</span><small>{selectedEvent.category}</small></div>
          <div className="event-modal-content"><span className="event-club">{selectedEvent.club}</span><h2 id="event-modal-title">{selectedEvent.title}</h2><p className="event-modal-description">{selectedEvent.description}</p>
            <div className="event-modal-facts"><div><small>DATE & TIME</small><strong>{formatDate(selectedEvent.date)}</strong><span>{selectedEvent.time}</span></div><div><small>VENUE</small><strong>{selectedEvent.venue}</strong><span>On campus</span></div><div><small>ATTENDANCE</small><strong>{selectedEvent.attendees} / {selectedEvent.capacity}</strong><span>Students registered</span></div>{selectedEvent.host && <div><small>HOST</small><strong>{selectedEvent.host}</strong><span>{selectedEvent.club}</span></div>}<div><small>DUTY LEAVE</small><strong>{selectedEvent.dutyLeave === 'Yes' ? 'Provided' : selectedEvent.dutyLeave === 'No' ? 'Not provided' : 'Not specified'}</strong><span>Check with your club for details</span></div></div>
            <ActivitySafetyActions activityType="event" activityId={selectedEvent.id} hostUid={selectedEvent.hostUid} hostName={selectedEvent.host} isBlocked={blockedIds.includes(selectedEvent.hostUid)} isOwnActivity={selectedEvent.hostUid === currentUserId} onReport={onReport} onToggleBlock={onToggleBlock} />
            <CalendarButton activity={selectedEvent} kind="event" />
            <button className={`event-register-button ${registeredIds.includes(selectedEvent.id) || isWaitlisted(selectedEvent.id) ? 'registered' : ''}`} disabled={registeredIds.includes(selectedEvent.id) || ['cancelled', 'completed'].includes(selectedEvent.status)} onClick={() => register(selectedEvent.id)}>{registeredIds.includes(selectedEvent.id) ? '✓ You’re registered' : isWaitlisted(selectedEvent.id) ? selectedEvent.attendees >= selectedEvent.capacity ? 'Leave waitlist' : 'Claim open spot' : selectedEvent.attendees >= selectedEvent.capacity ? 'Join waitlist' : 'Register for free'}</button>
          </div>
        </section>
      </div>}
    </main>
  )
}

function HostEventModal({ onClose, onSubmit, hostName }) {
  const [form, setForm] = useState({ club: '', title: '', description: '', dutyLeave: 'No', date: '', time: '', venue: '', host: hostName || '', capacity: 100, registrationDeadline: '' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  const submit = async (event) => {
    event.preventDefault()
    if (isSubmitting) return
    const startsAt = new Date(`${form.date}T${form.time}`)
    const deadline = new Date(form.registrationDeadline)
    if (startsAt <= new Date() || deadline <= new Date() || deadline >= startsAt) return
    setIsSubmitting(true)
    try {
      await onSubmit({ ...form, startsAt: startsAt.toISOString(), registrationDeadline: deadline.toISOString(), date: form.date, time: formatEventTime(form.time), category: 'Community', emoji: '🎉', club: form.club.trim(), title: form.title.trim(), description: form.description.trim(), host: form.host.trim() })
    } finally {
      setIsSubmitting(false)
    }
  }
  return <div className="event-modal-overlay" role="presentation" onMouseDown={(event) => { if (!isSubmitting && event.target === event.currentTarget) onClose() }}>
    <section className="host-event-modal" role="dialog" aria-modal="true" aria-labelledby="host-event-title">
      <div className="modal-header"><div><h2 id="host-event-title">Host an event</h2><p>Share your club’s next campus gathering.</p></div><button className="close-modal" aria-label="Close form" disabled={isSubmitting} onClick={onClose}>×</button></div>
      <form onSubmit={submit}>
        <label className="form-label" htmlFor="event-club">Club name</label><input className="form-input" id="event-club" required maxLength="80" value={form.club} onChange={update('club')} placeholder="e.g. Photography Society" />
        <label className="form-label" htmlFor="event-title">Event name</label><input className="form-input" id="event-title" required maxLength="100" value={form.title} onChange={update('title')} placeholder="What are you hosting?" />
        <label className="form-label" htmlFor="event-description">Description</label><textarea className="form-input form-textarea" id="event-description" required maxLength="500" rows="3" value={form.description} onChange={update('description')} placeholder="Give students a reason to come along..." />
        <label className="form-label" htmlFor="event-duty-leave">Will duty leave be provided?</label><select className="form-input" id="event-duty-leave" value={form.dutyLeave} onChange={update('dutyLeave')}><option>No</option><option>Yes</option></select>
        <div className="date-time-row"><div className="date-time-field"><label className="form-label" htmlFor="event-date">Date</label><input className="form-input" id="event-date" type="date" min={new Date().toISOString().slice(0, 10)} required value={form.date} onChange={update('date')} /></div><div className="date-time-field"><label className="form-label" htmlFor="event-time">Time</label><input className="form-input" id="event-time" type="time" required value={form.time} onChange={update('time')} /></div></div>
        <label className="form-label" htmlFor="event-deadline">Registration deadline</label><input className="form-input" id="event-deadline" type="datetime-local" required value={form.registrationDeadline} onChange={update('registrationDeadline')} />
        <label className="form-label" htmlFor="event-capacity">Maximum registrations</label><input className="form-input" id="event-capacity" type="number" min="1" max="500" required value={form.capacity} onChange={update('capacity')} />
        <label className="form-label" htmlFor="event-venue">Venue</label><input className="form-input" id="event-venue" required maxLength="120" value={form.venue} onChange={update('venue')} placeholder="Building, room, or campus location" />
        <label className="form-label" htmlFor="event-host">Host name</label><input className="form-input" id="event-host" required maxLength="80" readOnly={Boolean(hostName)} value={form.host} onChange={update('host')} placeholder="Your profile name" />
        <button className="create-room-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Publishing…' : 'Publish event'}</button>
      </form>
    </section>
  </div>
}

export default EventsPage
