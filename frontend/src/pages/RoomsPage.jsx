
import { useEffect, useState } from 'react'
import RoomCard from '../components/RoomCard'
import RoomDetails from '../components/RoomDetails'
import CreateRoomModal from '../components/CreateRoomModal'
import { shouldShowRoomInDirectory } from '../lib/roomStatus'

const initialRoomClock = Date.now()

const categories = [
  'All Rooms',
  'Sports',
  'Gaming',
  'Food & Drinks',
  'Social',
  'Custom',
]

function getRoomCategory(activity) {
  const name = activity.toLowerCase()

  const sports = [
    'badminton', 'pickleball', 'football', 'basketball',
    'cricket', 'volleyball', 'tennis', 'swimming', 'running',
  ]

  const gaming = [
    'gaming', 'fifa', 'chess', 'ludo',
    'video games', 'board games', 'valorant',
  ]

  const food = [
    'chai', 'coffee', 'food', 'dinner', 'lunch',
    'breakfast', 'snacks', 'eating',
  ]

  const social = [
    'walk', 'chill', 'hangout', 'movie', 'conversation', 'meetup',
  ]

  if (sports.some((item) => name.includes(item))) return 'Sports'
  if (gaming.some((item) => name.includes(item))) return 'Gaming'
  if (food.some((item) => name.includes(item))) return 'Food & Drinks'
  if (social.some((item) => name.includes(item))) return 'Social'

  return 'Custom'
}

function RoomsPage({ rooms, setRooms, joinedRooms, waitlists = [], blockedUsers = [], onJoin, onToggleWaitlist, onReport, onToggleBlock, joiningRoomId, currentUserId, onCreateRoom, hostName, firebaseReady = false, hostRatingSummaries = {} }) {
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('All Rooms')
  const [showModal, setShowModal] = useState(false)
  const [selectedRoomId, setSelectedRoomId] = useState(null)
  const [createError, setCreateError] = useState('')
  const [sortBy, setSortBy] = useState('soonest')
  const [nearbyLocation, setNearbyLocation] = useState('')
  const [roomClock, setRoomClock] = useState(initialRoomClock)

  useEffect(() => {
    const timer = window.setInterval(() => setRoomClock(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])

  const selectedRoom = rooms.find(
    (room) => room.id === selectedRoomId
  )

  // Search and filter rooms
  const blockedIds = blockedUsers.map((item) => typeof item === 'string' ? item : item.blockedUid)
  const filteredRooms = rooms.filter((room) => {
    if (!shouldShowRoomInDirectory(room, roomClock)) return false
    const searchText = search.toLowerCase()

    const matchesSearch =
      room.activity.toLowerCase().includes(searchText) ||
      room.location.toLowerCase().includes(searchText) ||
      room.description.toLowerCase().includes(searchText)

    const matchesCategory =
      activeCategory === 'All Rooms' ||
      getRoomCategory(room.activity) === activeCategory

    const matchesLocation = !nearbyLocation.trim() || room.location.toLowerCase().includes(nearbyLocation.trim().toLowerCase())
    return matchesSearch && matchesCategory && matchesLocation && !blockedIds.includes(room.hostUid)
  }).sort((a, b) => {
    if (sortBy === 'popular') return Number(b.joined || b.joinedCount || 0) - Number(a.joined || a.joinedCount || 0)
    if (sortBy === 'nearby') {
      const query = nearbyLocation.trim().toLowerCase()
      return Number(!a.location.toLowerCase().includes(query)) - Number(!b.location.toLowerCase().includes(query))
    }
    return new Date(a.startsAt || '9999-12-31').getTime() - new Date(b.startsAt || '9999-12-31').getTime()
  })

  // Create a room
  const handleCreateRoom = async (newRoom) => {
    const room = {
      ...newRoom,
      host: hostName,
      ownerId: currentUserId,
      hostUid: currentUserId,
      joined: 1,
    }

    try {
      if (onCreateRoom) await onCreateRoom(room)
      else setRooms((previous) => [room, ...previous])
      setCreateError('')
      setShowModal(false)
      setActiveCategory('All Rooms')
      setSearch('')
    } catch (error) {
      setCreateError(error.message || 'Could not create this room. Please try again.')
    }
  }

  // Show room details
  if (selectedRoom && !blockedIds.includes(selectedRoom.hostUid)) {
    const isJoined = joinedRooms.includes(selectedRoom.id)

    const roomWithCurrentCount = {
      ...selectedRoom,
      joined: Number(selectedRoom.joined || selectedRoom.joinedCount || 0),
    }

    return (
      <RoomDetails
        room={roomWithCurrentCount}
        isJoined={isJoined}
        isWaitlisted={waitlists.some((item) => item.activityType === 'room' && item.activityId === String(selectedRoom.id))}
        isBlocked={blockedIds.includes(selectedRoom.hostUid)}
        isHost={selectedRoom.ownerId === currentUserId || selectedRoom.hostUid === currentUserId || selectedRoom.host === 'You'}
        joining={joiningRoomId === selectedRoom.id}
        onJoin={onJoin}
        onToggleWaitlist={(id) => onToggleWaitlist?.('room', id)}
        onToggleBlock={onToggleBlock}
        onReport={onReport}
        onBack={() => setSelectedRoomId(null)}
        firebaseReady={firebaseReady}
        hostRatingSummary={hostRatingSummaries[selectedRoom.hostUid]}
      />
    )
  }

  return (
    <main className="rooms-page">

      {/* Hero */}
      <section className="hero-section">
        <div className="hero-content">
          <div className="hero-tag">
            ✦ Your campus, your people
          </div>

          <h1>
            Don't do college
            <br />
            <span>alone.</span>
          </h1>

          <p>
            Find people for whatever you're up to.
            <br />
            Play, chill, eat, or just exist together.
          </p>

          <button
            className="hero-create-button"
            onClick={() => setShowModal(true)}
          >
            + Create a Room
          </button>
        </div>

        <div className="hero-visual">
          <div className="hero-emoji">🤝</div>
          <div className="floating-bubble bubble-one">🏸 Game?</div>
          <div className="floating-bubble bubble-two">☕ Chai break</div>
          <div className="floating-bubble bubble-three">🎮 Let's play</div>
        </div>
      </section>

      {/* Discover */}
      <section className="discover-section">
        <div className="section-heading">
          <div>
            <span className="section-eyebrow">
              MAKE SOMETHING HAPPEN
            </span>

            <h2>Find your people</h2>
            <p>Something happening on campus? Join in.</p>
          </div>

          <button
            className="secondary-create-button"
            onClick={() => setShowModal(true)}
          >
            + Create Room
          </button>
        </div>

        {/* Search */}
        <div className="search-container">
          <span className="search-icon">⌕</span>

          <input
            type="text"
            placeholder="Search activities, locations..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          {search && (
            <button
              className="clear-search"
              onClick={() => setSearch('')}
            >
              ×
            </button>
          )}
        </div>

        <div className="room-discovery-options">
          <label className="nearby-search"><span>⌖</span><input aria-label="Filter by campus location" placeholder="Near a campus spot, e.g. Library" value={nearbyLocation} onChange={(event) => setNearbyLocation(event.target.value)} /></label>
          <label className="room-sort-control">Sort
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
              <option value="soonest">Soonest</option><option value="popular">Most popular</option><option value="nearby">Location match</option>
            </select>
          </label>
        </div>

        {/* Filters */}
        <div className="filter-section">
          <span className="filter-label">Explore categories</span>

          <div className="filter-buttons">
            {categories.map((category) => (
              <button
                key={category}
                className={`filter-button ${
                  activeCategory === category ? 'active' : ''
                }`}
                onClick={() => setActiveCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        <div className="rooms-count">
          {filteredRooms.length}{' '}
          {filteredRooms.length === 1 ? 'room' : 'rooms'} found
        </div>

        {/* Room Cards */}
        {filteredRooms.length > 0 ? (
          <div className="rooms-grid">
            {filteredRooms.map((room) => {
              const isJoined = joinedRooms.includes(room.id)

              return (
                <RoomCard
                  key={room.id}
                  room={{
                    ...room,
                    joined: Number(room.joined || room.joinedCount || 0),
                  }}
                  hostRatingSummary={hostRatingSummaries[room.hostUid]}
                  isJoined={isJoined}
                  isWaitlisted={waitlists.some((item) => item.activityType === 'room' && item.activityId === String(room.id))}
                  isBlocked={blockedIds.includes(room.hostUid)}
                  joining={joiningRoomId === room.id}
                  isHost={room.ownerId === currentUserId || room.hostUid === currentUserId || room.host === 'You'}
                  onJoin={onJoin}
                  onToggleWaitlist={(id) => onToggleWaitlist?.('room', id)}
                  onToggleBlock={onToggleBlock}
                  onReport={onReport}
                  onViewDetails={setSelectedRoomId}
                />
              )
            })}
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-icon">🔎</div>
            <h3>No rooms found</h3>
            <p>
              Try another category or create your own room!
            </p>

            <button
              className="hero-create-button"
              onClick={() => setShowModal(true)}
            >
              Create a Room
            </button>
          </div>
        )}
      </section>

      {/* Modal */}
      {showModal && (
        <CreateRoomModal
          onClose={() => setShowModal(false)}
          onCreate={handleCreateRoom}
          error={createError}
        />
      )}

    </main>
  )
}

export default RoomsPage
