import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { sendOtp, verifyOtp } from '../api.js'
import { ROLE_HOME, useAuth } from '../auth.jsx'
import { AuthCard, Note, PENDING_KEY, Spinner, fieldCls, inputCls, primaryBtn } from './Login.jsx'

const RESEND_AFTER = 30 // seconds

const prettyPhone = (p) => (p?.length === 10 ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : p)

function readPending(state) {
  if (state?.phone) return state
  try {
    return JSON.parse(sessionStorage.getItem(PENDING_KEY))
  } catch {
    return null
  }
}

export default function VerifyOtp() {
  const location = useLocation()
  const navigate = useNavigate()
  const { startSession } = useAuth()
  const [pending, setPending] = useState(() => readPending(location.state))
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [now, setNow] = useState(Date.now())
  const inputRef = useRef(null)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  if (!pending?.phone) return <Navigate to="/login" replace />

  const wait = Math.max(0, RESEND_AFTER - Math.floor((now - (pending.sentAt || 0)) / 1000))

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    if (otp.length < 4) return setError('Enter the OTP sent to your phone.')

    setLoading(true)
    try {
      const data = await verifyOtp(pending.phone, otp)
      const session = startSession(data)
      try {
        sessionStorage.removeItem(PENDING_KEY)
      } catch {}
      navigate(ROLE_HOME[session.role] || '/', { replace: true })
    } catch (err) {
      setError(err.message)
      setOtp('')
      inputRef.current?.focus()
    } finally {
      setLoading(false)
    }
  }

  const resend = async () => {
    setError('')
    setInfo('')
    setResending(true)
    try {
      const data = await sendOtp(pending.phone)
      const next = { ...pending, expiresAt: data.expires_at, sentAt: Date.now() }
      setPending(next)
      try {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify(next))
      } catch {}
      setOtp('')
      setInfo('A new OTP has been sent.')
      inputRef.current?.focus()
    } catch (err) {
      setError(err.message)
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthCard onSubmit={submit}>
      <div>
        <h1 className="m-0 font-display text-[24px] font-bold leading-[1.2]">Enter OTP</h1>
        <p className="m-0 text-[#7d9086]">
          We sent a code to <span className="font-mono text-[13px] text-[#e4ede8]">{prettyPhone(pending.phone)}</span>
        </p>
      </div>

      {error ? <Note tone="bad">{error}</Note> : info && <Note tone="ok">{info}</Note>}

      <label className={fieldCls}>
        One-time code
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={6}
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="••••"
          className={`${inputCls} text-center font-mono text-[20px] tracking-[0.5em]`}
        />
      </label>

      <button type="submit" disabled={loading} className={primaryBtn}>
        {loading ? <><Spinner /> Verifying…</> : 'Verify & sign in'}
      </button>

      <div className="flex items-center justify-between text-[13px]">
        <button
          type="button"
          onClick={() => {
            try {
              sessionStorage.removeItem(PENDING_KEY)
            } catch {}
            navigate('/login', { replace: true })
          }}
          className="text-[#b2c2ba] underline-offset-2 hover:text-white hover:underline"
        >
          ← Change number
        </button>
        {wait > 0 ? (
          <span className="text-[#7d9086]">Resend in <span className="font-mono">0:{String(wait).padStart(2, '0')}</span></span>
        ) : (
          <button
            type="button"
            onClick={resend}
            disabled={resending}
            className="font-semibold text-[#2fbf63] underline-offset-2 hover:underline disabled:opacity-60"
          >
            {resending ? 'Sending…' : 'Resend OTP'}
          </button>
        )}
      </div>
    </AuthCard>
  )
}
