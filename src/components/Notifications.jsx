// Bell in the top bar: unread count plus a dropdown of admin notifications (notifications.php).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiGet } from '../api.js'
import { useAuth } from '../auth.jsx'
import Icon from './Icon.jsx'
import { parseDate, timeAgo, titleCase } from './list.jsx'

export const NOTIFICATIONS_PATH = import.meta.env.VITE_NOTIFICATIONS_PATH || '/notifications/notifications.php'

// "Mark all read" has no API yet, so the time it was pressed is kept in this browser.
const READ_KEY = 'urnest-notifications-read-at'
const readLocal = () => {
  try {
    return Number(localStorage.getItem(READ_KEY)) || 0
  } catch {
    return 0
  }
}

const num = (v) => Number(v) || 0
const plural = (n, one, many) => `${num(n).toLocaleString('en-IN')} ${num(n) === 1 ? one : many}`
const pgOf = (n) => (n.pg_name || '').trim() || (n.property_id ? `PG #${n.property_id}` : '')

// How each notification type reads, how urgent it is, and where it opens.
function describe(n) {
  const pg = pgOf(n)
  switch (n.type) {
    case 'listing_to_review':
      return { title: `New listing to review: ${pg || 'a PG'}`, sub: n.city || '', to: `/pgs?q=${encodeURIComponent((n.pg_name || '').trim())}` }
    case 'rent_claims_waiting':
      return { title: `${plural(n.count, 'rent claim', 'rent claims')} waiting for the owner`, sub: '', to: '/rent' }
    case 'bookings_waiting':
      return { title: `${plural(n.count, 'booking', 'bookings')} waiting for owner confirmation`, sub: '', to: '/leads?tab=bookings' }
    case 'reviews_flagged':
      return { title: `${plural(n.count, 'review', 'reviews')} flagged for moderation`, sub: '', to: '/reviews' }
    case 'urgent_ticket':
      return {
        urgent: true,
        title: `${n.priority && !/^high$/i.test(n.priority) ? `${n.priority} ticket` : 'Urgent ticket'}: ${(n.subject || '').trim() || `#${n.ticket_id}`}`,
        sub: [pg, n.status].filter(Boolean).join(' · '),
        to: '/support',
      }
    case 'subscription_failed':
      return { urgent: true, title: `Subscription payment failed${pg ? `: ${pg}` : ''}`, sub: '', to: '/subscriptions' }
    case 'kyc_to_review':
    case 'owner_kyc_to_review':
      return { title: n.count ? `${plural(n.count, 'owner KYC', 'owner KYCs')} to review` : 'Owner KYC to review', sub: '', to: '/owners' }
    default:
      return { title: `${titleCase(n.type || 'Notification')}${n.count ? ` (${n.count})` : ''}`, sub: pg, to: null }
  }
}

export default function NotificationBell({ fallbackCount = 0 }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [readAt, setReadAt] = useState(readLocal)
  const ref = useRef(null)

  const load = useCallback(() => {
    if (!user?.token) return
    apiGet(NOTIFICATIONS_PATH, {}, user.token)
      .then((res) => {
        setData(res)
        setFailed(false)
      })
      .catch(() => setFailed(true)) // never log out from here; the bell falls back to the attention count
  }, [user?.token])

  // Load now, every 2 minutes, and when the tab regains focus.
  useEffect(() => {
    load()
    const timer = setInterval(load, 120000)
    window.addEventListener('focus', load)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', load)
    }
  }, [load])

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const serverReadAt = parseDate(data?.read_at)?.getTime() || 0
  const cutoff = Math.max(readAt, serverReadAt)
  const items = (data?.items || []).map((n) => ({
    ...n,
    unread: !num(n.is_read) && (parseDate(n.at)?.getTime() || 0) > cutoff,
  }))
  const unread = data ? (cutoff ? items.filter((n) => n.unread).length : num(data.unread_count ?? items.filter((n) => n.unread).length)) : fallbackCount

  const markAllRead = () => {
    const now = Date.now()
    try {
      localStorage.setItem(READ_KEY, String(now))
    } catch {
      /* private mode: only this session remembers it */
    }
    setReadAt(now)
  }

  return (
    <div ref={ref} className="relative">
      <button
        className="relative rounded-md p-1.5 text-zinc-300 hover:bg-white/5"
        title={unread ? `${unread} unread notifications` : 'Notifications'}
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o)
          if (!open) load()
        }}
      >
        <Icon name="bell" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 rounded-full bg-red-500 px-1 text-[0.5625rem] font-bold leading-[0.875rem] tabular-nums text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line2 bg-panel shadow-2xl shadow-black/60">
          <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
            <div className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-zinc-400">
              Notifications{unread ? <span className="ml-1.5 normal-case tracking-normal text-zinc-500">· {unread} unread</span> : null}
            </div>
            <button className="text-xs font-bold text-white hover:text-lime disabled:cursor-default disabled:text-zinc-500" disabled={!unread} onClick={markAllRead}>
              Mark all read
            </button>
          </div>

          <div className="max-h-[26rem] overflow-y-auto pb-1.5">
            {!data && !failed && <div className="px-4 py-8 text-center text-sm text-zinc-400">Loading…</div>}
            {!data && failed && (
              <div className="px-4 py-8 text-center text-sm text-zinc-400">
                Could not load notifications.
                <button className="ml-1 font-semibold text-lime hover:underline" onClick={load}>Try again</button>
              </div>
            )}
            {data && !items.length && <div className="px-4 py-8 text-center text-sm text-zinc-400">You're all caught up.</div>}
            {items.map((n, i) => {
              const d = describe(n)
              const dot = !n.unread ? 'bg-zinc-600' : d.urgent ? 'bg-red-500' : 'bg-lime'
              return (
                <button
                  key={`${n.type}-${n.ticket_id ?? n.property_id ?? ''}-${n.at}-${i}`}
                  disabled={!d.to}
                  onClick={() => {
                    setOpen(false)
                    navigate(d.to)
                  }}
                  className="flex w-full items-start gap-3 px-4 py-2.5 text-left transition enabled:hover:bg-white/[0.04]"
                >
                  <span className={`mt-[0.4rem] h-2 w-2 shrink-0 rounded-full ${dot}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[0.875rem] leading-snug ${n.unread ? 'font-semibold text-white' : 'text-zinc-400'}`}>{d.title}</span>
                    <span className="mt-0.5 block text-xs text-zinc-500">{[timeAgo(n.at), d.sub].filter(Boolean).join(' · ')}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
