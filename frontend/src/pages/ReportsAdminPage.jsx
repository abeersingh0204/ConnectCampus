import { useMemo, useState } from 'react'

const reportStatuses = ['open', 'in_review', 'resolved']
const statusLabels = { open: 'Open', in_review: 'In review', resolved: 'Resolved' }

function reportDate(value) {
  const date = value?.toDate ? value.toDate() : new Date(value || 0)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

function ReportsAdminPage({ reports = [], onUpdateReport }) {
  const [filter, setFilter] = useState('open')
  const [drafts, setDrafts] = useState({})
  const [savingId, setSavingId] = useState(null)
  const [errors, setErrors] = useState({})
  const visibleReports = useMemo(() => reports
    .filter((report) => filter === 'all' || report.status === filter)
    .sort((a, b) => {
      const date = (value) => value?.toDate ? value.toDate().getTime() : new Date(value || 0).getTime()
      return date(b.createdAt) - date(a.createdAt)
    }), [reports, filter])

  const draftFor = (report) => drafts[report.id] || { status: report.status || 'open', adminNote: report.adminNote || '' }
  const editDraft = (report, changes) => setDrafts((previous) => ({ ...previous, [report.id]: { ...draftFor(report), ...changes } }))

  const save = async (report) => {
    setSavingId(report.id)
    setErrors((previous) => ({ ...previous, [report.id]: '' }))
    try {
      const draft = draftFor(report)
      await onUpdateReport(report.id, { status: draft.status, adminNote: draft.adminNote })
      setDrafts((previous) => { const next = { ...previous }; delete next[report.id]; return next })
    } catch (error) {
      setErrors((previous) => ({ ...previous, [report.id]: error.message || 'Could not save this report.' }))
    } finally { setSavingId(null) }
  }

  return <main className="admin-reports-page">
    <header className="admin-reports-header">
      <span className="section-eyebrow">CAMPUS SAFETY</span>
      <h1>Reports</h1>
      <p>Review private student reports and record follow-up.</p>
    </header>
    <div className="admin-reports-toolbar">
      <label htmlFor="reports-filter">Show reports</label>
      <select id="reports-filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="open">Open</option><option value="in_review">In review</option><option value="resolved">Resolved</option><option value="all">All reports</option>
      </select>
      <span>{visibleReports.length} {visibleReports.length === 1 ? 'report' : 'reports'}</span>
    </div>
    {visibleReports.length ? <div className="admin-report-list">{visibleReports.map((report) => {
      const draft = draftFor(report)
      return <article className="admin-report-card" key={report.id}>
        <div className="admin-report-card-heading"><div><span className="section-eyebrow">{report.activityType === 'event' ? 'CLUB EVENT' : 'ROOM'} · {reportDate(report.createdAt)}</span><h2>{report.reason}</h2></div><span className={`admin-report-status ${report.status || 'open'}`}>{statusLabels[report.status] || 'Open'}</span></div>
        <p className="admin-report-details">{report.details || 'No additional details were provided.'}</p>
        <dl className="admin-report-meta"><div><dt>Activity ID</dt><dd>{report.activityId}</dd></div><div><dt>Reported host UID</dt><dd>{report.targetUid}</dd></div><div><dt>Reporter UID</dt><dd>{report.reporterUid}</dd></div></dl>
        <div className="admin-report-controls">
          <div><label htmlFor={`report-status-${report.id}`}>Status</label><select id={`report-status-${report.id}`} value={draft.status} onChange={(event) => editDraft(report, { status: event.target.value })}>{reportStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></div>
          <div className="admin-report-note"><label htmlFor={`report-note-${report.id}`}>Admin follow-up note</label><textarea id={`report-note-${report.id}`} rows={3} maxLength={1000} value={draft.adminNote} onChange={(event) => editDraft(report, { adminNote: event.target.value })} placeholder="Record any action taken or follow-up needed." /></div>
        </div>
        {report.reviewedBy && <small className="admin-report-reviewed">Last updated {reportDate(report.updatedAt)} · by {report.reviewedBy}</small>}
        {errors[report.id] && <p className="admin-report-error" role="alert">{errors[report.id]}</p>}
        <button className="admin-report-save" type="button" disabled={savingId === report.id} onClick={() => save(report)}>{savingId === report.id ? 'Saving…' : 'Save update'}</button>
      </article>
    })}</div> : <section className="room-history-empty"><span>✓</span><h2>No {filter === 'all' ? '' : `${statusLabels[filter]?.toLowerCase()} `}reports</h2><p>New reports from students will appear here.</p></section>}
  </main>
}

export default ReportsAdminPage
