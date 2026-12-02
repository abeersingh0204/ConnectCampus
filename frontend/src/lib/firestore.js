import {
  Timestamp,
  addDoc,
  collection,
  doc,
  deleteDoc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { requireFirebase } from './firebase'

function database() {
  return requireFirebase().db
}

function timestamp(value) {
  if (value instanceof Timestamp) return value
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) throw new Error('Choose a valid date and time.')
  return Timestamp.fromDate(date)
}

function toClientRecord(snapshot) {
  const data = snapshot.data()
  for (const field of ['startsAt', 'registrationDeadline', 'cancelledAt']) {
    if (data[field] instanceof Timestamp) data[field] = data[field].toDate().toISOString()
  }
  const participants = Array.isArray(data.participantUids) ? data.participantUids : []
  if (data.joinedCount == null && participants.length) data.joinedCount = participants.length
  if (data.attendees == null && participants.length) data.attendees = participants.length
  if (data.joined == null) data.joined = data.joinedCount ?? participants.length
  if (data.attendees == null) data.attendees = data.attendeeCount ?? participants.length
  if (data.startsAt) {
    const startsAt = new Date(data.startsAt)
    data.date ||= startsAt.toISOString().slice(0, 10)
    data.time ||= startsAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    if (data.status === 'upcoming' && startsAt.getTime() <= Date.now()) data.status = 'completed'
  }
  return { id: snapshot.id, ...data }
}

function notificationRef(db) {
  return doc(collection(db, 'notifications'))
}

function campusProfile(snapshot, uid) {
  if (!snapshot.exists()) throw new Error('Complete your student profile before joining or hosting activities.')
  const profile = snapshot.data()
  if (profile.email?.toLowerCase() !== profile.authEmail?.toLowerCase() && profile.authEmail) {
    throw new Error('Your profile email does not match your signed-in account. Sign out and back in, then update your profile.')
  }
  if (!/^\d{10}$/.test(String(profile.rollNumber || ''))) {
    throw new Error('Save your 10-digit university roll number in your profile before continuing.')
  }
  return { name: profile.name || 'A student', uid }
}

export async function getProfile(uid) {
  const snapshot = await getDoc(doc(database(), 'profiles', uid))
  return snapshot.exists() ? snapshot.data() : null
}

export async function getCampusAdminAccess(uid) {
  const snapshot = await getDoc(doc(database(), 'admins', uid))
  return snapshot.exists() && snapshot.data().enabled === true
}

export function watchReports(onChange, onError) {
  return onSnapshot(collection(database(), 'reports'), (snapshot) => {
    onChange(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })))
  }, onError)
}

export async function updateReport(reportId, changes, adminUid) {
  await updateDoc(doc(database(), 'reports', String(reportId)), {
    ...changes,
    reviewedBy: adminUid,
    updatedAt: serverTimestamp(),
  })
}

export async function saveProfile(uid, profile) {
  const profileFields = { ...profile }
  delete profileFields.photo
  delete profileFields.photoUrl
  await setDoc(doc(database(), 'profiles', uid), {
    ...profileFields,
    authEmail: profile.email,
    photoUrl: profile.photo || profile.photoUrl || null,
    updatedAt: serverTimestamp(),
  }, { merge: true })
}

export async function saveHostRoomContact(roomId, hostUid, hostName, hostEmail) {
  await setDoc(doc(database(), 'roomHostContacts', String(roomId)), {
    roomId: String(roomId),
    hostUid,
    hostName: String(hostName || 'Campus member').slice(0, 80),
    hostEmail: String(hostEmail || '').toLowerCase(),
    updatedAt: serverTimestamp(),
  }, { merge: true })
}

export function watchRoomHostContact(roomId, onChange, onError) {
  return onSnapshot(doc(database(), 'roomHostContacts', String(roomId)), (snapshot) => onChange(snapshot.exists() ? snapshot.data() : null), onError)
}

function activityRef(db, activityType, activityId) {
  const collectionName = activityType === 'room' ? 'rooms' : 'events'
  return doc(db, collectionName, String(activityId))
}

function waitlistRef(db, uid, activityType, activityId) {
  return doc(db, 'waitlists', `${uid}_${activityType}_${activityId}`)
}

export async function addToWaitlist(uid, activityType, activityId) {
  if (!['room', 'event'].includes(activityType)) throw new Error('Choose a valid activity.')
  const db = database()
  const reference = activityRef(db, activityType, activityId)
  const ownWaitlistRef = waitlistRef(db, uid, activityType, activityId)
  const profileRef = doc(db, 'profiles', uid)
  const [activitySnapshot, profileSnapshot, ownWaitlistSnapshot] = await Promise.all([getDoc(reference), getDoc(profileRef), getDoc(ownWaitlistRef)])
  if (!activitySnapshot.exists()) throw new Error('This activity is no longer available.')
  if (ownWaitlistSnapshot.exists()) throw new Error('You’re already on this waitlist.')
  campusProfile(profileSnapshot, uid)
  const activity = activitySnapshot.data()
  const participants = activity.participantUids || []
  const count = Number(activity.joinedCount ?? activity.attendeeCount ?? participants.length)
  if (activity.hostUid === uid) throw new Error('Hosts cannot join their own waitlist.')
  if (participants.includes(uid)) throw new Error('You already joined this activity.')
  if (activity.status !== 'upcoming') throw new Error('This activity is no longer accepting students.')
  const start = activity.startsAt instanceof Timestamp ? activity.startsAt.toMillis() : new Date(activity.startsAt).getTime()
  if (!Number.isFinite(start) || start <= Date.now()) throw new Error('This activity has already started or ended.')
  if (count < Number(activity.capacity)) throw new Error('A spot just opened. Join the activity now.')
  await setDoc(ownWaitlistRef, {
    uid,
    activityType,
    activityId: String(activityId),
    activityName: activity.activity || activity.title || 'Campus activity',
    hostUid: activity.hostUid,
    status: 'waiting',
    createdAt: serverTimestamp(),
  })
}

export async function removeFromWaitlist(uid, activityType, activityId) {
  await deleteDoc(waitlistRef(database(), uid, activityType, activityId))
}

export function watchMyWaitlists(uid, onChange, onError) {
  return onSnapshot(query(collection(database(), 'waitlists'), where('uid', '==', uid)), (snapshot) => {
    onChange(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })))
  }, onError)
}

export async function addReminder(uid, activityType, activityId, activityName, startsAtValue) {
  const startsAt = timestamp(startsAtValue)
  const startMs = startsAt.toMillis()
  if (startMs <= Date.now()) return
  const remindAt = Timestamp.fromMillis(Math.max(Date.now(), startMs - 30 * 60 * 1000))
  const reference = doc(database(), 'reminders', `${uid}_${activityType}_${activityId}`)
  await setDoc(reference, {
    uid,
    activityType,
    activityId: String(activityId),
    activityName,
    startsAt,
    remindAt,
    status: 'scheduled',
    createdAt: serverTimestamp(),
  })
}

export function watchMyReminders(uid, onChange, onError) {
  return onSnapshot(query(collection(database(), 'reminders'), where('uid', '==', uid)), (snapshot) => {
    onChange(snapshot.docs.map((item) => {
      const data = item.data()
      return { id: item.id, ...data, startsAt: data.startsAt?.toDate?.().toISOString(), remindAt: data.remindAt?.toDate?.().getTime() }
    }))
  }, onError)
}

export async function markReminderDelivered(uid, reminderId) {
  await updateDoc(doc(database(), 'reminders', String(reminderId)), { status: 'delivered', deliveredAt: serverTimestamp() })
}

export async function removeReminder(uid, activityType, activityId) {
  await deleteDoc(doc(database(), 'reminders', `${uid}_${activityType}_${activityId}`))
}

export async function reportActivity(uid, activityType, activityId, targetUid, reason, details = '') {
  await addDoc(collection(database(), 'reports'), {
    reporterUid: uid,
    activityType,
    activityId: String(activityId),
    targetUid: targetUid || '',
    reason,
    details: String(details).trim().slice(0, 500),
    status: 'open',
    createdAt: serverTimestamp(),
  })
}

export async function saveRoomRating(uid, roomId, stars, feedback = '', status = 'rated') {
  if (status !== 'rated' && status !== 'skipped') throw new Error('Choose a valid rating action.')
  if (status === 'rated' && (!Number.isInteger(Number(stars)) || Number(stars) < 1 || Number(stars) > 5)) {
    throw new Error('Choose a rating from 1 to 5 stars.')
  }
  const db = database()
  const ratingRef = doc(db, 'roomRatings', `${uid}_${roomId}`)
  const roomRef = doc(db, 'rooms', String(roomId))
  const registrationRef = doc(db, 'roomRegistrations', `${uid}_${roomId}`)
  await runTransaction(db, async (transaction) => {
    const [roomSnapshot, ratingSnapshot, registrationSnapshot] = await Promise.all([
      transaction.get(roomRef),
      transaction.get(ratingRef),
      transaction.get(registrationRef),
    ])
    if (!roomSnapshot.exists()) throw new Error('This room is no longer available.')
    const room = roomSnapshot.data()
    if (!room.hostUid) throw new Error('This room does not have a valid host.')
    const startsAt = room.startsAt instanceof Timestamp ? room.startsAt.toMillis() : new Date(room.startsAt).getTime()
    if (room.status === 'cancelled' || !Number.isFinite(startsAt) || startsAt > Date.now()) throw new Error('You can rate a room after it has ended.')
    if (room.hostUid === uid) throw new Error('Hosts can’t rate their own room.')
    if (!registrationSnapshot.exists()) throw new Error('Only students who joined this room can rate its host.')
    const previousRating = ratingSnapshot.exists() ? ratingSnapshot.data() : null
    if (status === 'skipped' && previousRating) return
    const hostUid = room.hostUid
    const nextRating = {
      uid,
      roomId: String(roomId),
      hostUid,
      status,
      stars: status === 'rated' ? Number(stars) : 0,
      feedback: status === 'rated' ? String(feedback).trim().slice(0, 500) : '',
      aggregated: status === 'rated',
      updatedAt: serverTimestamp(),
    }

    if (status === 'rated') {
      const summaryRef = doc(db, 'hostRatingSummaries', hostUid)
      const summarySnapshot = await transaction.get(summaryRef)
      const summary = summarySnapshot.exists() ? summarySnapshot.data() : { ratingCount: 0, totalStars: 0 }
      const wasAggregated = previousRating?.status === 'rated' && previousRating.aggregated === true
      transaction.set(summaryRef, {
        hostUid,
        ratingCount: Number(summary.ratingCount || 0) + (wasAggregated ? 0 : 1),
        totalStars: Number(summary.totalStars || 0) + nextRating.stars - (wasAggregated ? Number(previousRating.stars) : 0),
        sourceRoomId: String(roomId),
        updatedAt: serverTimestamp(),
      })
    }
    transaction.set(ratingRef, nextRating)
  })
}

export function watchMyRoomRatings(uid, onChange, onError) {
  return onSnapshot(query(collection(database(), 'roomRatings'), where('uid', '==', uid)), (snapshot) => {
    onChange(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })))
  }, onError)
}

export function watchHostRatingSummaries(onChange, onError) {
  return onSnapshot(collection(database(), 'hostRatingSummaries'), (snapshot) => {
    onChange(Object.fromEntries(snapshot.docs.map((item) => [item.id, item.data()])))
  }, onError)
}

export async function blockStudent(uid, blockedUid, displayName = '') {
  if (!blockedUid || blockedUid === uid) throw new Error('You cannot block your own account.')
  await setDoc(doc(database(), 'blocks', `${uid}_${blockedUid}`), {
    ownerUid: uid,
    blockedUid,
    displayName,
    createdAt: serverTimestamp(),
  })
}

export async function unblockStudent(uid, blockedUid) {
  await deleteDoc(doc(database(), 'blocks', `${uid}_${blockedUid}`))
}

export function watchMyBlockedStudents(uid, onChange, onError) {
  return onSnapshot(query(collection(database(), 'blocks'), where('ownerUid', '==', uid)), (snapshot) => {
    onChange(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })))
  }, onError)
}

export async function listPublicRooms() {
  const snapshot = await getDocs(collection(database(), 'rooms'))
  return snapshot.docs.map(toClientRecord)
}

export function watchPublicRooms(onChange, onError) {
  return onSnapshot(collection(database(), 'rooms'), (snapshot) => {
    onChange(snapshot.docs.map(toClientRecord))
  }, onError)
}

export async function createRoom(room, hostUid, hostEmail) {
  const db = database()
  const roomFields = { ...room }
  for (const field of ['id', 'ownerId', 'joined', 'joinedCount', 'participantUids', 'hostUid']) delete roomFields[field]
  const startsAt = timestamp(room.startsAt)
  if (startsAt.toMillis() <= Date.now()) throw new Error('Choose a future date and time.')
  const reference = await addDoc(collection(db, 'rooms'), {
    ...roomFields,
    startsAt,
    hostUid,
    status: 'upcoming',
    participantUids: [hostUid],
    joinedCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  try { await saveHostRoomContact(reference.id, hostUid, room.host, hostEmail) } catch (error) { console.warn('Room created, but host contact details could not be saved.', error) }
  return reference
}

export async function updateRoom(roomId, changes) {
  const db = database()
  const safeChanges = { ...changes, updatedAt: serverTimestamp() }
  if (safeChanges.startsAt) safeChanges.startsAt = timestamp(safeChanges.startsAt)
  delete safeChanges.id
  delete safeChanges.hostUid
  delete safeChanges.participantUids
  delete safeChanges.joinedCount
  await updateDoc(doc(db, 'rooms', String(roomId)), safeChanges)
}

export async function cancelRoom(roomId) {
  const db = database()
  const roomRef = doc(db, 'rooms', String(roomId))
  const room = await getDoc(roomRef)
  if (!room.exists()) throw new Error('This room no longer exists.')
  const roomData = room.data()
  const registrations = await getDocs(query(collection(db, 'roomRegistrations'), where('roomId', '==', String(roomId))))
  const batch = writeBatch(db)
  batch.update(roomRef, { status: 'cancelled', cancelledAt: serverTimestamp(), updatedAt: serverTimestamp() })
  registrations.docs.forEach((registration) => {
    if (registration.data().uid === roomData.hostUid) return
    const target = notificationRef(db)
    batch.set(target, {
      recipientUid: registration.data().uid,
      actorUid: roomData.hostUid,
      type: 'room_cancelled',
      roomId: String(roomId),
      sourceId: registration.id,
      message: `${roomData.activity} has been cancelled by its host.`,
      read: false,
      createdAt: serverTimestamp(),
    })
  })
  await batch.commit()
}

export async function listRoomParticipants(roomId) {
  const db = database()
  const [snapshot, attendance] = await Promise.all([
    getDocs(query(collection(db, 'roomRegistrations'), where('roomId', '==', String(roomId)))),
    getDocs(query(collection(db, 'roomAttendance'), where('roomId', '==', String(roomId)))),
  ])
  const checkedInUids = new Set(attendance.docs.map((item) => item.data().uid))
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data(), checkedIn: checkedInUids.has(item.data().uid) }))
}

export async function joinRoom(uid, roomId, fromWaitlist = false) {
  const db = database()
  const roomRef = doc(db, 'rooms', String(roomId))
  const registrationRef = doc(db, 'roomRegistrations', `${uid}_${roomId}`)
  const profileRef = doc(db, 'profiles', uid)
  const myWaitlistRef = waitlistRef(db, uid, 'room', roomId)
  const noticeRef = notificationRef(db)
  let joinedRoom
  await runTransaction(db, async (transaction) => {
    const reads = [transaction.get(roomRef), transaction.get(profileRef)]
    if (fromWaitlist) reads.push(transaction.get(myWaitlistRef))
    const [roomSnapshot, profileSnapshot, waitlistSnapshot] = await Promise.all(reads)
    if (fromWaitlist && !waitlistSnapshot?.exists()) throw new Error('Your waitlist entry has expired. Join the waitlist again if the room is full.')
    if (!roomSnapshot.exists()) throw new Error('This room is no longer available.')
    const room = roomSnapshot.data()
    const actor = campusProfile(profileSnapshot, uid)
    if (room.hostUid === uid) throw new Error('Hosts are already counted in their room and cannot join it.')
    if (room.status === 'cancelled') throw new Error('This room has been cancelled.')
    const startsAt = room.startsAt instanceof Timestamp ? room.startsAt.toMillis() : new Date(room.startsAt).getTime()
    if (!Number.isFinite(startsAt) || startsAt <= Date.now()) throw new Error('This room has already started or ended.')
    const participants = Array.isArray(room.participantUids) ? room.participantUids : [room.hostUid]
    if (participants.includes(uid)) throw new Error('You have already joined this room.')
    const count = Number(room.joinedCount ?? room.joined ?? participants.length)
    if (count >= Number(room.capacity)) throw new Error('This room is full.')
    transaction.update(roomRef, {
      participantUids: [...participants, uid],
      joinedCount: count + 1,
      updatedAt: serverTimestamp(),
    })
    transaction.set(registrationRef, {
      uid,
      roomId: String(roomId),
      displayName: actor.name,
      photoUrl: '',
      createdAt: serverTimestamp(),
    })
    if (fromWaitlist) transaction.delete(myWaitlistRef)
    joinedRoom = { hostUid: room.hostUid, activity: room.activity, actorName: actor.name, startsAt: room.startsAt }
  })

  // The membership is the essential operation. A rules mismatch on the optional
  // host notification must not roll back a successful join.
  if (joinedRoom) {
    try { await addReminder(uid, 'room', roomId, joinedRoom.activity, joinedRoom.startsAt) } catch (error) { console.warn('Room joined, but its reminder could not be saved.', error) }
    try {
      await setDoc(noticeRef, {
        recipientUid: joinedRoom.hostUid,
        actorUid: uid,
        type: 'room_joined',
        roomId: String(roomId),
        sourceId: registrationRef.id,
        message: `${joinedRoom.actorName} joined your ${joinedRoom.activity} room.`,
        read: false,
        createdAt: serverTimestamp(),
      })
    } catch (error) {
      console.warn('Room joined, but the host notification could not be sent.', error)
    }
  }
}

export async function leaveRoom(uid, roomId) {
  const db = database()
  const roomRef = doc(db, 'rooms', String(roomId))
  const registrationRef = doc(db, 'roomRegistrations', `${uid}_${roomId}`)
  const profileRef = doc(db, 'profiles', uid)
  const noticeRef = notificationRef(db)
  let departedRoom
  await runTransaction(db, async (transaction) => {
    const [roomSnapshot, registrationSnapshot, profileSnapshot] = await Promise.all([
      transaction.get(roomRef), transaction.get(registrationRef), transaction.get(profileRef),
    ])
    if (!roomSnapshot.exists() || !registrationSnapshot.exists()) return
    const room = roomSnapshot.data()
    const actor = campusProfile(profileSnapshot, uid)
    if (room.hostUid === uid) throw new Error('The host cannot leave their own room. Cancel the room instead.')
    const participants = Array.isArray(room.participantUids) ? room.participantUids : [room.hostUid]
    const count = Number(room.joinedCount ?? room.joined ?? participants.length)
    transaction.update(roomRef, {
      participantUids: participants.filter((participantUid) => participantUid !== uid),
      joinedCount: Math.max(1, count - 1),
      updatedAt: serverTimestamp(),
    })
    transaction.delete(registrationRef)
    departedRoom = { hostUid: room.hostUid, activity: room.activity, actorName: actor.name }
  })
  try { await removeReminder(uid, 'room', roomId) } catch (error) { console.warn('Room membership changed, but its reminder could not be removed.', error) }
  if (departedRoom) {
    try {
      await setDoc(noticeRef, {
        recipientUid: departedRoom.hostUid,
        actorUid: uid,
        type: 'room_left',
        roomId: String(roomId),
        sourceId: registrationRef.id,
        message: `${departedRoom.actorName} left your ${departedRoom.activity} room.`,
        read: false,
        createdAt: serverTimestamp(),
      })
    } catch (error) { console.warn('Room membership changed, but the host notification could not be sent.', error) }
  }
}

export async function listMyRoomRegistrations(uid) {
  const registrations = query(collection(database(), 'roomRegistrations'), where('uid', '==', uid))
  const snapshot = await getDocs(registrations)
  return snapshot.docs.map((item) => ({ ...item.data(), id: item.id }))
}

export function watchMyRoomRegistrations(uid, onChange, onError) {
  const registrations = query(collection(database(), 'roomRegistrations'), where('uid', '==', uid))
  return onSnapshot(registrations, (snapshot) => {
    onChange(snapshot.docs.map((item) => ({ ...item.data(), id: item.id })))
  }, onError)
}

export function watchRoomMessages(roomId, onChange, onError) {
  const messages = query(collection(database(), 'roomMessages'), where('roomId', '==', String(roomId)), orderBy('createdAt', 'desc'), limit(100))
  return onSnapshot(messages, (snapshot) => {
    const rows = snapshot.docs.map((item) => {
      const data = item.data()
      return { id: item.id, ...data, createdAt: data.createdAt?.toDate?.().toISOString() || null }
    }).reverse()
    onChange(rows)
  }, onError)
}

export function watchLatestRoomMessage(roomId, onChange, onError) {
  const latest = query(collection(database(), 'roomMessages'), where('roomId', '==', String(roomId)), orderBy('createdAt', 'desc'), limit(1))
  return onSnapshot(latest, (snapshot) => {
    const item = snapshot.docs[0]
    if (!item) { onChange(null); return }
    const data = item.data()
    onChange({ id: item.id, ...data, createdAt: data.createdAt?.toDate?.().toISOString() || null })
  }, onError)
}

export async function sendRoomMessage(uid, roomId, senderName, text) {
  const content = String(text).trim()
  if (!content || content.length > 1000) throw new Error('Messages must be between 1 and 1,000 characters.')
  const db = database()
  const roomSnapshot = await getDoc(doc(db, 'rooms', String(roomId)))
  if (!roomSnapshot.exists()) throw new Error('This room is no longer available.')
  const room = roomSnapshot.data()
  const participants = Array.isArray(room.participantUids) ? room.participantUids : [room.hostUid]
  if (!participants.includes(uid)) throw new Error('Only room members can send messages.')
  const messageRef = doc(collection(db, 'roomMessages'))
  const batch = writeBatch(db)
  batch.set(messageRef, {
    roomId: String(roomId),
    senderUid: uid,
    senderName: String(senderName || 'Campus member').slice(0, 80),
    text: content,
    createdAt: serverTimestamp(),
  })
  for (const recipientUid of participants) {
    if (recipientUid === uid) continue
    batch.set(notificationRef(db), {
      recipientUid,
      actorUid: uid,
      type: 'room_message',
      roomId: String(roomId),
      sourceId: messageRef.id,
      message: `New message in ${room.activity || 'your room'}.`,
      read: false,
      createdAt: serverTimestamp(),
    })
  }
  await batch.commit()
}

export function watchMyRoomChatReads(uid, onChange, onError) {
  return onSnapshot(query(collection(database(), 'roomChatReads'), where('uid', '==', uid)), (snapshot) => {
    onChange(snapshot.docs.map((item) => ({ id: item.id, ...item.data(), lastReadAt: item.data().lastReadAt?.toDate?.().getTime() || 0 })))
  }, onError)
}

export async function markRoomChatRead(uid, roomId) {
  await setDoc(doc(database(), 'roomChatReads', `${uid}_${roomId}`), {
    uid,
    roomId: String(roomId),
    lastReadAt: serverTimestamp(),
  }, { merge: true })
}

export async function getRoomChatRead(uid, roomId) {
  const snapshot = await getDoc(doc(database(), 'roomChatReads', `${uid}_${roomId}`))
  return snapshot.exists() ? snapshot.data().lastReadAt?.toDate?.().getTime() || 0 : 0
}

export async function startRoomCheckIn(roomId, hostUid) {
  const values = new Uint32Array(1)
  crypto.getRandomValues(values)
  const code = String(values[0] % 1_000_000).padStart(6, '0')
  await setDoc(doc(database(), 'roomCheckIns', String(roomId)), {
    roomId: String(roomId),
    hostUid,
    code,
    open: true,
    updatedAt: serverTimestamp(),
  })
  return code
}

export async function closeRoomCheckIn(roomId) {
  await updateDoc(doc(database(), 'roomCheckIns', String(roomId)), { open: false, updatedAt: serverTimestamp() })
}

export async function getRoomCheckIn(roomId) {
  const snapshot = await getDoc(doc(database(), 'roomCheckIns', String(roomId)))
  return snapshot.exists() ? snapshot.data() : null
}

export function watchRoomCheckIn(roomId, onChange, onError) {
  return onSnapshot(doc(database(), 'roomCheckIns', String(roomId)), (snapshot) => {
    onChange(snapshot.exists() ? snapshot.data() : null)
  }, onError)
}

export function watchMyRoomAttendance(uid, roomId, onChange, onError) {
  return onSnapshot(doc(database(), 'roomAttendance', `${uid}_${roomId}`), (snapshot) => onChange(snapshot.exists() ? snapshot.data() : null), onError)
}

export async function submitRoomCheckIn(uid, roomId, code, displayName) {
  const db = database()
  const registration = await getDoc(doc(db, 'roomRegistrations', `${uid}_${roomId}`))
  if (!registration.exists()) throw new Error('Only students registered for this room can check in.')
  const registeredName = registration.data().displayName || displayName || 'Campus student'
  const attendanceRef = doc(db, 'roomAttendance', `${uid}_${roomId}`)
  await setDoc(attendanceRef, { uid, roomId: String(roomId), displayName: String(registeredName).slice(0, 80), checkInCode: String(code).trim(), checkedInAt: serverTimestamp() })
}

export async function startEventCheckIn(eventId, hostUid) {
  const values = new Uint32Array(1)
  crypto.getRandomValues(values)
  const code = String(values[0] % 1_000_000).padStart(6, '0')
  await setDoc(doc(database(), 'eventCheckIns', String(eventId)), { eventId: String(eventId), hostUid, code, open: true, updatedAt: serverTimestamp() })
  return code
}

export async function closeEventCheckIn(eventId) {
  await updateDoc(doc(database(), 'eventCheckIns', String(eventId)), { open: false, updatedAt: serverTimestamp() })
}

export function watchEventCheckIn(eventId, onChange, onError) {
  return onSnapshot(doc(database(), 'eventCheckIns', String(eventId)), (snapshot) => onChange(snapshot.exists() ? snapshot.data() : null), onError)
}

export function watchMyEventAttendance(uid, eventId, onChange, onError) {
  return onSnapshot(doc(database(), 'eventAttendance', `${uid}_${eventId}`), (snapshot) => onChange(snapshot.exists() ? snapshot.data() : null), onError)
}

export async function submitEventCheckIn(uid, eventId, code, hostUid) {
  const db = database()
  const registration = await getDoc(doc(db, 'eventRegistrations', `${uid}_${eventId}`))
  if (!registration.exists()) throw new Error('Only registered students can check in.')
  await setDoc(doc(db, 'eventAttendance', `${uid}_${eventId}`), {
    uid, eventId: String(eventId), hostUid, displayName: String(registration.data().displayName || 'Campus student').slice(0, 80),
    checkInCode: String(code).trim(), checkedInAt: serverTimestamp(),
  })
}

export async function listEventAttendees(eventId, hostUid) {
  const db = database()
  const [registrations, attendance] = await Promise.all([
    getDocs(query(collection(db, 'eventRegistrations'), where('eventId', '==', String(eventId)))),
    getDocs(query(collection(db, 'eventAttendance'), where('eventId', '==', String(eventId)), where('hostUid', '==', hostUid))),
  ])
  const checked = new Map(attendance.docs.map((row) => [row.data().uid, row.data()]))
  return registrations.docs.map((row) => ({ id: row.id, ...row.data(), ...(checked.has(row.data().uid) ? { checkedIn: true } : { checkedIn: false }) }))
}

export async function listPublicEvents() {
  const snapshot = await getDocs(collection(database(), 'events'))
  return snapshot.docs.map(toClientRecord)
}

export function watchPublicEvents(onChange, onError) {
  return onSnapshot(collection(database(), 'events'), (snapshot) => {
    onChange(snapshot.docs.map(toClientRecord))
  }, onError)
}

export async function createEvent(event, hostUid) {
  const db = database()
  const eventFields = { ...event }
  for (const field of ['id', 'attendees', 'attendeeCount', 'participantUids', 'hostUid']) delete eventFields[field]
  const startsAt = timestamp(event.startsAt || new Date(`${event.date}T${event.startTime || '23:59'}`))
  const registrationDeadline = timestamp(event.registrationDeadline || startsAt)
  if (startsAt.toMillis() <= Date.now()) throw new Error('Choose a future date and time for this event.')
  if (registrationDeadline.toMillis() > startsAt.toMillis()) throw new Error('Registration deadline must be before the event starts.')
  const reference = await addDoc(collection(db, 'events'), {
    ...eventFields,
    startsAt,
    registrationDeadline,
    hostUid,
    status: 'upcoming',
    participantUids: [],
    attendeeCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return reference
}

export async function updateEvent(eventId, changes) {
  const db = database()
  const safeChanges = { ...changes, updatedAt: serverTimestamp() }
  if (safeChanges.startsAt) safeChanges.startsAt = timestamp(safeChanges.startsAt)
  if (safeChanges.registrationDeadline) safeChanges.registrationDeadline = timestamp(safeChanges.registrationDeadline)
  delete safeChanges.id
  delete safeChanges.hostUid
  delete safeChanges.participantUids
  delete safeChanges.attendeeCount
  delete safeChanges.attendees
  await updateDoc(doc(db, 'events', String(eventId)), safeChanges)
}

export async function cancelEvent(eventId) {
  const db = database()
  const eventRef = doc(db, 'events', String(eventId))
  const eventSnapshot = await getDoc(eventRef)
  if (!eventSnapshot.exists()) throw new Error('This event no longer exists.')
  const event = eventSnapshot.data()
  const registrations = await getDocs(query(collection(db, 'eventRegistrations'), where('eventId', '==', String(eventId))))
  const batch = writeBatch(db)
  batch.update(eventRef, { status: 'cancelled', cancelledAt: serverTimestamp(), updatedAt: serverTimestamp() })
  registrations.docs.forEach((registration) => {
    const target = notificationRef(db)
    batch.set(target, {
      recipientUid: registration.data().uid,
      actorUid: event.hostUid,
      type: 'event_cancelled',
      eventId: String(eventId),
      sourceId: registration.id,
      message: `${event.title} has been cancelled by its host.`,
      read: false,
      createdAt: serverTimestamp(),
    })
  })
  await batch.commit()
}

export async function listEventParticipants(eventId) {
  const snapshot = await getDocs(query(collection(database(), 'eventRegistrations'), where('eventId', '==', String(eventId))))
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
}

export async function joinEvent(uid, eventId, fromWaitlist = false) {
  const db = database()
  const eventRef = doc(db, 'events', String(eventId))
  const registrationRef = doc(db, 'eventRegistrations', `${uid}_${eventId}`)
  const profileRef = doc(db, 'profiles', uid)
  const myWaitlistRef = waitlistRef(db, uid, 'event', eventId)
  const noticeRef = notificationRef(db)
  let registeredEvent
  await runTransaction(db, async (transaction) => {
    const reads = [transaction.get(eventRef), transaction.get(profileRef)]
    if (fromWaitlist) reads.push(transaction.get(myWaitlistRef))
    const [eventSnapshot, profileSnapshot, waitlistSnapshot] = await Promise.all(reads)
    if (fromWaitlist && !waitlistSnapshot?.exists()) throw new Error('Your waitlist entry has expired. Join the waitlist again if the event is full.')
    if (!eventSnapshot.exists()) throw new Error('This event is no longer available.')
    const event = eventSnapshot.data()
    const actor = campusProfile(profileSnapshot, uid)
    if (event.status === 'cancelled') throw new Error('This event has been cancelled.')
    const startsAt = event.startsAt instanceof Timestamp ? event.startsAt.toMillis() : new Date(event.startsAt).getTime()
    const deadline = event.registrationDeadline instanceof Timestamp ? event.registrationDeadline.toMillis() : new Date(event.registrationDeadline || event.startsAt).getTime()
    if (!Number.isFinite(startsAt) || startsAt <= Date.now()) throw new Error('This event has already started or ended.')
    if (!Number.isFinite(deadline) || deadline <= Date.now()) throw new Error('Registration for this event has closed.')
    const participants = Array.isArray(event.participantUids) ? event.participantUids : []
    if (participants.includes(uid)) throw new Error('You are already registered for this event.')
    const count = Number(event.attendeeCount ?? event.attendees ?? participants.length)
    if (count >= Number(event.capacity)) throw new Error('This event is full.')
    transaction.update(eventRef, {
      participantUids: [...participants, uid],
      attendeeCount: count + 1,
      updatedAt: serverTimestamp(),
    })
    transaction.set(registrationRef, {
      uid,
      eventId: String(eventId),
      displayName: actor.name,
      photoUrl: '',
      createdAt: serverTimestamp(),
    })
    if (fromWaitlist) transaction.delete(myWaitlistRef)
    registeredEvent = { hostUid: event.hostUid, title: event.title, actorName: actor.name, startsAt: event.startsAt }
  })

  if (registeredEvent) {
    try { await addReminder(uid, 'event', eventId, registeredEvent.title, registeredEvent.startsAt) } catch (error) { console.warn('Event registration saved, but its reminder could not be saved.', error) }
    if (registeredEvent.hostUid !== uid) {
      try {
        await setDoc(noticeRef, {
          recipientUid: registeredEvent.hostUid,
          actorUid: uid,
          type: 'event_registered',
          eventId: String(eventId),
          sourceId: registrationRef.id,
          message: `${registeredEvent.actorName} registered for ${registeredEvent.title}.`,
          read: false,
          createdAt: serverTimestamp(),
        })
      } catch (error) { console.warn('Event registration saved, but the host notification could not be sent.', error) }
    }
  }
}

export async function leaveEvent(uid, eventId) {
  const db = database()
  const eventRef = doc(db, 'events', String(eventId))
  const registrationRef = doc(db, 'eventRegistrations', `${uid}_${eventId}`)
  const profileRef = doc(db, 'profiles', uid)
  const noticeRef = notificationRef(db)
  let departedEvent
  await runTransaction(db, async (transaction) => {
    const [eventSnapshot, registrationSnapshot, profileSnapshot] = await Promise.all([
      transaction.get(eventRef), transaction.get(registrationRef), transaction.get(profileRef),
    ])
    if (!eventSnapshot.exists() || !registrationSnapshot.exists()) return
    const event = eventSnapshot.data()
    const actor = campusProfile(profileSnapshot, uid)
    const participants = Array.isArray(event.participantUids) ? event.participantUids : []
    const count = Number(event.attendeeCount ?? event.attendees ?? participants.length)
    transaction.update(eventRef, {
      participantUids: participants.filter((participantUid) => participantUid !== uid),
      attendeeCount: Math.max(0, count - 1),
      updatedAt: serverTimestamp(),
    })
    transaction.delete(registrationRef)
    departedEvent = { hostUid: event.hostUid, title: event.title, actorName: actor.name }
  })
  try { await removeReminder(uid, 'event', eventId) } catch (error) { console.warn('Event registration changed, but its reminder could not be removed.', error) }
  if (departedEvent && departedEvent.hostUid !== uid) {
    try {
      await setDoc(noticeRef, {
        recipientUid: departedEvent.hostUid,
        actorUid: uid,
        type: 'event_registration_cancelled',
        eventId: String(eventId),
        sourceId: registrationRef.id,
        message: `${departedEvent.actorName} cancelled their registration for ${departedEvent.title}.`,
        read: false,
        createdAt: serverTimestamp(),
      })
    } catch (error) { console.warn('Event registration changed, but the host notification could not be sent.', error) }
  }
}

export async function listMyEventRegistrations(uid) {
  const registrations = query(collection(database(), 'eventRegistrations'), where('uid', '==', uid))
  const snapshot = await getDocs(registrations)
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
}

export function watchMyEventRegistrations(uid, onChange, onError) {
  const registrations = query(collection(database(), 'eventRegistrations'), where('uid', '==', uid))
  return onSnapshot(registrations, (snapshot) => {
    onChange(snapshot.docs.map((item) => ({ ...item.data(), id: item.id })))
  }, onError)
}

export function watchNotifications(uid, onChange, onError) {
  const notifications = query(collection(database(), 'notifications'), where('recipientUid', '==', uid))
  return onSnapshot(notifications, (snapshot) => {
    const result = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
    result.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
    onChange(result)
  }, onError)
}

export async function markNotificationRead(uid, notificationId) {
  const db = database()
  const reference = doc(db, 'notifications', String(notificationId))
  const snapshot = await getDoc(reference)
  if (!snapshot.exists() || snapshot.data().recipientUid !== uid) throw new Error('This notification is not available.')
  await updateDoc(reference, { read: true, readAt: serverTimestamp() })
}

export async function deleteRoom(roomId) {
  await cancelRoom(roomId)
}

export async function registerForRoom(uid, roomId) {
  return joinRoom(uid, roomId)
}

export async function cancelRoomRegistration(uid, roomId) {
  return leaveRoom(uid, roomId)
}

export async function registerForEvent(uid, eventId) {
  return joinEvent(uid, eventId)
}

export async function cancelEventRegistration(uid, eventId) {
  return leaveEvent(uid, eventId)
}

export async function deleteEvent(eventId) {
  return cancelEvent(eventId)
}
