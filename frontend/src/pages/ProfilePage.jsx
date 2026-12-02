import { useState } from 'react'
import { isChitkaraEmail, isTenDigitRollNumber } from '../lib/campusValidation'

const requiredFields = ['name', 'phone', 'email', 'rollNumber', 'gender', 'course', 'year', 'age']

function ProfilePage({ profile, setProfile, onSaveProfile, emailLocked, onSignOut, hostRatingSummary }) {
  const [saved, setSaved] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [validationError, setValidationError] = useState('')
  const complete = requiredFields.every((field) => String(profile[field] || '').trim())

  const update = (field) => (event) => {
    setProfile((current) => ({ ...current, [field]: event.target.value }))
    setSaved(false)
  }

  const handlePhoto = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError('Choose a JPG, PNG, or WebP image.')
      return
    }
    if (file.size > 4 * 1024 * 1024) {
      setPhotoError('Choose an image smaller than 4 MB.')
      return
    }
    try {
      const objectUrl = URL.createObjectURL(file)
      const image = new Image()
      image.src = objectUrl
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject })
      const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(objectUrl)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.76))
      if (!blob || blob.size > 140 * 1024) throw new Error('This photo could not be compressed small enough. Choose a smaller image.')
      const reader = new FileReader()
      reader.onload = () => {
        setProfile((current) => ({ ...current, photo: String(reader.result) }))
        setPhotoError('')
        setSaved(false)
      }
      reader.onerror = () => setPhotoError('Could not read this image. Please choose another one.')
      reader.readAsDataURL(blob)
    } catch (error) {
      setPhotoError(error.message || 'Could not process this image. Please choose another one.')
    }
  }

  const removePhoto = () => {
    setProfile((current) => ({ ...current, photo: '', photoUrl: null }))
    setSaved(false)
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!isChitkaraEmail(profile.email)) {
      setValidationError('Use a Chitkara University email ending in @chitkara.edu.in.')
      return
    }
    if (!isTenDigitRollNumber(profile.rollNumber)) {
      setValidationError('Your university roll number must contain exactly 10 digits.')
      return
    }
    try {
      if (onSaveProfile) await onSaveProfile(profile)
      setSaved(true)
      setPhotoError('')
      setValidationError('')
    } catch (error) {
      setPhotoError(`Could not save your profile: ${error.message}`)
    }
  }

  return (
    <main className="campus-profile-page">
      <section className="campus-profile-heading">
        <div><span className="section-eyebrow">YOUR CAMPUS IDENTITY</span><h1>Your Profile</h1><p>Keep your student details up to date so your campus community knows who you are.</p></div>
        <div className="profile-heading-actions"><span className={`profile-completion ${complete ? 'complete' : ''}`}>{complete ? '✓ Profile complete' : '✳ Profile in progress'}</span>{onSignOut && <button type="button" className="profile-signout-button" onClick={onSignOut}>Sign out</button>}</div>
      </section>

      {hostRatingSummary?.ratingCount > 0 && <section className="profile-host-rating"><span className="section-eyebrow">YOUR HOST RATING</span><strong>★ {(hostRatingSummary.totalStars / hostRatingSummary.ratingCount).toFixed(1)} <small>/ 5</small></strong><p>Based on {hostRatingSummary.ratingCount} completed {hostRatingSummary.ratingCount === 1 ? 'room' : 'rooms'}. This score appears when you host a new room.</p></section>}

      <form className="profile-form-card" onSubmit={submit}>
        <section className="profile-photo-section">
          <div className="profile-photo-preview">
            {profile.photo ? <img src={profile.photo} alt="Your display picture" /> : <span>{profile.name ? profile.name.trim().charAt(0).toUpperCase() : 'U'}</span>}
          </div>
          <div className="profile-photo-copy"><h2>Display picture</h2><p>Your picture is compressed and saved privately with your profile.</p><div className="profile-photo-actions"><label className="profile-upload-button" htmlFor="profile-photo">Upload picture<input id="profile-photo" type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhoto} /></label>{profile.photo && <button className="profile-remove-photo" type="button" onClick={removePhoto}>Remove</button>}<small>JPG, PNG, or WebP · up to 4 MB; saved image under 140 KB</small></div>{photoError && <p className="profile-field-error" role="alert">{photoError}</p>}</div>
        </section>

        <div className="profile-form-divider" />
        <div className="profile-form-title"><div><h2>Student information</h2><p>Fields marked with <span>*</span> are required.</p></div></div>

        <div className="profile-fields-grid">
          <div className="profile-field"><label htmlFor="profile-name">Full name <span>*</span></label><input id="profile-name" autoComplete="name" required maxLength="100" value={profile.name} onChange={update('name')} placeholder="Your name" /></div>
          <div className="profile-field"><label htmlFor="profile-email">Chitkara email address <span>*</span></label><input id="profile-email" type="email" autoComplete="email" required pattern="[^@\s]+@chitkara\.edu\.in" title="Use your Chitkara University email ending in @chitkara.edu.in" maxLength="150" readOnly={emailLocked} value={profile.email} onChange={update('email')} placeholder="you@chitkara.edu.in" />{emailLocked && <small className="profile-locked-note">Verified sign-in email</small>}</div>
          <div className="profile-field"><label htmlFor="profile-phone">Phone number <span>*</span></label><input id="profile-phone" type="tel" autoComplete="tel" required pattern="[0-9+()\-\s]{7,20}" title="Enter a valid phone number" value={profile.phone} onChange={update('phone')} placeholder="Include country code if needed" /></div>
          <div className="profile-field"><label htmlFor="profile-roll">University roll number <span>*</span></label><input id="profile-roll" type="text" inputMode="numeric" autoComplete="off" required minLength="10" maxLength="10" pattern="[0-9]{10}" title="Enter exactly 10 digits" value={profile.rollNumber} onChange={update('rollNumber')} placeholder="10-digit roll number" /></div>
          <div className="profile-field"><label htmlFor="profile-gender">Gender <span>*</span></label><select id="profile-gender" required value={profile.gender} onChange={update('gender')}><option value="">Select gender</option><option>Woman</option><option>Man</option><option>Non-binary</option><option>Prefer to self-describe</option><option>Prefer not to say</option></select>{profile.gender === 'Prefer to self-describe' && <input className="profile-self-describe" aria-label="Describe your gender" required value={profile.genderDescription || ''} onChange={(event) => setProfile((current) => ({ ...current, genderDescription: event.target.value }))} placeholder="How would you describe it?" />}</div>
          <div className="profile-field"><label htmlFor="profile-age">Age <span>*</span></label><input id="profile-age" type="number" min="16" max="100" required value={profile.age} onChange={update('age')} placeholder="Your age" /></div>
          <div className="profile-field"><label htmlFor="profile-course">Study course / program <span>*</span></label><input id="profile-course" required maxLength="100" value={profile.course} onChange={update('course')} placeholder="e.g. B.Tech Computer Science" /></div>
          <div className="profile-field"><label htmlFor="profile-year">Year of study <span>*</span></label><select id="profile-year" required value={profile.year} onChange={update('year')}><option value="">Select year</option><option value="1">Year 1</option><option value="2">Year 2</option><option value="3">Year 3</option><option value="4">Year 4</option><option value="5">Year 5</option><option value="6">Year 6+</option><option value="Postgraduate">Postgraduate</option><option value="Doctoral">Doctoral</option></select></div>
        </div>

        <div className="profile-form-footer"><div>{validationError && <p className="profile-field-error" role="alert">{validationError}</p>}<p>{saved ? (emailLocked ? 'Your student details are saved to your CampusConnect account.' : 'Your profile details are saved for this session.') : (emailLocked ? 'Save your student details to your Firebase profile.' : 'Your details stay on this device for now.')}</p></div><button type="submit" className="profile-save-button">{saved ? '✓ Saved' : 'Save profile'}</button></div>
      </form>
      <p className="profile-privacy-note"><strong>Your details stay private.</strong> Your display picture is saved in your private profile and syncs when you sign in on another device. Other students see your name on activities; your email, phone number, roll number, age, gender, course, and year remain visible only to you.</p>
    </main>
  )
}

export default ProfilePage
