import { downloadCalendarInvite } from '../lib/calendar'

function CalendarButton({ activity, kind = 'room' }) {
  const addToCalendar = () => {
    try { downloadCalendarInvite(activity, kind) } catch (error) { window.alert(error.message) }
  }
  return <button className="calendar-action" type="button" onClick={addToCalendar}>＋ Add to calendar</button>
}

export default CalendarButton
