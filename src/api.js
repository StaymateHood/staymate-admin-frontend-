// Urnest admin backend. Override with VITE_API_BASE in a .env file if needed.
export const API_BASE = import.meta.env.VITE_API_BASE || 'https://admin.urneststay.in/backend'

// The backend expects multipart form-data and always answers JSON with { success, message, ... }.
async function postForm(path, fields) {
  const body = new FormData()
  Object.entries(fields).forEach(([k, v]) => body.append(k, v))

  let res
  try {
    res = await fetch(`${API_BASE}${path}`, { method: 'POST', body })
  } catch {
    throw new Error('Could not reach the server. Check your internet connection and try again.')
  }

  let data
  try {
    data = await res.json()
  } catch {
    throw new Error(`The server sent an unexpected response (${res.status}).`)
  }
  if (!res.ok || !data.success) throw new Error(data.message || 'Something went wrong. Please try again.')
  return data
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

// Authenticated GET. Empty params are dropped. A 401 means the session is no longer valid.
export async function apiGet(path, params = {}, token) {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, v)
  })
  const url = `${API_BASE}${path}${qs.toString() ? `?${qs}` : ''}`

  let res
  try {
    res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  } catch {
    throw new ApiError('Could not reach the server. Check your internet connection and try again.', 0)
  }

  let data
  try {
    data = await res.json()
  } catch {
    throw new ApiError(`The server sent an unexpected response (${res.status}).`, res.status)
  }
  if (!res.ok || !data.success) throw new ApiError(data.message || 'Something went wrong. Please try again.', res.status)
  return data
}

export const sendOtp =(phone) => postForm('/authentication/send_otp.php', { phone })
export const verifyOtp = (phone, otp) => postForm('/authentication/verify_otp_phone.php', { phone, otp })

// Authenticated POST as form-data, for actions (set a rate, mark collected...). Same errors as apiGet.
export async function apiPost(path, fields = {}, token) {
  const body = new FormData()
  Object.entries(fields).forEach(([k, v]) => v !== undefined && v !== null && body.append(k, v))
  let res
  try {
    res = await fetch(API_BASE + path, { method: 'POST', body, headers: token ? { Authorization: 'Bearer ' + token } : {} })
  } catch {
    throw new ApiError('Could not reach the server. Check your internet connection and try again.', 0)
  }
  let data
  try {
    data = await res.json()
  } catch {
    throw new ApiError('The server sent an unexpected response (' + res.status + ').', res.status)
  }
  if (!res.ok || !data.success) throw new ApiError(data.message || 'Something went wrong. Please try again.', res.status)
  return data
}
