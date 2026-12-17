import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { sendOtp } from '../api.js'
import { Logo } from '../components/ui.jsx'

// Shared look for the sign-in screens (sizes/colors follow the reference design).
export const fieldCls = 'flex min-w-0 flex-col gap-[4px] text-[12px] font-semibold text-[#b2c2ba]'
export const inputCls =
  'w-full min-w-0 rounded-[8px] border border-[#33443c] bg-[#131b18] px-[10px] py-[8px] text-[14px] font-normal text-[#e4ede8] outline-none placeholder:text-[#7d9086] focus:border-[#2fbf63] focus:ring-2 focus:ring-[#2fbf63]/25'
export const primaryBtn =
  'flex items-center justify-center gap-2 rounded-[8px] border border-[#2fbf63] bg-[#2fbf63] px-[14px] py-[8px] text-[14px] font-semibold text-[#04140a] transition hover:brightness-[1.07] disabled:cursor-not-allowed disabled:opacity-60'

export const PENDING_KEY = 'urnest-otp-pending'

export function Spinner() {
  return <span className="h-[14px] w-[14px] animate-spin rounded-full border-2 border-[#04140a] border-t-transparent" />
}

export function Note({ tone, children }) {
  const cls = {
    bad: 'bg-[#3a1818] text-[#f47272]',
    warn: 'bg-[#33260e] text-[#f0a83a]',
    ok: 'bg-[#133222] text-[#3fcf78]',
  }[tone]
  return (
    <div role="status" className={`rounded-[10px] px-[12px] py-[10px] text-[13px] ${cls}`}>
      {children}
    </div>
  )
}

export function AuthCard({ onSubmit, children }) {
  return (
    <div className="grid min-h-full place-items-center bg-[#08100c] px-4 py-6">
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex w-full max-w-[420px] flex-col gap-[14px] rounded-[16px] bg-[#131b18] p-[28px] text-[14px] leading-[1.5] text-[#e4ede8] shadow-[0_24px_60px_rgba(0,0,0,0.5)]"
      >
        <div className="pb-[2px]">
          <Logo />
        </div>
        {children}
      </form>
    </div>
  )
}

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [signedOut, setSignedOut] = useState(Boolean(location.state?.signedOut))

  const submit = async (e) => {
    e.preventDefault()
    setSignedOut(false)
    setError('')
    if (!/^[6-9]\d{9}$/.test(phone)) return setError('Enter a valid 10-digit mobile number.')

    setLoading(true)
    try {
      const data = await sendOtp(phone)
      const pending = { phone: data.phone || phone, expiresAt: data.expires_at, sentAt: Date.now(), from: location.state?.from }
      try {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))
      } catch {}
      navigate('/login/verify', { state: pending })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCard onSubmit={submit}>
      <div>
        <h1 className="m-0 font-display text-[24px] font-bold leading-[1.2]">Sign in</h1>
        <p className="m-0 text-[#7d9086]">Use your Urnest admin mobile number.</p>
      </div>

      {error ? <Note tone="bad">{error}</Note> : signedOut && <Note tone="warn">You signed out.</Note>}

      <label className={fieldCls}>
        Mobile number
        <div className="flex">
          <span className="grid place-items-center rounded-l-[8px] border border-r-0 border-[#33443c] bg-[#19231f] px-[10px] font-mono text-[13px] font-medium text-[#b2c2ba]">
            +91
          </span>
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            autoFocus
            maxLength={10}
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="98765 43210"
            className={`${inputCls} rounded-l-none font-mono tracking-[0.04em]`}
          />
        </div>
      </label>

      <button type="submit" disabled={loading} className={primaryBtn}>
        {loading ? <><Spinner /> Sending OTP…</> : 'Send OTP'}
      </button>

      <p className="m-0 text-[13px] text-[#7d9086]">We'll send a one-time code to this number. You'll land on the panel for your role.</p>
    </AuthCard>
  )
}
