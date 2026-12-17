import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { apiGet } from '../api.js'
import { canAccess, useAuth } from '../auth.jsx'
import { NAV } from '../nav.js'
import Icon from './Icon.jsx'
import NotificationBell from './Notifications.jsx'
import { Logo } from './ui.jsx'

// Live counts for the sidebar badges and the bell, from overview.php's attention block.
// Refreshed every 2 minutes and when the tab regains focus. Errors are ignored: badges just stay hidden.
function useBadges() {
  const { user } = useAuth()
  const [badges, setBadges] = useState({})
  useEffect(() => {
    if (!user?.token) return
    let cancelled = false
    const load = () =>
      apiGet('/overview/overview.php', {}, user.token)
        .then((res) => {
          if (cancelled) return
          const a = res.attention || {}
          const n = (v) => Number(v) || 0
          setBadges({
            leads: { n: n(a.booking_requests), tone: 'yellow', title: 'Booking requests' },
            support: { n: n(a.urgent_tickets), tone: 'red', title: 'Urgent support tickets' },
            verification: { n: n(a.owner_kyc_to_review) + n(a.pgs_waiting_review), tone: 'yellow', title: `${n(a.owner_kyc_to_review)} owner KYC · ${n(a.pgs_waiting_review)} PGs to review` },
            subscriptions: {
              n: n(a.subscription_failed) + n(a.trials_ending_14d),
              tone: n(a.subscription_failed) ? 'red' : 'yellow',
              title: `${n(a.subscription_failed)} failed payment${n(a.subscription_failed) === 1 ? '' : 's'} · ${n(a.trials_ending_14d)} trial${n(a.trials_ending_14d) === 1 ? '' : 's'} ending in 14 days`,
            },
            total: Object.values(a).reduce((s, v) => s + n(v), 0),
          })
        })
        .catch(() => {})
    load()
    const timer = setInterval(load, 120000)
    window.addEventListener('focus', load)
    return () => {
      cancelled = true
      clearInterval(timer)
      window.removeEventListener('focus', load)
    }
  }, [user?.token])
  return badges
}

const BADGE_TONE = {
  yellow: 'bg-yellow-400 text-[#2a2300]',
  red: 'bg-red-500 text-white',
}
const cap = (n) => (n > 99 ? '99+' : n)

export const MONTHS = ['January 2026', 'February 2026', 'March 2026', 'April 2026', 'May 2026', 'June 2026', 'July 2026', 'August 2026', 'September 2026', 'October 2026', 'November 2026', 'December 2026']

function Sidebar({ open, onClose, badges }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={onClose} />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[15.5rem] flex-col border-r border-line bg-panel transition-transform lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 pb-3 pt-5">
          <Logo />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {NAV.map((group) => {
            const items = group.items.filter((i) => canAccess(user, i.key))
            if (!items.length) return null
            return (
              <div key={group.section} className="mt-4">
                <div className="px-3 pb-1.5 text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-zinc-500">{group.section}</div>
                {items.map((item) => (
                  <NavLink
                    key={item.key}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `group mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-[0.875rem] font-semibold transition ${
                        isActive ? 'bg-lime-soft/70 text-white shadow-inner shadow-lime/10' : 'text-zinc-200 hover:bg-white/5'
                      }`
                    }
                  >
                    <Icon name={item.icon} className="h-[1.0625rem] w-[1.0625rem] text-zinc-300 group-hover:text-white" />
                    <span className="flex-1">{item.label}</span>
                    {badges[item.badge]?.n > 0 && (
                      <span
                        title={badges[item.badge].title}
                        className={`min-w-[1.375rem] rounded-full px-1.5 py-px text-center text-[0.6563rem] font-bold tabular-nums ${BADGE_TONE[badges[item.badge].tone]}`}
                      >
                        {cap(badges[item.badge].n)}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            )
          })}
        </nav>

        <div className="flex items-center gap-3 border-t border-line px-4 py-3">
          <div className="grid h-8 w-8 place-items-center rounded-full bg-lime-deep text-xs font-bold text-lime ring-1 ring-lime/30">
            {user.name[0]}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-bold text-white">{user.name}</div>
            <div className="truncate text-xs text-zinc-400">{user.role}</div>
          </div>
          <button
            title="Sign out"
            onClick={() => {
              logout()
              navigate('/login', { replace: true, state: { signedOut: true } })
            }}
            className="rounded-md p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <Icon name="logout" />
          </button>
        </div>
      </aside>
    </>
  )
}

function Topbar({ month, setMonth, onMenu, alerts }) {
  const ref = useRef(null)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault()
        ref.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line/60 bg-bg/85 px-4 py-3 backdrop-blur lg:px-8">
      <button className="rounded-md p-2 text-zinc-300 hover:bg-white/5 lg:hidden" onClick={onMenu} aria-label="Open menu">
        <Icon name="menu" className="h-5 w-5" />
      </button>
      <div className="relative w-full max-w-[30rem]">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input ref={ref} placeholder="Search any PG, owner, tenant, phone or ID" className="input pl-9 pr-10" />
        <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-zinc-600 px-1.5 text-[0.6875rem] text-zinc-300">/</kbd>
      </div>
      <div className="ml-auto flex items-center gap-3">
        <select className="select hidden sm:block" value={month} onChange={(e) => setMonth(e.target.value)}>
          {MONTHS.map((m) => <option key={m} className="bg-panel">{m}</option>)}
        </select>
        <button className="rounded-md p-1.5 text-zinc-300 hover:bg-white/5" title="About this data"><Icon name="info" /></button>
        <NotificationBell fallbackCount={alerts} />
      </div>
    </header>
  )
}

export default function Layout() {
  const [month, setMonth] = useState('December 2026')
  const [menu, setMenu] = useState(false)
  const badges = useBadges()
  return (
    <div className="min-h-full">
      <Sidebar open={menu} onClose={() => setMenu(false)} badges={badges} />
      <div className="lg:pl-[15.5rem]">
        <Topbar month={month} setMonth={setMonth} onMenu={() => setMenu(true)} alerts={badges.total || 0} />
        <main className="px-4 py-6 lg:px-8">
          <Outlet context={{ month }} />
        </main>
      </div>
    </div>
  )
}
