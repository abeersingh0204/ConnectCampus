export function isChitkaraEmail(email) {
  return /^[^\s@]+@chitkara\.edu\.in$/i.test(String(email || '').trim())
}

export function isTenDigitRollNumber(rollNumber) {
  return /^\d{10}$/.test(String(rollNumber || '').trim())
}
