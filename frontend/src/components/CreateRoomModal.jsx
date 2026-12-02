
import { useState } from 'react'

const activities = [
  { name: 'Badminton', emoji: '🏸' },
  { name: 'Pickleball', emoji: '🏓' },
  { name: 'Chess', emoji: '♟️' },
  { name: 'Ludo', emoji: '🎲' },
  { name: 'Chai', emoji: '☕' },
  { name: 'Gaming', emoji: '🎮' },
]

function CreateRoomModal({ onClose, onCreate, error = '' }) {
  const [selectedActivity, setSelectedActivity] = useState('')
  const [customActivity, setCustomActivity] = useState('')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [capacity, setCapacity] = useState(4)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const today = new Date()
  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')

  const finalActivity = customActivity.trim() || selectedActivity

  const selectedDateTime = date && time
    ? new Date(`${date}T${time}`)
    : null

  const isPastDateTime = selectedDateTime && selectedDateTime <= new Date()

  const getEmoji = () => {
    const match = activities.find(
      (activity) =>
        activity.name.toLowerCase() === finalActivity.toLowerCase()
    )

    return match ? match.emoji : '✨'
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (isSubmitting || !finalActivity || !location.trim() || !date || !time) {
      return
    }

    if (isPastDateTime) {
      return
    }

    const formattedTime = selectedDateTime.toLocaleString('en-IN', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })

    const newRoom = {
      activity: finalActivity,
      emoji: getEmoji(),
      description: description.trim() || `Join us for ${finalActivity}!`,
      location: location.trim(),
      time: formattedTime,
      startsAt: selectedDateTime.toISOString(),
      capacity: Number(capacity),
    }

    setIsSubmitting(true)
    try {
      await onCreate(newRoom)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={() => { if (!isSubmitting) onClose() }}>
      <div
        className="create-room-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2>Create a Room</h2>
            <p>Make plans. Find your people.</p>
          </div>

          <button
            type="button"
            className="close-modal"
            disabled={isSubmitting}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label className="form-label">Choose an activity</label>

          <div className="activity-suggestions">
            {activities.map((activity) => (
              <button
                key={activity.name}
                type="button"
                className={`activity-chip ${
                  selectedActivity === activity.name && !customActivity
                    ? 'selected'
                    : ''
                }`}
                onClick={() => {
                  setSelectedActivity(activity.name)
                  setCustomActivity('')
                }}
              >
                {activity.emoji} {activity.name}
              </button>
            ))}
          </div>

          <label className="form-label">Or create your own</label>

          <input
            type="text"
            placeholder="e.g. Movie night, football, night walk..."
            value={customActivity}
            onChange={(e) => setCustomActivity(e.target.value)}
            className="form-input"
          />

          <label className="form-label">Description</label>

          <textarea
            placeholder="What are you planning? (Optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="form-input form-textarea"
            rows={3}
          />

          <label className="form-label">Location</label>

          <input
            type="text"
            placeholder="Where are you meeting?"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="form-input"
            required
          />

          <div className="date-time-row">
            <div className="date-time-field">
              <label className="form-label">Date</label>
              <input
                type="date"
                value={date}
                min={todayString}
                onChange={(e) => setDate(e.target.value)}
                className="form-input"
                required
              />
            </div>

            <div className="date-time-field">
              <label className="form-label">Time</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="form-input"
                required
              />
            </div>
          </div>

          {isPastDateTime && (
            <p className="date-error">
              Please choose a future date and time.
            </p>
          )}

          {error && <p className="form-action-error" role="alert">{error}</p>}

          <label className="form-label">
            Total people (including you)
          </label>

          <select
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            className="form-input"
          >
            {[2, 3, 4, 5, 6, 8, 10, 12].map((number) => (
              <option key={number} value={number}>
                {number} people
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="create-room-submit"
            disabled={
              !finalActivity ||
              !location.trim() ||
              !date ||
              !time ||
              isPastDateTime ||
              isSubmitting
            }
          >
            {isSubmitting ? 'Creating…' : 'Create Room'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default CreateRoomModal
