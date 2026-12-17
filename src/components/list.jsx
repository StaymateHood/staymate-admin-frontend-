// Shared helpers for pages that list live records from the admin API (PGs, Owners, ...).
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { apiGet } from '../api.js'
import { useAuth } from '../auth.jsx'
import { MONTHS } from './Layout.jsx'

export const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN')
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "2026-11-28 23:54:19" -> Date (local time)
export function parseDate(s) {
  if (!s) return null
  const d = new Date(String(s).replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? null : d
}

// "2026-11-28 23:54:19" -> "28 Nov" (adds the year when it is not this year)
export function shortDate(s) {
  const d = parseDate(s)
  if (!d) return null
  return `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''}`
}

// "Today", "Yesterday", "5 days ago", or a date for anything older than two months
export function timeAgo(s) {
  const d = parseDate(s)
  if (!d) return null
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((startOf(new Date()) - startOf(d)) / 86400000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 60) return `${days} days ago`
  return shortDate(s)
}

export const prettyPhone = (p) => (p && /^\d{10}$/.test(p) ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : p || '')

// Backend subscription.status -> pill label, tone and a short note
export function subscriptionInfo(s = {}) {
  const status = String(s?.status || 'none').toLowerCase()
  switch (status) {
    case 'paying':
    case 'active':
      return {
        label: 'Paying',
        tone: 'green',
        note: s.next_charge_date ? `Next bill ${shortDate(s.next_charge_date)}` : s.access_until_date ? `Until ${shortDate(s.access_until_date)}` : s.plan_name || '',
      }
    case 'trial':
    case 'free_trial':
    case 'trialing':
      return { label: 'Free trial', tone: 'blue', note: s.trial_until_date ? `Ends ${shortDate(s.trial_until_date)}` : '' }
    case 'failed':
    case 'payment_failed':
    case 'past_due':
      return { label: 'Payment failed', tone: 'red', note: s.last_failed_at ? `Failed ${shortDate(s.last_failed_at)}` : '' }
    case 'expired':
      return { label: 'Expired', tone: 'amber', note: s.end_date ? `Ended ${shortDate(s.end_date)}` : '' }
    case 'cancelled':
    case 'canceled':
      return { label: 'Cancelled', tone: 'gray', note: s.cancelled_at ? `Cancelled ${shortDate(s.cancelled_at)}` : '' }
    case 'none':
      return { label: 'Not subscribed', tone: 'gray', note: '' }
    default:
      return { label: titleCase(status), tone: 'gray', note: '' }
  }
}

export const SUBSCRIPTION_OPTIONS = ['Paying', 'Free trial', 'Payment failed', 'Expired', 'Cancelled', 'Not subscribed']

export const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

// Top-bar month label ("December 2026") -> API month param ("2026-12")
export const monthParam = (label) => {
  const i = MONTHS.indexOf(label)
  const year = label?.split(' ')[1]
  return i >= 0 && year ? `${year}-${String(i + 1).padStart(2, '0')}` : undefined
}

export function useDebounced(value, ms = 400) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

// URL query params as the single source of truth for filters, so links share the exact view.
export function useUrlFilters() {
  const [params, setParams] = useSearchParams()
  const setParam = useCallback(
    (updates) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev)
        Object.entries(updates).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
        return next
      }, { replace: true })
    },
    [setParams],
  )
  return [params, setParam]
}

// Loads an authenticated list endpoint. On 401 the session is cleared and the user is sent to login.
export function useApiList(path, query, returnTo) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const key = JSON.stringify(query)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    apiGet(path, JSON.parse(key), user?.token)
      .then((res) => !cancelled && setData(res))
      .catch((err) => {
        if (cancelled) return
        if (err.status === 401) {
          logout()
          navigate('/login', { replace: true, state: { from: returnTo } })
          return
        }
        setError(err.message)
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [path, key, reloadKey, user?.token, logout, navigate, returnTo])

  return { data, loading, error, reload: () => setReloadKey((k) => k + 1) }
}

export function SkeletonRows({ rows = 8, cols = 9 }) {
  return Array.from({ length: rows }, (_, i) => (
    <tr key={i} className="border-b border-line">
      {Array.from({ length: cols }, (_, j) => (
        <td key={j} className="td">
          <div className="h-3 animate-pulse rounded bg-white/[0.06]" style={{ width: j === 0 ? 16 : `${50 + ((i * 7 + j * 13) % 40)}%` }} />
        </td>
      ))}
    </tr>
  ))
}

export function Pager({ page, totalPages, onPage }) {
  if (totalPages <= 1) return null
  const pages = []
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p)
    else if (pages[pages.length - 1] !== '…') pages.push('…')
  }
  const btn = 'grid h-7 min-w-[28px] place-items-center rounded-md border px-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <div className="flex items-center gap-1">
      <button className={`${btn} border-line bg-panel text-zinc-200 hover:bg-white/5`} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">‹</button>
      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`e${i}`} className="px-1 text-zinc-500">…</span>
        ) : (
          <button
            key={p}
            onClick={() => onPage(p)}
            className={`${btn} ${p === page ? 'border-lime bg-lime text-[#04140a]' : 'border-line bg-panel text-zinc-200 hover:bg-white/5'}`}
          >
            {p}
          </button>
        ),
      )}
      <button className={`${btn} border-line bg-panel text-zinc-200 hover:bg-white/5`} disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Next page">›</button>
    </div>
  )
}

export function ErrorBar({ message, onRetry, Icon }) {
  if (!message) return null
  return (
    <div className="mb-3 flex items-center justify-between gap-3 rounded-[10px] bg-[#3a1818] px-3 py-2.5 text-[13px] text-[#f47272]">
      <span className="flex items-center gap-2">{Icon && <Icon name="alert" className="h-4 w-4" />}{message}</span>
      <button className="btn-ghost" onClick={onRetry}>Retry</button>
    </div>
  )
}
