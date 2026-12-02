
import { useState } from 'react'

function Navbar({ activePage, onNavigate, isCampusAdmin = false, installPrompt, onInstallApp, notificationPermission = 'unsupported', onEnableNotifications, profile, notifications = [], onMarkNotificationRead }) {
  const [showNotifications, setShowNotifications] = useState(false)
  const unreadCount = notifications.filter((item) => !item.read).length
  return (
    <nav className="navbar">
      <div className="nav-container">

        {/* Brand */}
        <div
          className="brand"
          onClick={() => onNavigate('rooms')}
          style={{ cursor: 'pointer' }}
        >
          <div className="brand-icon">✦</div>
          <span>CampusConnect</span>
        </div>

        {/* Navigation */}
        <div className="nav-links">
          <button
            className={`nav-link ${
              activePage === 'rooms' ? 'active' : ''
            }`}
            onClick={() => onNavigate('rooms')}
          >
            Rooms
          </button>

          <button
            className={`nav-link ${
              activePage === 'events' ? 'active' : ''
            }`}
            onClick={() => onNavigate('events')}
          >
            Club Events
          </button>

          <button
            className={`nav-link ${
              activePage === 'activity' ? 'active' : ''
            }`}
            onClick={() => onNavigate('activity')}
          >
            Your Activity
          </button>

          <button className={`nav-link ${activePage === 'history' ? 'active' : ''}`} onClick={() => onNavigate('history')}>
            History
          </button>
          {isCampusAdmin && <button className={`nav-link ${activePage === 'reports' ? 'active' : ''}`} onClick={() => onNavigate('reports')}>Reports</button>}
        </div>

        <div className="nav-notification-wrap">
          <button className="nav-notification-button" type="button" aria-label={`Notifications, ${unreadCount} unread`} onClick={() => setShowNotifications((open) => !open)}>
            ♧{unreadCount > 0 && <span>{unreadCount > 9 ? '9+' : unreadCount}</span>}
          </button>
          {showNotifications && <div className="nav-notification-panel" role="region" aria-label="Notifications">
            <strong>Notifications</strong>
            {notificationPermission === 'granted' ? <p className="notification-permission-note">Device notifications are on.</p> : notificationPermission === 'denied' ? <p className="notification-permission-note">Notifications are blocked in browser settings.</p> : notificationPermission === 'unsupported' ? <p className="notification-permission-note">This browser does not support notifications.</p> : <button className="notification-settings-button" type="button" onClick={onEnableNotifications}>Enable device notifications</button>}
            {installPrompt && <button className="notification-settings-button" type="button" onClick={onInstallApp}>Install CampusConnect</button>}
            {!installPrompt && <p className="notification-permission-note">To install, use your browser’s menu and choose “Add to Home Screen” or “Install app”.</p>}
            {notifications.length ? notifications.slice(0, 8).map((item) => <button key={item.id} className={`nav-notification-item ${item.read ? '' : 'unread'}`} onClick={() => { if (!item.read) onMarkNotificationRead?.(item.id) }}>
              <span>{item.message}</span><small>{item.createdAt?.toDate ? item.createdAt.toDate().toLocaleString() : 'Just now'}</small>
            </button>) : <p>No notifications yet.</p>}
          </div>}
        </div>

        {/* Profile Avatar */}
        <div
          className={`profile nav-profile ${activePage === 'profile' ? 'active' : ''}`}
          onClick={() => onNavigate('profile')}
          style={{ cursor: 'pointer' }}
          role="button"
          tabIndex={0}
          aria-label="Open your profile"
          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onNavigate('profile') }}
        >
          {profile.photo ? <img className="profile-avatar" src={profile.photo} alt="" /> : <div className="profile-avatar">{profile.name ? profile.name.trim().charAt(0).toUpperCase() : 'U'}</div>}
        </div>

      </div>
    </nav>
  )
}

export default Navbar
