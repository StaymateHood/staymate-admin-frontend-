import { Link, useOutletContext } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import { CopyLinkButton, PageHeader } from '../components/ui.jsx'
import { ErrorBar, inr, monthParam, parseDate, useApiList } from '../components/list.jsx'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const num = (v) => Number(v) || 0
const fmt = (n) => num(n).toLocaleString('en-IN')
const monShort = (ym) => MON[Number(String(ym || '').split('-')[1]) - 1] || ''
const plural = (n, word) => `${fmt(n)} ${word}${num(n) === 1 ? '' : 's'}`

function Kpi({ label, value, delta, foot, valueClass = 'text-white', to }) {
  const Box = to ? Link : 'div'
  return (
    <Box
      to={to}
      title={to ? `Open ${label.toLowerCase()}` : undefined}
      className={`card flex min-w-0 flex-col p-4 ${to ? 'transition hover:border-lime/40 hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime/50' : ''}`}
    >
      <div className="min-h-[2.5em] text-xs font-semibold leading-tight text-zinc-300">{label}</div>
      <div className={`mt-1 truncate font-display text-[26px] font-bold leading-[1.15] tracking-[-0.02em] tabular-nums ${valueClass}`}>{value}</div>
      {delta && <div className="mt-2">{delta}</div>}
      <div className="mt-auto pt-2 text-[0.7188rem] leading-snug text-zinc-300">{foot}</div>
    </Box>
  )
}

function KpiSkeleton() {
  return (
    <div className="card p-4">
      <div className="h-3 w-24 animate-pulse rounded bg-white/[0.06]" />
      <div className="mt-4 h-6 w-20 animate-pulse rounded bg-white/[0.08]" />
      <div className="mt-5 h-3 w-32 animate-pulse rounded bg-white/[0.06]" />
    </div>
  )
}

const Delta = ({ tone, children }) => (
  <span
    className={`inline-block rounded px-1.5 py-0.5 font-mono text-[0.6875rem] font-semibold ${
      tone === 'down' ? 'bg-red-500/20 text-red-300' : tone === 'up' ? 'bg-lime/20 text-lime' : 'bg-zinc-600/40 text-zinc-300'
    }`}
  >
    {children}
  </span>
)

// Change vs last month, as a percentage of last month's value.
function PctDelta({ now, prev, vs }) {
  if (!prev) return now ? <Delta tone="up">New vs {vs}</Delta> : <Delta>No change vs {vs}</Delta>
  const pct = ((now - prev) / prev) * 100
  if (Math.abs(pct) < 0.05) return <Delta>No change vs {vs}</Delta>
  return <Delta tone={pct > 0 ? 'up' : 'down'}>{pct > 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(1)}% vs {vs}</Delta>
}

// Change in filled beds vs last month.
function BedsDelta({ now, prev, vs }) {
  const d = now - prev
  if (!d) return <Delta>No change vs {vs}</Delta>
  return <Delta tone={d > 0 ? 'up' : 'down'}>{d > 0 ? '▲' : '▼'} {plural(Math.abs(d), 'bed')} vs {vs}</Delta>
}

function Panel({ title, subtitle, action, children, className = '' }) {
  return (
    <section className={`card min-w-0 p-4 sm:p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[15.5px] font-bold leading-[1.3] tracking-[-0.005em] text-white">{title}</h2>
          {subtitle && <p className="mt-1 text-[0.7813rem] text-zinc-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

const TONE_BAR = { red: 'bg-red-400', orange: 'bg-orange-400', yellow: 'bg-yellow-400', gray: 'bg-zinc-600' }

// One horizontal bar per status, as a share of the total.
function Breakdown({ rows, total, unit }) {
  return (
    <div className="space-y-3">
      {rows.map(({ label, n, color, to }) => {
        const pct = total ? (n / total) * 100 : 0
        const body = (
          <>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold text-zinc-200">{label}</span>
              <span className="tabular-nums text-zinc-400">
                <span className="font-bold text-white">{fmt(n)}</span>
                {total ? ` · ${Math.round(pct)}%` : ''}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
              <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
            </div>
          </>
        )
        return to ? (
          <Link key={label} to={to} className="-mx-2 block rounded-md px-2 py-1 transition hover:bg-white/[0.04]">{body}</Link>
        ) : (
          <div key={label} className="py-1">{body}</div>
        )
      })}
      <p className="pt-1 text-xs text-zinc-400">{plural(total, unit)} in total</p>
    </div>
  )
}

export default function Overview() {
  const { month } = useOutletContext()
  const { data, loading, error, reload } = useApiList('/overview/overview.php', { month: monthParam(month) }, '/')

  const pgs = data?.pgs || {}
  const beds = data?.beds || {}
  const rent = data?.rent || {}
  const subs = data?.subscriptions || {}
  const att = data?.attention || {}
  const vs = monShort(data?.prev_month) || 'last month'
  const thisMon = monShort(data?.month) || month.split(' ')[0].slice(0, 3)

  const today = parseDate(data?.today)
  const todayLabel = today ? `${DAYS[today.getDay()]}, ${today.getDate()} ${MONTHS_LONG[today.getMonth()]}` : ''
  const occ = num(beds.total) ? Math.round((num(beds.filled) / num(beds.total)) * 100) : 0
  const collectedPct = num(rent.expected) ? Math.round((num(rent.collected) / num(rent.expected)) * 100) : 0

  const attention = [
    { n: att.urgent_tickets, title: 'Urgent support tickets', sub: 'Tenants and owners waiting on a reply', tone: 'red', to: '/support?priority=high' },
    { n: att.subscription_failed, title: 'Subscription payments failed', sub: 'Autopay did not go through', tone: 'red', to: '/subscriptions?status=failed' },
    { n: att.trials_ending_14d, title: 'Free trials ending in 14 days', sub: 'Call before autopay starts', tone: 'orange', to: '/subscriptions?status=trial' },
    { n: att.owner_kyc_to_review, title: 'Owner KYC to review', sub: 'Documents uploaded, not checked yet', tone: 'orange', to: '/verification?tab=owner_kyc' },
    { n: att.pgs_waiting_review, title: 'PGs waiting for review', sub: 'Listed by owners, not live yet', tone: 'yellow', to: '/verification?tab=new_listings' },
    { n: att.booking_requests, title: 'Booking requests', sub: 'Tenants asking for a bed', tone: 'yellow', to: '/leads' },
  ]
    .map((a) => ({ ...a, n: num(a.n) }))
    // Rows with something to do come first; the order within each group stays the same.
    .sort((a, b) => (b.n > 0) - (a.n > 0))

  const pgRows = [
    { label: 'Live', n: num(pgs.live), color: 'bg-lime', to: '/pgs' },
    { label: 'Waiting for review', n: num(pgs.waiting_review), color: 'bg-yellow-400', to: '/pgs' },
    { label: 'Not listed', n: num(pgs.not_listed), color: 'bg-zinc-500', to: '/pgs' },
  ]

  const ownerRows = [
    { label: 'Paying', n: num(subs.paying_owners), color: 'bg-lime' },
    { label: 'Free trial', n: num(subs.trial_owners), color: 'bg-sky-400' },
    { label: 'Payment pending', n: num(subs.pending_owners), color: 'bg-yellow-400' },
    { label: 'Payment failed', n: num(subs.failed_owners), color: 'bg-red-400' },
    { label: 'Expired', n: num(subs.expired_owners), color: 'bg-orange-400' },
    { label: 'Cancelled', n: num(subs.cancelled_owners), color: 'bg-zinc-500' },
  ]
  const ownersTotal = ownerRows.reduce((s, r) => s + r.n, 0)

  return (
    <div>
      <PageHeader
        title="Overview"
        subtitle={`Platform snapshot for ${month}${todayLabel ? ` · ${todayLabel}` : ''}`}
        actions={<CopyLinkButton />}
      />

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <div className={`grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6 ${loading && data ? 'opacity-50 transition-opacity' : 'transition-opacity'}`}>
        {!data ? (
          Array.from({ length: 6 }, (_, i) => <KpiSkeleton key={i} />)
        ) : (
          <>
            <Kpi to="/pgs" label="Live PGs" value={fmt(pgs.live)} foot={`${fmt(pgs.listed)} listed · ${fmt(pgs.waiting_review)} waiting for review`} />
            <Kpi
              to="/tenants"
              label="Bed occupancy"
              value={`${occ}%`}
              delta={<BedsDelta now={num(beds.filled)} prev={num(beds.filled_prev)} vs={vs} />}
              foot={`${fmt(beds.filled)} of ${fmt(beds.total)} beds filled`}
            />
            <Kpi
              to="/rent"
              label={`Rent collected in ${thisMon}`}
              value={inr(rent.collected)}
              delta={<PctDelta now={num(rent.collected)} prev={num(rent.collected_prev)} vs={vs} />}
              foot={num(rent.expected) ? `${collectedPct}% of ${inr(rent.expected)} expected` : 'No rent expected'}
            />
            <Kpi to="/subscriptions?status=paying" label="Subscription MRR" value={inr(subs.mrr)} foot={`${plural(subs.paying_pgs, 'paying PG')} · ${plural(subs.paying_owners, 'owner')} · before GST`} />
            <Kpi
              to="/subscriptions?status=trial"
              label="Trials ending in 14 days"
              value={fmt(subs.trials_ending_14d_pgs)}
              valueClass={num(subs.trials_ending_14d_pgs) ? 'text-yellow-400' : 'text-white'}
              foot={`${plural(subs.trial_pgs, 'PG')} on free trial right now`}
            />
            <Kpi
              to="/subscriptions?status=failed"
              label="Subscription payments failed"
              value={fmt(subs.failed_pgs)}
              valueClass={num(subs.failed_pgs) ? 'text-red-400' : 'text-white'}
              foot={num(subs.failed_amount) ? `${inr(subs.failed_amount)}/mo at risk right now` : 'Nothing at risk right now'}
            />
          </>
        )}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel title="Needs your attention" subtitle="Live counts. Tap a row to open the list behind it." className="xl:row-span-2">
          <ul className="divide-y divide-line">
            {attention.map((a) => (
              <li key={a.title}>
                <Link to={a.to} className="group flex items-center gap-4 rounded-md px-2 py-3 transition hover:bg-white/[0.04]">
                  <span className={`h-9 w-1 rounded-full ${a.n ? TONE_BAR[a.tone] : TONE_BAR.gray}`} />
                  <span className={`w-8 text-right font-display text-[21px] font-bold leading-none tabular-nums ${a.n ? 'text-white' : 'text-zinc-500'}`}>
                    {data ? fmt(a.n) : '–'}
                  </span>
                  <span className="flex-1">
                    <span className={`block text-sm font-bold ${a.n ? 'text-white' : 'text-zinc-400'}`}>{a.title}</span>
                    <span className="block text-xs text-zinc-400">{a.n || !data ? a.sub : 'All clear'}</span>
                  </span>
                  <span className="text-xs font-semibold text-zinc-300 group-hover:text-lime">Open →</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="PG listings" subtitle="Every PG on Urnest by listing status. Tap a row to open PGs.">
          <Breakdown rows={pgRows} total={num(pgs.total)} unit="PG" />
        </Panel>

        <Panel title="Owner subscriptions" subtitle="Owners by subscription status right now.">
          <Breakdown rows={ownerRows} total={ownersTotal} unit="owner" />
        </Panel>
      </div>
    </div>
  )
}
