import { useEffect, useMemo, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { CopyLinkButton, ExportButton, PageHeader, Pill, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import {
  ErrorBar, Pager, SkeletonRows, inr, parseDate, prettyPhone, shortDate, timeAgo, titleCase,
  useApiList, useDebounced, useUrlFilters,
} from '../components/list.jsx'

const TABS = [
  ['enquiries', 'Enquiries'],
  ['visits', 'Visits'],
  ['bookings', 'Bookings'],
]

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const num = (v) => Number(v) || 0
const fmt = (n) => num(n).toLocaleString('en-IN')
const clean = (s) => String(s ?? '').trim()
// First field that has a value. Visit and booking rows may name the same thing differently.
const pick = (o, ...keys) => {
  for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null && o?.[k] !== '') return o[k]
  return null
}

// "today", "tomorrow", "in 3 days", "2 days ago"
function relDay(d) {
  if (!d) return ''
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((startOf(d) - startOf(new Date())) / 86400000)
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days === -1) return 'yesterday'
  return days > 0 ? `in ${days} days` : `${-days} days ago`
}

// "4 Dec, 06:30 pm"
function dateTime(d) {
  if (!d) return ''
  const h = d.getHours()
  const time = `${String(h % 12 || 12).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
  return `${d.getDate()} ${MON[d.getMonth()]}, ${time}`
}

function budget(min, max) {
  const lo = num(min)
  const hi = num(max)
  if (!lo && !hi) return null
  if (hi >= 999999 || (!hi && lo)) return `${inr(lo)}+`
  if (!lo || lo === hi) return inr(hi || lo)
  return `${inr(lo)}–${inr(hi).slice(1)}`
}

const FOOD = { veg: 'Veg', 'non-veg': 'Non-veg', nonveg: 'Non-veg' }
const TENANT = { student: 'Student', working_professional: 'Working' }

// ---------- Status labels ----------

const ENQUIRY_STATUS = {
  new: ['New', 'blue'],
  needs_owner: ['Needs owner reply', 'amber'],
  ai_handling: ['AI handling', 'blue'],
  owner_replied: ['Owner replied', 'green'],
  visit_scheduled: ['Visit scheduled', 'blue'],
  booked: ['Booked', 'green'],
  closed: ['Closed', 'gray'],
  lost: ['Lost', 'gray'],
}

const VISIT_STATUS = {
  scheduled: ['Scheduled', 'blue'],
  requested: ['Requested', 'amber'],
  pending: ['Requested', 'amber'],
  confirmed: ['Scheduled', 'blue'],
  visited: ['Visited', 'green'],
  completed: ['Visited', 'green'],
  no_show: ['No-show', 'red'],
  cancelled: ['Cancelled', 'gray'],
  canceled: ['Cancelled', 'gray'],
}

const BOOKING_STATUS = {
  pending: ['Waiting for owner', 'amber'],
  waiting: ['Waiting for owner', 'amber'],
  waiting_owner: ['Waiting for owner', 'amber'],
  requested: ['Waiting for owner', 'amber'],
  confirmed: ['Confirmed', 'blue'],
  approved: ['Confirmed', 'blue'],
  active: ['Moved in', 'green'],
  moved_in: ['Moved in', 'green'],
  cancelled: ['Cancelled', 'gray'],
  canceled: ['Cancelled', 'gray'],
  rejected: ['Rejected by owner', 'red'],
  refunded: ['Refunded', 'gray'],
}

const statusOf = (map, raw) => {
  const key = clean(raw).toLowerCase().replace(/[\s-]+/g, '_')
  const [label, tone] = map[key] || [key ? titleCase(key) : 'Unknown', 'gray']
  return { key, label, tone }
}

// ---------- Rows ----------

function enquiryRow(e) {
  const s = statusOf(ENQUIRY_STATUS, e.status)
  const looking = [clean(e.room_type), FOOD[clean(e.food_type).toLowerCase()], TENANT[clean(e.tenant_type).toLowerCase()]].filter(Boolean)
  return {
    id: e.enquiry_id,
    name: clean(e.name),
    phone: clean(e.phone),
    pg: clean(e.pg_name),
    city: clean(e.city),
    budget: budget(e.budget_min, e.budget_max),
    budgetSort: num(e.budget_min) || num(e.budget_max),
    moveIn: clean(e.move_in),
    looking: looking.join(' · '),
    status: s.key,
    statusLabel: s.label,
    statusTone: s.tone,
    waiting: num(e.waiting_over_24h) === 1,
    replied: Boolean(e.first_owner_reply_at),
    messages: num(e.message_count),
    created: e.created_at,
    createdTs: parseDate(e.created_at)?.getTime() || 0,
    lastMessage: e.last_message_at,
  }
}

function visitRow(v) {
  const s = statusOf(VISIT_STATUS, pick(v, 'status', 'visit_status'))
  let when = parseDate(pick(v, 'visit_at', 'scheduled_at', 'visit_datetime', 'slot_at'))
  if (!when) {
    const date = pick(v, 'visit_date', 'date', 'scheduled_date')
    const time = pick(v, 'visit_time', 'time', 'slot_time', 'scheduled_time')
    when = parseDate(date ? `${date} ${time || '00:00:00'}` : null)
  }
  return {
    id: pick(v, 'visit_id', 'id', 'booking_id'),
    name: clean(v.name),
    phone: clean(v.phone),
    pg: clean(v.pg_name),
    city: clean(v.city),
    when,
    whenTs: when?.getTime() || 0,
    status: s.key,
    statusLabel: s.label,
    statusTone: s.tone,
    note: clean(pick(v, 'note', 'notes', 'remarks')),
  }
}

function bookingRow(b) {
  const s = statusOf(BOOKING_STATUS, pick(b, 'status', 'booking_status'))
  const room = pick(b, 'room_number')
  const bed = pick(b, 'bed_number')
  const rent = num(pick(b, 'rent_per_month', 'rent', 'monthly_rent'))
  const moveIn = parseDate(pick(b, 'move_in_date', 'start_date'))
  return {
    id: b.booking_id,
    name: clean(b.name),
    phone: clean(b.phone),
    pg: clean(b.pg_name),
    city: clean(b.city),
    bed: [room && `Room ${room}`, bed && `B${bed}`, rent && `${inr(rent)}/mo`].filter(Boolean).join(' · '),
    roomType: clean(b.room_type),
    token: num(pick(b, 'token_amount', 'token_paid', 'amount_paid', 'booking_amount', 'advance_amount')),
    utr: clean(pick(b, 'utr', 'utr_number', 'transaction_id', 'payment_ref', 'razorpay_payment_id')),
    moveIn,
    moveInTs: moveIn?.getTime() || 0,
    bookingType: clean(b.booking_type),
    status: s.key,
    statusLabel: s.label,
    statusTone: s.tone,
    booked: pick(b, 'booked_at', 'created_at'),
    bookedTs: parseDate(pick(b, 'booked_at', 'created_at'))?.getTime() || 0,
  }
}

// ---------- Small pieces ----------

function Kpi({ label, value, foot, valueClass = 'text-white' }) {
  return (
    <div className="card flex min-w-0 flex-col p-4">
      <div className="text-xs font-semibold leading-tight text-zinc-300">{label}</div>
      <div className={`mt-1.5 truncate font-display text-[26px] font-bold leading-[1.15] tracking-[-0.02em] tabular-nums ${valueClass}`}>{value}</div>
      <div className="mt-auto pt-2 text-[0.7188rem] leading-snug text-zinc-300">{foot}</div>
    </div>
  )
}

function KpiSkeleton() {
  return (
    <div className="card p-4">
      <div className="h-3 w-28 animate-pulse rounded bg-white/[0.06]" />
      <div className="mt-4 h-6 w-16 animate-pulse rounded bg-white/[0.08]" />
      <div className="mt-4 h-3 w-32 animate-pulse rounded bg-white/[0.06]" />
    </div>
  )
}

const pct = (a, b) => (num(b) ? `${Math.round((num(a) / num(b)) * 100)}%` : '—')

function Person({ name, phone }) {
  return (
    <>
      <div className={`max-w-[200px] truncate font-bold ${name ? 'text-white' : 'text-zinc-500'}`} title={name}>{name || 'No name'}</div>
      <div className="mt-0.5 font-mono text-xs tabular-nums text-zinc-400">{prettyPhone(phone) || '—'}</div>
    </>
  )
}

// Action buttons are shown for the layout but stay disabled until their APIs exist.
const SOON = 'Not connected yet: this action needs its API'
const btnBase = 'rounded-md px-2.5 py-1 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60'
const ActGreen = ({ children }) => <button disabled title={SOON} className={`${btnBase} bg-lime text-[#04140a]`}>{children}</button>
const ActGhost = ({ children }) => <button disabled title={SOON} className={`${btnBase} border border-line2 bg-panel text-zinc-100`}>{children}</button>
const ActRed = ({ children }) => <button disabled title={SOON} className={`${btnBase} bg-red-500/15 text-red-300 ring-1 ring-red-500/30`}>{children}</button>

function EmptyRow({ cols, children }) {
  return (
    <tr>
      <td colSpan={cols} className="td py-12 text-center text-zinc-400">{children}</td>
    </tr>
  )
}

// ---------- Page ----------

export default function Leads() {
  const [params, setParam] = useUrlFilters()
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'enquiries'
  const status = params.get('status') || ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())
  const [when, setWhen] = useState('all') // visits: all / upcoming / past

  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search, page: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  // "waiting" is a view on top of the enquiry list, not a backend status.
  const apiStatus = status === 'waiting' ? '' : status
  const { data, loading, error, reload } = useApiList('/leads/leads_list.php', { tab, search, status: apiStatus, page, limit }, '/leads')

  const switchTab = (k) => {
    if (k === tab) return
    setParam({ tab: k === 'enquiries' ? '' : k, status: '', page: '' })
    setWhen('all')
  }

  const summary = data?.summary || {}
  const counts = data?.tab_counts || {}
  // The response is for the tab that was asked for; ignore a stale one while the next tab loads.
  const fresh = data && (!data.tab || data.tab === tab)
  const items = fresh ? data.items || [] : []

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    const match = (r) => !s || [r.name, r.phone, r.pg, r.city, String(r.id ?? '')].some((v) => String(v || '').toLowerCase().includes(s))
    if (tab === 'enquiries') {
      return items.map(enquiryRow).filter((r) => match(r) && (status === 'waiting' ? r.waiting : !status || r.status === status))
    }
    if (tab === 'visits') {
      const now = Date.now()
      return items
        .map(visitRow)
        .filter((r) => match(r) && (!status || r.status === status) && (when === 'all' || (when === 'upcoming' ? r.whenTs >= now : r.whenTs && r.whenTs < now)))
    }
    return items.map(bookingRow).filter((r) => match(r) && (!status || r.status === status))
  }, [items, tab, q, status, when])

  const pg = data?.pagination || { page, limit, total: 0, total_pages: 1 }
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + items.length)
  const narrowed = fresh && rows.length !== items.length
  const noun = { enquiries: 'enquiries', visits: 'visits', bookings: 'bookings' }[tab]

  // Status options come from the labels above, plus any status the backend sent that we don't know yet.
  const map = { enquiries: ENQUIRY_STATUS, visits: VISIT_STATUS, bookings: BOOKING_STATUS }[tab]
  const statusOptions = useMemo(() => {
    const seen = new Map()
    Object.entries(map).forEach(([k, [label]]) => !seen.has(label) && seen.set(label, k))
    items.forEach((it) => {
      const k = clean(pick(it, 'status', 'visit_status', 'booking_status')).toLowerCase()
      if (k && !map[k]) seen.set(titleCase(k), k)
    })
    return [...seen].map(([label, k]) => [k, label])
  }, [map, items])

  const exportRows = rows.map((r) =>
    tab === 'enquiries'
      ? { enquiry_id: r.id, name: r.name, phone: r.phone, pg: r.pg, city: r.city, budget: r.budget || '', move_in: r.moveIn, looking_for: r.looking, status: r.statusLabel, waiting_over_24h: r.waiting ? 'yes' : 'no', messages: r.messages, received: r.created || '' }
      : tab === 'visits'
        ? { visit_id: r.id, name: r.name, phone: r.phone, pg: r.pg, city: r.city, when: r.when ? r.when.toISOString() : '', status: r.statusLabel }
        : { booking_id: r.id, name: r.name, phone: r.phone, pg: r.pg, bed: r.bed, token_paid: r.token, utr: r.utr, move_in: r.moveIn ? shortDate(r.moveIn.toISOString().slice(0, 10)) : '', status: r.statusLabel, booked: r.booked || '' },
  )

  const waiting = num(summary.waiting_over_24h)

  return (
    <div>
      <PageHeader
        title="Leads & bookings"
        subtitle="People looking for a PG: enquiries, visits and token bookings. Use this to chase owners who are slow to reply."
        actions={<CopyLinkButton />}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {!data ? (
          Array.from({ length: 5 }, (_, i) => <KpiSkeleton key={i} />)
        ) : (
          <>
            <Kpi label="Enquiries, last 30 days" value={fmt(summary.enquiries_30d)} foot={`${fmt(summary.reached_owner_30d)} reached an owner`} />
            <Kpi
              label="Owner replied within 24h"
              value={pct(summary.replied_in_24h_30d, summary.reached_owner_30d)}
              valueClass={num(summary.reached_owner_30d) && num(summary.replied_in_24h_30d) / num(summary.reached_owner_30d) < 0.8 ? 'text-amber-400' : 'text-white'}
              foot={waiting ? `${fmt(waiting)} still waiting over 24h` : 'No one waiting over 24h'}
            />
            <Kpi label="Visits in next 7 days" value={fmt(summary.visits_next_7d)} foot="Scheduled with owners" />
            <Kpi
              label="Bookings waiting for owner"
              value={fmt(summary.bookings_waiting)}
              valueClass={num(summary.bookings_waiting) ? 'text-amber-400' : 'text-white'}
              foot="Token paid, not confirmed"
            />
            <Kpi label="Enquiry to booking" value={pct(summary.enquiries_booked_30d, summary.enquiries_30d)} foot="Last 30 days" />
          </>
        )}
      </div>

      {waiting > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-lime/25 bg-lime-deep/60 px-4 py-3 text-[0.8125rem] text-lime">
          <span>
            <b>Slow owners:</b> {plural(waiting, 'enquiry', 'enquiries')} {waiting === 1 ? 'has' : 'have'} waited over 24 hours for an owner reply. Call the owner, or pass the lead to another PG.
          </span>
          <button
            className="rounded-md bg-lime px-3 py-1.5 text-xs font-bold text-[#04140a] hover:brightness-110"
            onClick={() => {
              setWhen('all')
              setParam({ tab: '', status: 'waiting', page: '' })
            }}
          >
            Show them
          </button>
        </div>
      )}

      <div className="mt-5 flex gap-1 border-b border-line">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => switchTab(k)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-bold transition ${
              tab === k ? 'border-lime text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {label}
            {counts[k] != null && (
              <span className={`rounded-full px-1.5 py-px text-[0.6563rem] font-bold tabular-nums ${tab === k ? 'bg-white/10 text-zinc-100' : 'bg-white/5 text-zinc-400'}`}>
                {fmt(counts[k])}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="mb-3 mt-4 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search name, phone, PG or ID" />
        {tab === 'visits' && (
          <Select value={when} onChange={setWhen} options={[['all', 'Every visit'], ['upcoming', 'Upcoming visits'], ['past', 'Past visits']]} />
        )}
        <Select
          value={status || 'all'}
          onChange={(v) => setParam({ status: v === 'all' ? '' : v, page: '' })}
          options={[
            ['all', { enquiries: 'Every status', visits: 'Any status', bookings: 'Every booking' }[tab]],
            ...(tab === 'enquiries' ? [['waiting', 'Waiting over 24h']] : []),
            ...statusOptions,
          ]}
        />
        <ExportButton rows={exportRows} filename={`${tab}-page-${pg.page}.csv`} />
      </div>

      {tab === 'bookings' && (
        <p className="mb-3 text-xs text-zinc-400">A booking means the tenant paid a token to hold a bed. The owner confirms, then you mark them moved in, which creates their tenant record.</p>
      )}

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {loading && !fresh ? `Loading ${noun}…` : pg.total ? `Showing ${from}–${to} of ${fmt(pg.total)} ${noun}` : `No ${noun}`}
              {narrowed && ` · ${rows.length} match your filters on this page`}
            </span>
            <div className="flex items-center gap-3">
              <Select value={String(limit)} onChange={(v) => setParam({ limit: v === '25' ? '' : v, page: '' })} options={[['25', '25 per page'], ['50', '50 per page'], ['100', '100 per page']]} />
              <Pager page={pg.page || page} totalPages={pg.total_pages || 1} onPage={(p) => setParam({ page: p > 1 ? String(p) : '' })} />
            </div>
          </div>
        }
      >
        <TabTable key={tab} tab={tab} rows={rows} loading={loading && !fresh} dim={loading && fresh} error={error} />
      </TableShell>
    </div>
  )
}

function plural(n, one, many) {
  return `${fmt(n)} ${num(n) === 1 ? one : many}`
}

// One table per tab, keyed by tab so each starts with its own default sort.
const INITIAL_SORT = {
  enquiries: { id: 'received', key: 'createdTs', dir: 'desc' },
  visits: { id: 'when', key: 'whenTs', dir: 'asc' },
  bookings: { id: 'booked', key: 'bookedTs', dir: 'desc' },
}
const TABLES = { enquiries: EnquiriesTable, visits: VisitsTable, bookings: BookingsTable }

function TabTable({ tab, rows, loading, dim, error }) {
  const sortState = useSort(rows, INITIAL_SORT[tab])
  const Table = TABLES[tab]
  return <Table rows={sortState.sorted} sortState={sortState} loading={loading} dim={dim} error={error} empty={!rows.length} />
}

const bodyCls = (dim) => (dim ? 'opacity-50 transition-opacity' : 'transition-opacity')

function EnquiriesTable({ rows, sortState, loading, dim, error, empty }) {
  return (
    <>
      <thead className="bg-black/20">
        <tr className="border-b border-line">
          <SortTh id="person" sortKey="name" sortState={sortState}>Person</SortTh>
          <SortTh id="pg" sortKey="pg" sortState={sortState}>PG</SortTh>
          <SortTh id="budget" sortKey="budgetSort" sortState={sortState} className="text-right">Budget</SortTh>
          <th className="th">Move-in</th>
          <th className="th">Looking for</th>
          <SortTh id="status" sortKey="statusLabel" sortState={sortState}>Status</SortTh>
          <SortTh id="received" sortKey="createdTs" sortState={sortState}>Received</SortTh>
          <th className="th" />
        </tr>
      </thead>
      <tbody className={bodyCls(dim)}>
        {loading ? (
          <SkeletonRows cols={8} />
        ) : (
          rows.map((r) => (
            <tr key={r.id} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
              <td className="td"><Person name={r.name} phone={r.phone} /></td>
              <td className="td">
                <div className={`max-w-[200px] truncate font-semibold ${r.pg ? 'text-white' : 'text-zinc-500'}`} title={r.pg}>{r.pg || 'No PG picked'}</div>
                <div className="mt-0.5 text-xs text-zinc-400">{r.city || 'Searching all PGs'}</div>
              </td>
              <td className="td text-right font-bold tabular-nums text-white">{r.budget || <span className="font-normal text-zinc-500">—</span>}</td>
              <td className="td"><span className="block max-w-[120px] truncate" title={r.moveIn}>{r.moveIn || '—'}</span></td>
              <td className="td text-xs text-zinc-300">{r.looking || <span className="text-zinc-500">—</span>}</td>
              <td className="td">
                <Pill tone={r.statusTone}>{r.statusLabel}</Pill>
                {r.waiting && <div className="mt-1 text-xs font-semibold text-red-300">Waiting over 24h</div>}
              </td>
              <td className="td">
                <div className="font-semibold text-zinc-200">{timeAgo(r.created) || '—'}</div>
                <div className="mt-0.5 text-xs text-zinc-400">{r.messages ? `${fmt(r.messages)} messages` : 'No messages'}</div>
              </td>
              <td className="td text-right"><ActGhost>Update</ActGhost></td>
            </tr>
          ))
        )}
        {!loading && !error && empty && <EmptyRow cols={8}>No enquiries match these filters.</EmptyRow>}
      </tbody>
    </>
  )
}

function VisitsTable({ rows, sortState, loading, dim, error, empty }) {
  return (
    <>
      <thead className="bg-black/20">
        <tr className="border-b border-line">
          <SortTh id="when" sortKey="whenTs" sortState={sortState}>When</SortTh>
          <SortTh id="person" sortKey="name" sortState={sortState}>Person</SortTh>
          <SortTh id="pg" sortKey="pg" sortState={sortState}>PG</SortTh>
          <SortTh id="status" sortKey="statusLabel" sortState={sortState}>Status</SortTh>
          <th className="th" />
        </tr>
      </thead>
      <tbody className={bodyCls(dim)}>
        {loading ? (
          <SkeletonRows cols={5} />
        ) : (
          rows.map((r, i) => (
            <tr key={r.id ?? i} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
              <td className="td">
                <div className="font-bold text-white">{r.when ? dateTime(r.when) : 'No time set'}</div>
                <div className="mt-0.5 text-xs text-zinc-400">{relDay(r.when)}</div>
              </td>
              <td className="td"><Person name={r.name} phone={r.phone} /></td>
              <td className="td">
                <div className="max-w-[220px] truncate font-semibold text-white" title={r.pg}>{r.pg || '—'}</div>
                {r.city && <div className="mt-0.5 text-xs text-zinc-400">{r.city}</div>}
              </td>
              <td className="td"><Pill tone={r.statusTone}>{r.statusLabel}</Pill></td>
              <td className="td">
                {(r.statusLabel === 'Scheduled' || r.statusLabel === 'Requested') && (
                  <div className="flex justify-end gap-1.5">
                    <ActGreen>Visited</ActGreen>
                    <ActGhost>No-show</ActGhost>
                    <ActGhost>Cancel</ActGhost>
                  </div>
                )}
              </td>
            </tr>
          ))
        )}
        {!loading && !error && empty && <EmptyRow cols={5}>No visits match these filters.</EmptyRow>}
      </tbody>
    </>
  )
}

function BookingsTable({ rows, sortState, loading, dim, error, empty }) {
  return (
    <>
      <thead className="bg-black/20">
        <tr className="border-b border-line">
          <SortTh id="person" sortKey="name" sortState={sortState}>Person</SortTh>
          <SortTh id="bed" sortKey="pg" sortState={sortState}>Bed</SortTh>
          <SortTh id="token" sortKey="token" sortState={sortState} className="text-right">Token paid</SortTh>
          <SortTh id="movein" sortKey="moveInTs" sortState={sortState}>Move-in</SortTh>
          <SortTh id="status" sortKey="statusLabel" sortState={sortState}>Status</SortTh>
          <SortTh id="booked" sortKey="bookedTs" sortState={sortState}>Booked</SortTh>
          <th className="th" />
        </tr>
      </thead>
      <tbody className={bodyCls(dim)}>
        {loading ? (
          <SkeletonRows cols={7} />
        ) : (
          rows.map((r, i) => (
            <tr key={r.id ?? i} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
              <td className="td"><Person name={r.name} phone={r.phone} /></td>
              <td className="td">
                <div className="max-w-[220px] truncate font-semibold text-white" title={r.pg}>{r.pg || '—'}</div>
                <div className="mt-0.5 text-xs text-zinc-400">{r.bed || r.roomType || (r.bookingType && `${titleCase(r.bookingType)}ly stay`) || '—'}</div>
              </td>
              <td className="td text-right">
                <div className="font-bold tabular-nums text-white">{r.token ? inr(r.token) : <span className="font-normal text-zinc-500">—</span>}</div>
                {r.utr && <div className="mt-0.5 font-mono text-xs text-zinc-400">UTR {r.utr}</div>}
              </td>
              <td className="td">
                <div className="font-semibold text-zinc-200">{r.moveIn ? `${r.moveIn.getDate()} ${MON[r.moveIn.getMonth()]}${r.moveIn.getFullYear() !== new Date().getFullYear() ? ` ${r.moveIn.getFullYear()}` : ''}` : '—'}</div>
                <div className="mt-0.5 text-xs text-zinc-400">{relDay(r.moveIn)}</div>
              </td>
              <td className="td"><Pill tone={r.statusTone}>{r.statusLabel}</Pill></td>
              <td className="td font-semibold text-zinc-200">{timeAgo(r.booked) || '—'}</td>
              <td className="td">
                <div className="flex justify-end gap-1.5">
                  {r.statusLabel === 'Waiting for owner' && <ActGreen>Confirm for owner</ActGreen>}
                  {r.statusLabel === 'Confirmed' && <ActGreen>Mark moved in</ActGreen>}
                  {(r.statusLabel === 'Waiting for owner' || r.statusLabel === 'Confirmed') && <ActRed>Cancel &amp; refund</ActRed>}
                </div>
              </td>
            </tr>
          ))
        )}
        {!loading && !error && empty && <EmptyRow cols={7}>No bookings match these filters.</EmptyRow>}
      </tbody>
    </>
  )
}
