import { useState } from 'react'

const reasons = ['Inappropriate content', 'Spam', 'Unsafe activity', 'Harassment', 'Other']

function ActivitySafetyActions({ activityType, activityId, hostUid, hostName, isBlocked, isOwnActivity, onReport, onToggleBlock }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState(reasons[0])
  const [details, setDetails] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setSending(true)
    setError('')
    try {
      await onReport?.(activityType, activityId, hostUid || '', reason, details)
      setOpen(false)
      setDetails('')
    } catch (reportError) {
      setError(reportError.message || 'Could not submit this report.')
    } finally {
      setSending(false)
    }
  }

  return <>
    {!isOwnActivity && <div className="activity-safety-actions">
      <button type="button" onClick={() => setOpen(true)}>Report</button>
      {hostUid && <button type="button" onClick={() => onToggleBlock?.(hostUid, hostName || 'Campus student')}>
        {isBlocked ? 'Unblock host' : 'Block host'}
      </button>}
    </div>}
    {open && <div className="safety-modal-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false) }}>
      <form className="safety-modal" role="dialog" aria-modal="true" aria-labelledby={`report-title-${activityType}-${activityId}`} onSubmit={submit}>
        <button type="button" className="safety-modal-close" aria-label="Close report" onClick={() => setOpen(false)}>×</button>
        <span className="section-eyebrow">CAMPUS SAFETY</span>
        <h2 id={`report-title-${activityType}-${activityId}`}>Report this {activityType}</h2>
        <p>Your report is private and will be stored for follow-up.</p>
        <label htmlFor={`report-reason-${activityType}-${activityId}`}>What’s the concern?</label>
        <select id={`report-reason-${activityType}-${activityId}`} value={reason} onChange={(event) => setReason(event.target.value)}>
          {reasons.map((item) => <option key={item}>{item}</option>)}
        </select>
        <label htmlFor={`report-details-${activityType}-${activityId}`}>Add details (optional)</label>
        <textarea id={`report-details-${activityType}-${activityId}`} maxLength={500} rows={4} value={details} onChange={(event) => setDetails(event.target.value)} placeholder="Tell us what happened, without sharing sensitive information." />
        {error && <p className="safety-form-error" role="alert">{error}</p>}
        <button className="safety-submit" type="submit" disabled={sending}>{sending ? 'Sending…' : 'Submit private report'}</button>
      </form>
    </div>}
  </>
}

export default ActivitySafetyActions
