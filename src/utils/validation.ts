export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const sriLankanPhonePattern = /^(?:\+94|0)7\d{8}$/
export const strongPasswordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/

export function getAppErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : ''
  const messages: Record<string, string> = {
    user_already_exists: 'An account with this email already exists.',
    email_exists: 'An account with this email already exists.',
    invalid_credentials: 'The email or password is incorrect.',
    weak_password: 'Choose a stronger password with at least 8 characters.',
    email_address_invalid: 'Enter a valid email address.',
    over_email_send_rate_limit: 'Too many attempts. Please wait a moment and try again.',
    too_many_requests: 'Too many attempts. Please wait a moment and try again.',
    network_error: 'Network error. Check your connection and try again.',
    '42501': 'You do not have permission to perform this action.',
    'permission-denied': 'You do not have permission to perform this action.',
  }
  if (code in messages) return messages[code]
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return 'Something went wrong. Please try again.'
}
