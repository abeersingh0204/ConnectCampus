import { useEffect, useRef, useState } from 'react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import Navbar from './components/Navbar'
import RoomsPage from './pages/RoomsPage'
import ActivityPage from './pages/ActivityPage'
import ProfilePage from './pages/ProfilePage'
import EventsPage from './pages/EventsPage'
import HistoryPage from './pages/HistoryPage'
import ReportsAdminPage from './pages/ReportsAdminPage'
import AuthPage from './pages/AuthPage'
import roomsData from './data/rooms'
import eventsData from './data/events'
import { auth, firebaseReady } from './lib/firebase'
import { isChitkaraEmail, isTenDigitRollNumber } from './lib/campusValidation'
import { addReminder, addToWaitlist, blockStudent, cancelEvent, cancelEventRegistration, cancelRoom, cancelRoomRegistration, createEvent, createRoom, getCampusAdminAccess, getProfile, joinEvent, joinRoom, listRoomParticipants, markNotificationRead, markReminderDelivered, removeFromWaitlist, removeReminder, reportActivity, saveHostRoomContact, saveProfile, saveRoomRating, unblockStudent, updateEvent, updateReport, updateRoom, watchHostRatingSummaries, watchMyBlockedStudents, watchMyEventRegistrations, watchMyReminders, watchMyRoomChatReads, watchMyRoomRatings, watchMyRoomRegistrations, watchMyWaitlists, watchNotifications, watchPublicEvents, watchPublicRooms, watchReports } from './lib/firestore'
import './App.css'

const emptyProfile = (user = {}) => ({ name: user.displayName || '', phone: '', email: user.email || '', rollNumber: '', photo: '', gender: '', course: '', year: '', age: '' })
const initialNotificationPermission = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission

function App() {
  const demoMode = import.meta.env.DEV && !firebaseReady
  const [authUser, setAuthUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(firebaseReady)
  const currentUserId = authUser?.uid || 'campusconnect-local-user'
  const [activePage, setActivePage] = useState('rooms')
  const [rooms, setRooms] = useState(() => demoMode ? roomsData : [])
  const [joinedRooms, setJoinedRooms] = useState([])
  const [events, setEvents] = useState(() => demoMode ? eventsData : [])
  const [registeredEvents, setRegisteredEvents] = useState([])
  const [profile, setProfile] = useState(() => emptyProfile())
  const [appError, setAppError] = useState('')
  const [notifications, setNotifications] = useState([])
  const [joiningRoomId, setJoiningRoomId] = useState(null)
  const [toast, setToast] = useState(null)
  const [waitlists, setWaitlists] = useState([])
  const [reminders, setReminders] = useState([])
  const [blockedUsers, setBlockedUsers] = useState([])
  const [roomRatings, setRoomRatings] = useState([])
  const [hostRatingSummaries, setHostRatingSummaries] = useState({})
  const [chatReads, setChatReads] = useState([])
  const [notificationPermission, setNotificationPermission] = useState(initialNotificationPermission)
  const [installPrompt, setInstallPrompt] = useState(null)
  const [campusAdminUid, setCampusAdminUid] = useState(null)
  const [reportState, setReportState] = useState({ uid: null, items: [] })
  const [reminderClock, setReminderClock] = useState(0)
  const handledReminders = useRef(new Set())
  const shownWaitlistOpenings = useRef(new Set())
  const writtenRoomContacts = useRef(new Set())
  const announcedNotifications = useRef(new Set())
  const hasNotificationBaseline = useRef(false)
  const isCampusAdmin = !!authUser && campusAdminUid === authUser.uid
  const reports = reportState.uid === authUser?.uid ? reportState.items : []

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const timer = window.setInterval(() => setReminderClock(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const handleInstallPrompt = (event) => { event.preventDefault(); setInstallPrompt(event) }
    window.addEventListener('beforeinstallprompt', handleInstallPrompt)
    return () => window.removeEventListener('beforeinstallprompt', handleInstallPrompt)
  }, [])

  useEffect(() => {
    if (!authUser || notifications.length === 0) { if (!authUser) hasNotificationBaseline.current = false; return }
    if (!hasNotificationBaseline.current) {
      notifications.forEach((item) => announcedNotifications.current.add(item.id))
      hasNotificationBaseline.current = true
      return
    }
    for (const item of notifications) {
      if (announcedNotifications.current.has(item.id)) continue
      announcedNotifications.current.add(item.id)
      if (!item.read && document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const options = { body: item.message, icon: '/campusconnect.svg', tag: item.id }
        if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then((registration) => registration?.showNotification('CampusConnect', options) || new Notification('CampusConnect', options)).catch(() => new Notification('CampusConnect', options))
        else new Notification('CampusConnect', options)
      }
    }
  }, [notifications, authUser])

  useEffect(() => {
    if (!firebaseReady || !auth) return undefined
    return onAuthStateChanged(auth, (user) => {
      setAuthLoading(false)
      if (user && !user.emailVerified) { signOut(auth); setAuthUser(null); return }
      if (user) setActivePage('rooms')
      setAuthUser(user)
    })
  }, [])

  useEffect(() => {
    if (!firebaseReady || !authUser) return undefined
    let active = true
    const handleError = (source) => (error) => {
      if (!active) return
      const denied = error.code === 'permission-denied' || /insufficient permissions/i.test(error.message)
      setAppError(denied ? `${source} are blocked by the Firestore rules currently published in Firebase.` : `${source} could not load: ${error.message}`)
    }
    getProfile(authUser.uid).then((saved) => { if (active) setProfile({ ...emptyProfile(authUser), ...saved, photo: saved?.photoUrl || '', email: authUser.email || '' }) }).catch(handleError('Your profile'))
    const subscriptions = [
      watchPublicRooms(setRooms, handleError('Room listings')),
      watchPublicEvents(setEvents, handleError('Event listings')),
      watchMyRoomRegistrations(authUser.uid, (rows) => setJoinedRooms(rows.map((row) => row.roomId)), handleError('Your room memberships')),
      watchMyEventRegistrations(authUser.uid, (rows) => setRegisteredEvents(rows.map((row) => row.eventId)), handleError('Your event registrations')),
      watchMyWaitlists(authUser.uid, setWaitlists, handleError('Your waitlists')),
      watchMyReminders(authUser.uid, setReminders, handleError('Your reminders')),
      watchMyBlockedStudents(authUser.uid, setBlockedUsers, handleError('Your blocked accounts')),
      watchMyRoomRatings(authUser.uid, setRoomRatings, handleError('Your room ratings')),
      watchHostRatingSummaries(setHostRatingSummaries, handleError('Host ratings')),
      watchMyRoomChatReads(authUser.uid, setChatReads, handleError('Your room chat')),
      watchNotifications(authUser.uid, setNotifications, handleError('Notifications')),
    ]
    return () => { active = false; subscriptions.forEach((unsubscribe) => unsubscribe()) }
  }, [authUser])

  useEffect(() => {
    if (!firebaseReady || !authUser?.email || !profile.name) return
    rooms.filter((room) => room.hostUid === authUser.uid && !writtenRoomContacts.current.has(String(room.id))).forEach((room) => {
      const key = String(room.id)
      writtenRoomContacts.current.add(key)
      saveHostRoomContact(key, authUser.uid, profile.name, authUser.email).catch(() => writtenRoomContacts.current.delete(key))
    })
  }, [authUser, profile.name, rooms])

  useEffect(() => {
    if (!firebaseReady || !authUser) return undefined
    let active = true
    getCampusAdminAccess(authUser.uid)
      .then((enabled) => { if (active) setCampusAdminUid(enabled ? authUser.uid : null) })
      .catch((error) => { if (active) setAppError(`Admin access could not be checked: ${error.message}`) })
    return () => { active = false }
  }, [authUser])

  useEffect(() => {
    if (!firebaseReady || !authUser || !isCampusAdmin) return undefined
    return watchReports((items) => setReportState({ uid: authUser.uid, items }), (error) => setAppError(`Reports could not load: ${error.message}`))
  }, [authUser, isCampusAdmin])

  useEffect(() => {
    for (const reminder of reminders) {
      if (reminder.status !== 'scheduled' || !reminder.remindAt || reminder.remindAt > reminderClock || handledReminders.current.has(reminder.id)) continue
      const activity = reminder.activityType === 'room'
        ? rooms.find((row) => String(row.id) === reminder.activityId)
        : events.find((row) => String(row.id) === reminder.activityId)
      if (!activity) continue
      handledReminders.current.add(reminder.id)
      if (['cancelled', 'completed'].includes(activity.status)) {
        if (authUser) removeReminder(authUser.uid, reminder.activityType, reminder.activityId).catch(() => {})
        continue
      }
      window.setTimeout(() => setToast({ message: `Reminder: ${reminder.activityName} starts soon.`, type: 'success' }), 0)
      if (authUser) markReminderDelivered(authUser.uid, reminder.id).catch(() => handledReminders.current.delete(reminder.id))
    }
  }, [reminders, reminderClock, authUser, rooms, events])

  useEffect(() => {
    const candidates = waitlists.filter((entry) => {
      if (entry.status !== 'waiting') return false
      const activity = entry.activityType === 'room'
        ? rooms.find((row) => String(row.id) === entry.activityId)
        : events.find((row) => String(row.id) === entry.activityId)
      if (!activity || activity.status !== 'upcoming') return false
      const count = Number(activity.joined || activity.attendees || 0)
      const start = new Date(activity.startsAt || 0).getTime()
      return count < Number(activity.capacity) && start > Date.now()
    })
    const newlyOpen = candidates.find((entry) => {
      const key = `${entry.activityType}_${entry.activityId}`
      if (shownWaitlistOpenings.current.has(key)) return false
      shownWaitlistOpenings.current.add(key)
      return true
    })
    if (newlyOpen) window.setTimeout(() => setToast({ message: `A spot opened in ${newlyOpen.activityName}. Open it to claim your place.`, type: 'success' }), 0)
  }, [waitlists, rooms, events])

  const handleJoin = async (roomId) => {
    if (joiningRoomId) return
    const room = rooms.find((item) => item.id === roomId)
    if (!room || room.hostUid === currentUserId || room.ownerId === currentUserId || room.host === 'You') return
    setJoiningRoomId(roomId)
    try {
      if (joinedRooms.includes(roomId)) {
        if (firebaseReady && authUser) await cancelRoomRegistration(authUser.uid, String(roomId))
        setJoinedRooms((prev) => prev.filter((id) => id !== roomId))
        setToast({ message: `You left ${room.activity}.`, type: 'success' })
      } else if (firebaseReady && authUser) {
        const fromWaitlist = waitlists.some((entry) => entry.activityType === 'room' && entry.activityId === String(roomId))
        await joinRoom(authUser.uid, String(roomId), fromWaitlist)
        setJoinedRooms((prev) => [...new Set([...prev, roomId])])
        if (fromWaitlist) setWaitlists((prev) => prev.filter((entry) => !(entry.activityType === 'room' && entry.activityId === String(roomId))))
        setToast({ message: fromWaitlist ? `You claimed a spot in ${room.activity}.` : `You joined ${room.activity}.`, type: 'success' })
      } else if (Number(room.joined) < Number(room.capacity)) {
        const fromWaitlist = waitlists.some((entry) => entry.activityType === 'room' && entry.activityId === String(roomId))
        setJoinedRooms((prev) => [...new Set([...prev, roomId])])
        if (fromWaitlist) setWaitlists((prev) => prev.filter((entry) => !(entry.activityType === 'room' && entry.activityId === String(roomId))))
        setRooms((prev) => prev.map((item) => item.id === roomId ? { ...item, joined: item.joined + 1 } : item))
        setToast({ message: `You joined ${room.activity}.`, type: 'success' })
      }
    } catch (error) {
      setToast({ message: /insufficient permissions/i.test(error.message)
        ? 'Could not join this room. Check that your profile is complete and the room is still open.'
        : error.message, type: 'error' })
    } finally { setJoiningRoomId(null) }
  }

  const handleToggleWaitlist = async (activityType, activityId) => {
    const existing = waitlists.find((entry) => entry.activityType === activityType && entry.activityId === String(activityId))
    const activity = (activityType === 'room' ? rooms : events).find((row) => String(row.id) === String(activityId))
    if (!activity) return
    try {
      if (existing) {
        if (firebaseReady && authUser) await removeFromWaitlist(authUser.uid, activityType, String(activityId))
        setWaitlists((previous) => previous.filter((item) => item.id !== existing.id))
        setToast({ message: `You left the ${activityType} waitlist.`, type: 'success' })
        return true
      } else {
        if (firebaseReady && authUser) await addToWaitlist(authUser.uid, activityType, String(activityId))
        setWaitlists((previous) => previous.some((item) => item.activityType === activityType && item.activityId === String(activityId))
          ? previous
          : [...previous, { id: `local_${activityType}_${activityId}`, activityType, activityId: String(activityId), activityName: activity.activity || activity.title, status: 'waiting' }])
        setToast({ message: `You’re on the waitlist for ${activity.activity || activity.title}.`, type: 'success' })
        return true
      }
    } catch (error) { setToast({ message: error.message, type: 'error' }); return false }
  }

  const handleCreateRoom = async (room) => {
    if (firebaseReady && (!profile.name || !isChitkaraEmail(profile.email) || !isTenDigitRollNumber(profile.rollNumber))) throw new Error('Complete your Chitkara student profile before hosting.')
    let saved = { ...room, id: Date.now(), ownerId: currentUserId, hostUid: currentUserId }
    if (firebaseReady) { const ref = await createRoom(saved, authUser.uid, authUser.email); saved = { ...saved, id: ref.id } }
    setRooms((prev) => [saved, ...prev])
    setToast({ message: 'Your room is live and ready for students to join.', type: 'success' })
  }
  const handleCreateEvent = async (event) => {
    if (firebaseReady && (!profile.name || !isChitkaraEmail(profile.email) || !isTenDigitRollNumber(profile.rollNumber))) throw new Error('Complete your Chitkara student profile before hosting.')
    let saved = { ...event, id: Date.now(), hostUid: currentUserId }
    if (firebaseReady) { const ref = await createEvent(saved, authUser.uid); saved = { ...saved, id: ref.id } }
    setEvents((prev) => [saved, ...prev]); setToast({ message: 'Your event is live.', type: 'success' }); return saved
  }
  const handleRegisterEvent = async (id) => {
    if (firebaseReady) {
      const fromWaitlist = waitlists.some((entry) => entry.activityType === 'event' && entry.activityId === String(id))
      await joinEvent(authUser.uid, String(id), fromWaitlist)
      if (fromWaitlist) setWaitlists((prev) => prev.filter((entry) => !(entry.activityType === 'event' && entry.activityId === String(id))))
      setToast({ message: fromWaitlist ? 'You claimed a place from the event waitlist.' : 'You’re registered for this event.', type: 'success' })
    }
    else {
      const event = events.find((row) => row.id === id)
      if (!event || event.status === 'cancelled' || event.attendees >= event.capacity) throw new Error('This event cannot accept registrations.')
      const fromWaitlist = waitlists.some((entry) => entry.activityType === 'event' && entry.activityId === String(id))
      setRegisteredEvents((prev) => [...new Set([...prev, id])])
      if (fromWaitlist) setWaitlists((prev) => prev.filter((entry) => !(entry.activityType === 'event' && entry.activityId === String(id))))
      setEvents((prev) => prev.map((row) => row.id === id ? { ...row, attendees: row.attendees + 1 } : row))
    }
  }
  const handleLeaveEvent = async (id) => {
    try {
      if (firebaseReady) await cancelEventRegistration(authUser.uid, String(id))
      else { setRegisteredEvents((prev) => prev.filter((item) => item !== id)); setEvents((prev) => prev.map((row) => row.id === id ? { ...row, attendees: Math.max(0, row.attendees - 1) } : row)) }
      setToast({ message: 'Your event registration was cancelled.', type: 'success' })
    } catch (error) { setToast({ message: error.message, type: 'error' }) }
  }
  const handleCancelEvent = async (id) => {
    try {
      if (firebaseReady) await cancelEvent(String(id))
      else setEvents((prev) => prev.map((row) => row.id === id ? { ...row, status: 'cancelled' } : row))
      setToast({ message: 'The event was cancelled and attendees were notified.', type: 'success' })
    } catch (error) { setToast({ message: error.message, type: 'error' }) }
  }
  const handleLeaveRoom = async (id) => {
    try {
      if (firebaseReady) await cancelRoomRegistration(authUser.uid, String(id))
      else { setJoinedRooms((prev) => prev.filter((item) => item !== id)); setRooms((prev) => prev.map((row) => row.id === id ? { ...row, joined: Math.max(1, row.joined - 1) } : row)) }
      setToast({ message: 'You left the room.', type: 'success' })
    } catch (error) { setToast({ message: error.message, type: 'error' }) }
  }
  const handleCancelRoom = async (id) => {
    if (!window.confirm('Are you sure you want to cancel this room?')) return
    try {
      if (firebaseReady) await cancelRoom(String(id))
      else setRooms((prev) => prev.map((row) => row.id === id ? { ...row, status: 'cancelled' } : row))
      setToast({ message: 'The room was cancelled and joined students were notified.', type: 'success' })
    } catch (error) { setToast({ message: error.message, type: 'error' }) }
  }
  const handleSaveProfile = async (updated) => {
    if (!isChitkaraEmail(updated.email)) throw new Error('Use your @chitkara.edu.in account.')
    if (!isTenDigitRollNumber(updated.rollNumber)) throw new Error('Roll number must contain exactly 10 digits.')
    if (firebaseReady) await saveProfile(authUser.uid, updated)
    setProfile(updated)
    setToast({ message: 'Your profile details were saved.', type: 'success' })
  }

  const handleReport = async (activityType, activityId, targetUid, reason, details) => {
    if (!firebaseReady || !authUser) throw new Error('Sign in to submit a private report.')
    await reportActivity(authUser.uid, activityType, activityId, targetUid, reason, details)
    setToast({ message: 'Your private report was submitted.', type: 'success' })
  }

  const handleToggleBlock = async (blockedUid, displayName) => {
    if (!firebaseReady || !authUser) { setToast({ message: 'Sign in to manage blocked accounts.', type: 'error' }); return }
    const alreadyBlocked = blockedUsers.some((item) => item.blockedUid === blockedUid)
    try {
      if (alreadyBlocked) {
        await unblockStudent(authUser.uid, blockedUid)
        setToast({ message: `${displayName} was unblocked.`, type: 'success' })
      } else {
        await blockStudent(authUser.uid, blockedUid, displayName)
        setToast({ message: `${displayName} was blocked. Their activities are now hidden.`, type: 'success' })
      }
    } catch (error) { setToast({ message: error.message, type: 'error' }) }
  }

  const handleToggleReminder = async (activityType, activity) => {
    const activityId = String(activity.id)
    const existing = reminders.find((item) => item.activityType === activityType && item.activityId === activityId)
    try {
      if (existing) {
        if (firebaseReady && authUser) await removeReminder(authUser.uid, activityType, activityId)
        setReminders((previous) => previous.filter((item) => item.id !== existing.id))
        setToast({ message: 'Reminder removed.', type: 'success' })
      } else {
        if (firebaseReady && authUser) await addReminder(authUser.uid, activityType, activityId, activity.activity || activity.title, activity.startsAt)
        const startsAt = new Date(activity.startsAt).getTime()
        const reminder = { id: `${authUser?.uid || 'local'}_${activityType}_${activityId}`, activityType, activityId, activityName: activity.activity || activity.title, status: 'scheduled', remindAt: Number.isFinite(startsAt) ? Math.max(Date.now(), startsAt - 30 * 60 * 1000) : Date.now() + 60_000 }
        setReminders((previous) => previous.some((item) => item.activityType === activityType && item.activityId === activityId) ? previous : [...previous, reminder])
        setToast({ message: 'Reminder set for 30 minutes before it starts.', type: 'success' })
      }
    } catch (error) { setToast({ message: error.message, type: 'error' }) }
  }
  const handleUpdateRoom = async (id, changes) => {
    try {
      if (firebaseReady) await updateRoom(String(id), changes)
      else setRooms((prev) => prev.map((row) => row.id === id ? { ...row, ...changes } : row))
      setToast({ message: 'Room settings updated.', type: 'success' })
    } catch (error) { setToast({ message: error.message, type: 'error' }) }
  }
  const handleUpdateEvent = async (id, changes) => {
    try {
      if (firebaseReady) await updateEvent(String(id), changes)
      else setEvents((prev) => prev.map((row) => row.id === id ? { ...row, ...changes } : row))
      setToast({ message: 'Event details updated.', type: 'success' })
    } catch (error) { setToast({ message: error.message, type: 'error' }) }
  }

  const handleLoadRoomParticipants = async (roomId) => firebaseReady
    ? listRoomParticipants(String(roomId))
    : []

  const handleEnableNotifications = async () => {
    if (typeof Notification === 'undefined') { setToast({ message: 'This browser does not support notifications.', type: 'error' }); return }
    const permission = await Notification.requestPermission()
    setNotificationPermission(permission)
    setToast({ message: permission === 'granted' ? 'CampusConnect notifications are enabled on this device.' : 'Notifications were not enabled. You can change this in browser settings.', type: permission === 'granted' ? 'success' : 'error' })
  }

  const handleInstallApp = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  if (!firebaseReady && import.meta.env.PROD) return <main className="auth-loading" role="alert">CampusConnect is unavailable because Firebase configuration is missing. Configure the required VITE_FIREBASE_* variables and redeploy.</main>
  if (firebaseReady && authLoading) return <main className="auth-loading">Connecting to CampusConnect…</main>
  if (firebaseReady && !authUser) return <AuthPage />
  return <>
    <Navbar activePage={activePage} onNavigate={setActivePage} isCampusAdmin={isCampusAdmin} installPrompt={installPrompt} onInstallApp={handleInstallApp} notificationPermission={notificationPermission} onEnableNotifications={handleEnableNotifications} profile={profile} notifications={notifications} onMarkNotificationRead={(id) => markNotificationRead(authUser.uid, id).catch((error) => setAppError(error.message))} />
    {appError && <div className="app-error-banner" role="alert">{appError}<button onClick={() => setAppError('')} aria-label="Dismiss error">×</button></div>}
    {toast && <div className={`action-toast ${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>{toast.message}<button type="button" aria-label="Dismiss message" onClick={() => setToast(null)}>×</button></div>}
    {activePage === 'rooms' ? <RoomsPage rooms={rooms} setRooms={setRooms} joinedRooms={joinedRooms} waitlists={waitlists} blockedUsers={blockedUsers} onJoin={handleJoin} onToggleWaitlist={handleToggleWaitlist} onReport={handleReport} onToggleBlock={handleToggleBlock} joiningRoomId={joiningRoomId} currentUserId={currentUserId} onCreateRoom={handleCreateRoom} onUpdateRoom={handleUpdateRoom} onCancelRoom={handleCancelRoom} hostName={profile.name || authUser?.displayName || 'Campus member'} firebaseReady={firebaseReady} hostRatingSummaries={hostRatingSummaries} /> :
        activePage === 'events' ? <EventsPage events={events} setEvents={setEvents} registeredEvents={registeredEvents} waitlists={waitlists} blockedUsers={blockedUsers} currentUserId={currentUserId} hostName={profile.name || authUser?.displayName || ''} onCreateEvent={handleCreateEvent} onRegisterEvent={handleRegisterEvent} onToggleWaitlist={handleToggleWaitlist} onReport={handleReport} onToggleBlock={handleToggleBlock} onUpdateEvent={handleUpdateEvent} onCancelEvent={handleCancelEvent} /> :
        activePage === 'activity' ? <ActivityPage rooms={rooms} joinedRooms={joinedRooms} waitlists={waitlists} reminders={reminders} blockedUsers={blockedUsers} onToggleWaitlist={handleToggleWaitlist} onToggleReminder={handleToggleReminder} onUnblockUser={handleToggleBlock} onReport={handleReport} onToggleBlock={handleToggleBlock} onLeaveRoom={handleLeaveRoom} onCancelRoom={handleCancelRoom} onUpdateRoom={handleUpdateRoom} onLoadRoomParticipants={handleLoadRoomParticipants} events={events} registeredEvents={registeredEvents} currentUserId={currentUserId} authUid={authUser?.uid} firebaseReady={firebaseReady} chatReads={chatReads} onLeaveEvent={handleLeaveEvent} onCancelEvent={handleCancelEvent} profile={profile} hostRatingSummaries={hostRatingSummaries} /> :
        activePage === 'history' ? <HistoryPage rooms={rooms} joinedRooms={joinedRooms} currentUserId={currentUserId} ratings={roomRatings} onRateRoom={async (roomId, stars, feedback, status = 'rated') => { if (firebaseReady && authUser) await saveRoomRating(authUser.uid, String(roomId), stars, feedback, status); setRoomRatings((previous) => [...previous.filter((rating) => rating.roomId !== String(roomId)), { roomId: String(roomId), stars, feedback, status, aggregated: status === 'rated' }]); setToast({ message: status === 'skipped' ? 'You skipped this rating. You can still rate it later.' : 'Thanks for rating your host.', type: 'success' }) }} /> :
        activePage === 'reports' && isCampusAdmin ? <ReportsAdminPage reports={reports} onUpdateReport={async (reportId, changes) => { await updateReport(reportId, changes, authUser.uid); setReportState((previous) => ({ uid: authUser.uid, items: previous.items.map((report) => report.id === reportId ? { ...report, ...changes, reviewedBy: authUser.uid, updatedAt: new Date() } : report) })) }} /> :
          <ProfilePage profile={profile} setProfile={setProfile} onSaveProfile={handleSaveProfile} hostRatingSummary={hostRatingSummaries[authUser?.uid]} emailLocked={firebaseReady} onSignOut={firebaseReady ? () => signOut(auth) : null} />}
  </>
}

export default App
