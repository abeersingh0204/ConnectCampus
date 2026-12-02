import { useState } from 'react'
import { createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile } from 'firebase/auth'
import { auth } from '../lib/firebase'
import { isChitkaraEmail } from '../lib/campusValidation'

function AuthPage() {
  const [mode, setMode] = useState('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    const normalizedEmail = email.trim().toLowerCase()
    try {
      if (!isChitkaraEmail(normalizedEmail)) {
        throw new Error('Use your Chitkara University email ending in @chitkara.edu.in.')
      }
      if (mode === 'signup') {
        const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password)
        await updateProfile(credential.user, { displayName: name.trim() })
        await sendEmailVerification(credential.user)
        await signOut(auth)
        setMessage('Check your inbox and confirm your email, then sign in.')
        setMode('signin')
      } else {
        const credential = await signInWithEmailAndPassword(auth, normalizedEmail, password)
        if (!credential.user.emailVerified) {
          await sendEmailVerification(credential.user)
          await signOut(auth)
          setMessage('Your email is not confirmed yet. We sent a fresh confirmation link.')
        }
      }
    } catch (authError) {
      const messages = {
        'auth/email-already-in-use': 'An account already uses this email. Try signing in.',
        'auth/invalid-email': 'Enter a valid email address.',
        'auth/invalid-credential': 'Email or password is incorrect.',
        'auth/weak-password': 'Use a password with at least 6 characters.',
        'auth/too-many-requests': 'Too many attempts. Wait a little and try again.',
        'auth/network-request-failed': 'Could not connect. Check your internet and try again.',
      }
      setError(messages[authError.code] || authError.message || 'Sign-in failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const resetPassword = async () => {
    setError('')
    setMessage('')
    if (!email.trim()) {
      setError('Enter your email address first, then choose Forgot password.')
      return
    }
    const normalizedEmail = email.trim().toLowerCase()
    if (!isChitkaraEmail(normalizedEmail)) {
      setError('Use your Chitkara University email ending in @chitkara.edu.in.')
      return
    }
    try {
      await sendPasswordResetEmail(auth, normalizedEmail)
      setMessage('If an account exists for that email, a password reset link is on its way.')
    } catch (authError) {
      setError(authError.code === 'auth/invalid-email' ? 'Enter a valid email address.' : authError.message)
    }
  }

  return <main className="auth-page">
    <section className="auth-card">
      <div className="auth-brand"><span>✦</span> CampusConnect</div>
      <span className="section-eyebrow">YOUR CAMPUS, YOUR PEOPLE</span>
      <h1>{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h1>
      <p className="auth-intro">{mode === 'signup' ? 'Use your email to join your campus community.' : 'Sign in to see what’s happening on campus.'}</p>
      {message && <p className="auth-message" role="status">{message}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      <form onSubmit={submit}>
        {mode === 'signup' && <label className="auth-field">Full name<input autoComplete="name" required maxLength="100" value={name} onChange={(event) => setName(event.target.value)} /></label>}
        <label className="auth-field">Chitkara email address<input type="email" autoComplete="email" required pattern="[^@\s]+@chitkara\.edu\.in" title="Use your Chitkara University email ending in @chitkara.edu.in" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <p className="auth-domain-note">Only @chitkara.edu.in addresses can use CampusConnect.</p>
        <label className="auth-field">Password<input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength="6" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {mode === 'signin' && <button className="auth-forgot" type="button" onClick={resetPassword}>Forgot password?</button>}
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
      </form>
      <p className="auth-switch">{mode === 'signup' ? 'Already have an account?' : 'New to CampusConnect?'} <button onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setError(''); setMessage('') }}>{mode === 'signup' ? 'Sign in' : 'Create an account'}</button></p>
      <p className="auth-verification-note">We’ll send a confirmation link to verify that you can access your email.</p>
    </section>
  </main>
}

export default AuthPage
