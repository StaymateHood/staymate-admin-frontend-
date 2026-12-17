import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from './Icon.jsx'
import { Pill } from './ui.jsx'
import { ErrorBar, inr, parseDate, prettyPhone, shortDate, subscriptionInfo, timeAgo, titleCase, useApiList } from './list.jsx'
import { ChangeList, PG_CHANGES_PATH, toChange } from './PgChanges.jsx'

const PATH = '/pgs/pg_detail.php'
const NOT_CONNECTED = 'Not connected yet: this action needs its API'

const num = (v) => Number(v) || 0
const fmt = (n) => num(n).toLocaleString('en-IN')
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const longDate = (s) => {
  const d = parseDate(s)
  return d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : null
}
const monLabel = (ym) => MON[Number(String(ym || '').split('-')[1]) - 1] || ''
// ₹943.06 keeps paise, ₹5,708 does not.
const money = (n) => {
  const v = Math.round(num(n) * 100) / 100
  return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
}

const RENT = {
  paid: ['Paid', 'green', 'border-lime/30 bg-lime/10 text-lime'],
  partial: ['Part paid', 'amber', 'border-amber-500/30 bg-amber-500/10 text-amber-300'],
  part_paid: ['Part paid', 'amber', 'border-amber-500/30 bg-amber-500/10 text-amber-300'],
  due: ['Due', 'amber', 'border-amber-500/30 bg-amber-500/10 text-amber-300'],
  overdue: ['Overdue', 'red', 'border-red-500/30 bg-red-500/10 text-red-300'],
  not_due: ['Not due yet', 'gray', 'border-line bg-white/[0.03] text-zinc-100'],
}
const rentInfo = (s) => RENT[String(s || '').toLowerCase()] || [titleCase(s || 'Not due yet'), 'gray', 'border-line bg-white/[0.03] text-zinc-100']

const ID = {
  verified: ['Verified', 'green'],
  approved: ['Verified', 'green'],
  pending: ['Waiting for check', 'amber'],
  uploaded: ['Waiting for check', 'amber'],
  rejected: ['Rejected', 'red'],
  not_uploaded: ['Not submitted', 'gray'],
}
const idInfo = (status, decision) => ID[String(decision || status || '').toLowerCase()] || [titleCase(status || 'Not submitted'), 'gray']

const PHOTO_GROUP = { pg: 'PG', common_area: 'Common area', room: 'Room', bathroom: 'Bathroom', kitchen: 'Kitchen' }
const photoLabel = (p) => (p.name ? titleCase(p.name) : PHOTO_GROUP[p.group] || titleCase(p.group || 'Photo'))

const LISTING = { live: ['Live', 'green'], pending: ['Waiting for review', 'amber'], review: ['Waiting for review', 'amber'], inactive: ['Unlisted', 'gray'], unlisted: ['Unlisted', 'gray'], suspended: ['Suspended', 'red'] }

function Card({ value, label, tone = 'text-white' }) {
  return (
    <div className="card min-w-0 p-3.5">
      <div className={`font-display text-xl font-bold tabular-nums ${tone}`}>{value}</div>
      <div className="mt-1 text-xs leading-snug text-zinc-400">{label}</div>
    </div>
  )
}

function Field({ label, children, wide }) {
  return (
    <div className={wide ? 'col-span-2' : ''}>
      <div className="text-xs font-semibold text-zinc-400">{label}</div>
      <div className="mt-0.5 text-[0.9375rem] font-semibold text-white">{children}</div>
    </div>
  )
}

const Muted = ({ children }) => <span className="font-normal text-zinc-500">{children}</span>

function Overview({ d }) {
  const c = d.cards || {}
  const det = d.details || {}
  const owner = d.owner || {}
  const beds = num(c.beds_total) ? Math.round((num(c.beds_filled) / num(c.beds_total)) * 100) : 0
  const rentPct = num(c.rent_expected) ? Math.round((num(c.rent_collected) / num(c.rent_expected)) * 100) : 0
  const min = num(det.rent_per_bed_min)
  const max = num(det.rent_per_bed_max)
  const food = det.food_preference ? titleCase(det.food_preference) : Number(det.meals_enabled) ? 'Meals included' : null
  const partners = det.service_partners || []
  const amenities = det.amenities || []

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card value={`${fmt(c.beds_filled)}/${fmt(c.beds_total)}`} label={`Beds filled · ${beds}%`} />
        <Card value={inr(c.rent_collected)} label={`Rent collected ${monLabel(c.rent_month)} · ${rentPct}% of ${inr(c.rent_expected)}`} />
        <Card value={fmt(c.tenants_overdue)} label="Tenants overdue" tone={num(c.tenants_overdue) ? 'text-red-400' : 'text-white'} />
        <Card
          value={num(c.reviews_published) ? `${fmt(c.reviews_published)}${num(c.rating) ? ` · ★ ${num(c.rating).toFixed(1)}` : ''}` : '0'}
          label="Published reviews"
        />
      </div>

      <section className="card p-5">
        <h3 className="font-display text-base font-bold text-white">Details</h3>
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
          <Field label="Address" wide>{det.address || <Muted>Not added</Muted>}</Field>
          <Field label="Type">{det.pg_type || d.pg?.pg_type || <Muted>—</Muted>}</Field>
          <Field label="Food">{food || <Muted>Not set</Muted>}</Field>
          <Field label="Rent per bed">{min || max ? (min === max || !max ? inr(min || max) : `${inr(min)} – ${inr(max)}`) : <Muted>No rooms yet</Muted>}</Field>
          <Field label="Listed on">{longDate(det.listed_on) || <Muted>—</Muted>}</Field>
          <Field label="Search views (30 days)">{fmt(det.search_views)}</Field>
          <Field label="Enquiries (30 days)">{fmt(det.enquiries_30d)}</Field>
          <Field label="Owner last active">{timeAgo(det.owner_last_login) || <Muted>Never</Muted>}</Field>
          <Field label="Service partners">
            {partners.length ? (
              <div className="flex flex-wrap gap-x-2">
                {partners.map((p, i) => (
                  <Link key={p.partner_id} to={`/partners?q=${encodeURIComponent(p.business_name || '')}`} className="hover:text-lime hover:underline">
                    {p.business_name || `#${p.partner_id}`}{i < partners.length - 1 ? ',' : ''}
                  </Link>
                ))}
              </div>
            ) : (
              <Muted>None connected</Muted>
            )}
          </Field>
          <div className="col-span-2">
            <div className="text-xs font-semibold text-zinc-400">Amenities</div>
            {amenities.length ? (
              <div className="mt-1.5 flex flex-wrap gap-2">
                {amenities.map((a) => <span key={a} className="rounded-md border border-line bg-white/[0.03] px-2.5 py-1 text-[0.8125rem] text-zinc-100">{a}</span>)}
              </div>
            ) : (
              <div className="mt-0.5 text-sm text-zinc-500">None added</div>
            )}
          </div>
        </div>
      </section>

      {(owner.name || owner.phone) && (
        <section className="card flex items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lime-deep/70 text-xs font-bold text-lime ring-1 ring-lime/25">
              {(owner.name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="truncate font-bold text-white">{owner.name || 'Owner'}</div>
              <div className="font-mono text-xs text-zinc-400">{[prettyPhone(owner.phone), owner.email].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          <Link to={owner.owner_id ? `/owners?open=${owner.owner_id}` : `/owners?q=${encodeURIComponent(owner.phone || owner.name || '')}`} className="btn-ghost shrink-0">Open owner</Link>
        </section>
      )}
    </div>
  )
}

export function Lightbox({ photos, start, onClose }) {
  const [i, setI] = useState(start)
  const [zoom, setZoom] = useState(1)
  const [rot, setRot] = useState(0)
  const p = photos[i]
  const go = (d) => {
    setI((x) => (x + d + photos.length) % photos.length)
    setZoom(1)
    setRot(0)
  }
  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  })
  const btn = 'grid h-8 w-9 place-items-center rounded-md border border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10 disabled:opacity-40'
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black/95">
      <div className="flex items-center justify-between px-5 py-4">
        <div className="text-sm font-bold text-white">{photoLabel(p)} · {i + 1}/{photos.length}</div>
        <div className="flex gap-1.5">
          <button className={btn} onClick={() => go(-1)} disabled={photos.length < 2} aria-label="Previous">‹</button>
          <button className={btn} onClick={() => go(1)} disabled={photos.length < 2} aria-label="Next">›</button>
          <button className={btn} onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} aria-label="Zoom out">−</button>
          <button className={btn} onClick={() => setZoom((z) => Math.min(3, z + 0.25))} aria-label="Zoom in">+</button>
          <button className={btn} onClick={() => setRot((r) => (r + 90) % 360)} aria-label="Rotate">⟳</button>
          <a className={btn} href={p.url} target="_blank" rel="noreferrer" aria-label="Open original"><Icon name="link" className="h-4 w-4" /></a>
          <button className={btn} onClick={onClose} aria-label="Close"><Icon name="x" className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center overflow-auto p-6">
        <img key={p.url} src={p.url} alt={photoLabel(p)} className="max-h-full max-w-full rounded-xl transition-transform" style={{ transform: `scale(${zoom}) rotate(${rot}deg)` }} />
      </div>
    </div>
  )
}

function Photos({ photos }) {
  const [open, setOpen] = useState(null)
  const [broken, setBroken] = useState({})
  if (!photos.length) return <div className="card p-6 text-sm text-zinc-400">The owner has not uploaded any photos yet.</div>
  return (
    <div>
      <p className="mb-3 text-[0.8125rem] text-zinc-400">Tap a photo to zoom and rotate. Owners upload these from the owner app.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((p, i) => (
          <button key={p.url + i} onClick={() => setOpen(i)} className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-white/[0.03]">
            {broken[i] ? (
              <span className="grid h-full place-items-center text-xs text-zinc-500">Image could not load</span>
            ) : (
              <img src={p.url} alt={photoLabel(p)} loading="lazy" onError={() => setBroken((b) => ({ ...b, [i]: true }))} className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
            )}
            <span className="absolute bottom-2 left-2 rounded-md bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">{photoLabel(p)}</span>
          </button>
        ))}
      </div>
      {open !== null && <Lightbox photos={photos} start={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Rooms({ rooms }) {
  const [floor, setFloor] = useState('all')
  const floors = [...new Set(rooms.map((r) => r.floor_number).filter((f) => f != null))].sort((a, b) => a - b)
  const shown = floor === 'all' ? rooms : rooms.filter((r) => String(r.floor_number) === floor)
  if (!rooms.length) return <div className="card p-6 text-sm text-zinc-400">No rooms added yet.</div>
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[0.8125rem] text-zinc-400">
          Tap a bed to open the tenant. <span className="text-lime">Green paid</span>, <span className="text-amber-300">amber due</span>, <span className="text-red-300">red overdue</span>.
        </p>
        <div className="flex gap-2">
          {floors.length > 1 && (
            <select value={floor} onChange={(e) => setFloor(e.target.value)} className="select">
              <option value="all">All floors</option>
              {floors.map((f) => <option key={f} value={String(f)}>Floor {f}</option>)}
            </select>
          )}
          <button disabled title={NOT_CONNECTED} className="btn-ghost disabled:cursor-not-allowed disabled:opacity-50"><Icon name="upload" className="h-3.5 w-3.5" />Import tenants</button>
          <button disabled title={NOT_CONNECTED} className="rounded-lg bg-lime px-3 py-1.5 text-xs font-bold text-[#04140a] disabled:cursor-not-allowed disabled:opacity-50">Add room</button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((r) => (
          <div key={r.room_id} className="card p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-display text-base font-bold text-white">{r.room_number}</div>
                <div className="text-xs text-zinc-400">
                  {fmt(r.capacity)} sharing · {inr(r.rent_per_bed)}/bed{Number(r.attached_bath) ? ' · attached bath' : ''}
                </div>
              </div>
              <span className="text-xs font-semibold tabular-nums text-zinc-400">{fmt(r.beds_filled)}/{fmt(r.capacity)}</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(r.beds || []).map((b) => {
                const t = b.tenant
                if (!t)
                  return (
                    <div key={b.bed_number} className="rounded-lg border border-dashed border-line px-2.5 py-1.5">
                      <div className="text-[0.6875rem] text-zinc-500">B{b.bed_number}</div>
                      <div className="text-[0.8125rem] text-zinc-500">Vacant</div>
                    </div>
                  )
                const [label, , cls] = rentInfo(t.rent_status)
                return (
                  <Link
                    key={b.bed_number}
                    to={t.booking_id ? `/tenants?open=${t.booking_id}` : `/tenants?q=${encodeURIComponent(t.name || '')}`}
                    title={`${t.name} · ${label}${t.booking_type === 'day' ? ' · daily stay' : ''}`}
                    className={`block rounded-lg border px-2.5 py-1.5 transition hover:brightness-125 ${cls}`}
                  >
                    <div className="flex items-center justify-between text-[0.6875rem] opacity-70">
                      <span>B{b.bed_number}</span>
                      {t.booking_type === 'day' && <span>Daily</span>}
                    </div>
                    <div className="truncate text-[0.8125rem] font-semibold">{t.name || 'Tenant'}</div>
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Tenants({ tenants }) {
  const [rent, setRent] = useState('all')
  const shown = rent === 'all' ? tenants : tenants.filter((t) => String(t.rent_status).toLowerCase() === rent)
  if (!tenants.length) return <div className="card p-6 text-sm text-zinc-400">No tenants staying here right now.</div>
  return (
    <div>
      <div className="mb-3 flex justify-end">
        <select value={rent} onChange={(e) => setRent(e.target.value)} className="select">
          <option value="all">Any rent status</option>
          <option value="overdue">Overdue</option>
          <option value="due">Due</option>
          <option value="paid">Paid</option>
        </select>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-sm">
          <thead className="bg-black/20">
            <tr className="border-b border-line">
              <th className="th">Tenant</th>
              <th className="th">Bed</th>
              <th className="th text-right">Rent</th>
              <th className="th">Rent status</th>
              <th className="th">ID</th>
              <th className="th">Since</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((t) => {
              const [rl, rt] = rentInfo(t.rent_status)
              const [il, it] = idInfo(t.id_status, t.id_decision)
              return (
                <tr key={t.booking_id || t.user_id} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
                  <td className="td">
                    <Link to={t.booking_id ? `/tenants?open=${t.booking_id}` : `/tenants?q=${encodeURIComponent(t.phone || t.name || '')}`} className="font-bold text-white hover:text-lime">{t.name || 'Tenant'}</Link>
                    <div className="mt-0.5 font-mono text-xs text-zinc-400">{prettyPhone(t.phone)}</div>
                  </td>
                  <td className="td whitespace-nowrap text-zinc-100">
                    {t.room_number} · B{t.bed_number}
                    {t.booking_type === 'day' && <div className="text-xs text-zinc-500">Daily stay</div>}
                  </td>
                  <td className="td text-right tabular-nums text-zinc-100">{num(t.rent_per_month) ? inr(t.rent_per_month) : <Muted>—</Muted>}</td>
                  <td className="td"><Pill tone={rt}>{rl}</Pill></td>
                  <td className="td"><Pill tone={it}>{il}</Pill></td>
                  <td className="td whitespace-nowrap text-zinc-300">{shortDate(t.start_date) || '—'}</td>
                </tr>
              )
            })}
            {!shown.length && <tr><td colSpan={6} className="td py-8 text-center text-zinc-400">No tenants with this rent status.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Subscription({ d }) {
  const s = d.subscription || {}
  const info = subscriptionInfo(s)
  const owner = d.owner || {}
  const ap = d.autopay || {}
  const status = String(s.status || 'none').toLowerCase()
  const payments = d.payments || []
  const autopay = ap.method
    ? ap.method === 'upi'
      ? <>UPI AutoPay{ap.vpa && <> · <span className="font-mono text-sm">{ap.vpa}</span></>}</>
      : <>{titleCase(ap.card_network || ap.method)}{ap.card_last4 && ` ····${ap.card_last4}`}</>
    : <Muted>Not set up</Muted>

  const banner =
    info.label === 'Paying'
      ? { cls: 'border-lime/25 bg-lime/10 text-lime', text: `Paying.${s.next_charge_date ? ` Next autopay of ${money(s.next_charge_amount || s.recurring_total)} on ${longDate(s.next_charge_date)}.` : ''}` }
      : info.label === 'Free trial'
        ? { cls: 'border-sky-500/30 bg-sky-500/10 text-sky-300', text: `On free trial${s.trial_until_date ? ` until ${longDate(s.trial_until_date)}` : ''}.` }
        : info.label === 'Payment failed'
          ? { cls: 'border-red-500/30 bg-red-500/10 text-red-300', text: 'The last autopay failed. The owner needs to update their payment method.' }
          : status === 'expired'
            ? { cls: 'border-amber-500/30 bg-amber-500/10 text-amber-300', text: `Expired${s.end_date ? ` on ${longDate(s.end_date)}` : ''}. The owner has not renewed.` }
            : status === 'none'
              ? { cls: 'border-line bg-white/[0.03] text-zinc-300', text: 'This PG has no subscription.' }
              : { cls: 'border-line bg-white/[0.03] text-zinc-300', text: `${info.label}.` }

  const price = num(s.plan_amount || s.recurring_amount)
  const gst = num(s.plan_gst ?? s.recurring_gst)
  const total = num(s.recurring_total) || price + gst
  const off = 'disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="space-y-4">
      <div className={`rounded-[10px] border px-4 py-3 text-sm ${banner.cls}`}>{banner.text}</div>

      <section className="card p-5">
        <h3 className="font-display text-base font-bold text-white">Owner plan</h3>
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
          <Field label="PG">{d.pg?.name}</Field>
          <Field label="Owner">{owner.name || <Muted>—</Muted>}{owner.phone && <span className="font-mono text-sm font-normal text-zinc-300"> · {prettyPhone(owner.phone)}</span>}</Field>
          <Field label="Plan">{s.plan_name || <Muted>Not set</Muted>}</Field>
          <Field label="Price">{price ? `${money(price)}/mo + GST = ${money(total)}` : <Muted>—</Muted>}</Field>
          <Field label="Started">{longDate(s.activated_at || s.start_date) || <Muted>—</Muted>}</Field>
          <Field label={status === 'expired' ? 'Ended' : 'Current period ends'}>{longDate(s.end_date) || <Muted>—</Muted>}</Field>
          <Field label="Trial end">{longDate(s.trial_until_date) || <Muted>No trial</Muted>}</Field>
          <Field label="Next charge">{s.next_charge_date ? `${money(s.next_charge_amount)} on ${longDate(s.next_charge_date)}` : <Muted>None scheduled</Muted>}</Field>
          <Field label="Autopay">{autopay}</Field>
          <Field label="Paid to date">{money(d.paid_to_date)}</Field>
        </div>
        <div className="mt-5 flex flex-wrap gap-2" title={NOT_CONNECTED}>
          <button disabled className={`btn-ghost ${off}`}>Give 1 free month</button>
          <button disabled className={`btn-ghost ${off}`}>Set discount</button>
          <button disabled className={`btn-ghost !border-amber-500/30 !text-amber-300 ${off}`}>Cancel at period end</button>
          <button disabled className={`btn-ghost !border-red-500/30 !text-red-300 ${off}`}>Cancel now</button>
        </div>
      </section>

      <section className="card p-5">
        <h3 className="font-display text-base font-bold text-white">Payments</h3>
        {payments.length ? (
          <div className="mt-3 overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="bg-black/20">
                <tr className="border-b border-line">
                  <th className="th">Date</th>
                  <th className="th">Invoice</th>
                  <th className="th">Type</th>
                  <th className="th text-right">Amount</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.payment_id} className="border-b border-line last:border-0">
                    <td className="td whitespace-nowrap">{longDate(p.payment_date) || '—'}</td>
                    <td className="td">
                      <div className="font-mono text-xs text-zinc-100">{p.razorpay_invoice_id || `#${p.payment_id}`}</div>
                      {p.transaction_id && <div className="font-mono text-[0.6875rem] text-zinc-500">{p.transaction_id}</div>}
                    </td>
                    <td className="td">{titleCase(p.payment_type || '')}{p.payment_method && <div className="text-xs text-zinc-400">{p.payment_method}</div>}</td>
                    <td className="td text-right font-semibold tabular-nums text-white">{money(p.amount)}</td>
                    <td className="td"><Pill tone={/complete|success|paid/i.test(p.payment_status) ? 'green' : /fail/i.test(p.payment_status) ? 'red' : 'amber'}>{p.payment_status || '—'}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 text-sm text-zinc-400">No payments yet.</p>
        )}
      </section>
    </div>
  )
}

const EVENT = {
  tenant_joined: { label: 'Tenant joined', dot: 'bg-lime' },
  tenant_left: { label: 'Tenant left', dot: 'bg-zinc-500' },
  booking_cancelled: { label: 'Booking cancelled', dot: 'bg-red-400' },
  review_posted: { label: 'Review posted', dot: 'bg-yellow-400' },
  ticket_raised: { label: 'Ticket raised', dot: 'bg-orange-400' },
}

function eventText(e) {
  switch (e.type) {
    case 'tenant_joined':
      return <><b className="text-white">{e.name}</b> moved in{e.booking_id && <span className="text-zinc-500"> · booking #{e.booking_id}</span>}</>
    case 'tenant_left':
      return <><b className="text-white">{e.name}</b> moved out{e.booking_id && <span className="text-zinc-500"> · booking #{e.booking_id}</span>}</>
    case 'booking_cancelled':
      return <><b className="text-white">{e.name}</b> cancelled a booking{e.booking_id && <span className="text-zinc-500"> · #{e.booking_id}</span>}</>
    case 'review_posted':
      return <><b className="text-white">{e.name}</b> posted a <span className="text-yellow-400">{'★'.repeat(num(e.rating))}</span> review</>
    case 'ticket_raised':
      return <>Ticket <Link to={`/support?ticket=${e.ticket_id}&tab=all`} className="font-bold text-white hover:text-lime">TKT-{e.ticket_id}</Link>: {e.subject}{e.priority && <span className="text-zinc-500"> · {e.priority}</span>}</>
    default:
      return <>{titleCase(e.type)}{e.name && <> · <b className="text-white">{e.name}</b></>}</>
  }
}

function Activity({ events }) {
  const [type, setType] = useState('all')
  const types = [...new Set(events.map((e) => e.type))]
  const shown = type === 'all' ? events : events.filter((e) => e.type === type)
  if (!events.length) return <div className="card p-6 text-sm text-zinc-400">No activity yet.</div>
  return (
    <div>
      {types.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {['all', ...types].map((t) => (
            <button key={t} onClick={() => setType(t)} className={`rounded-full px-3 py-1 text-xs font-semibold transition ${type === t ? 'bg-white text-black' : 'bg-white/[0.06] text-zinc-300 hover:bg-white/10'}`}>
              {t === 'all' ? `All (${events.length})` : `${EVENT[t]?.label || titleCase(t)} (${events.filter((e) => e.type === t).length})`}
            </button>
          ))}
        </div>
      )}
      <div className="card divide-y divide-line">
        {shown.map((e, i) => (
          <div key={i} className="flex items-start gap-3 px-4 py-3 text-sm">
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${EVENT[e.type]?.dot || 'bg-zinc-500'}`} />
            <div className="min-w-0 flex-1 text-zinc-300">{eventText(e)}</div>
            <span className="shrink-0 whitespace-nowrap text-xs text-zinc-500" title={longDate(e.at) || ''}>{timeAgo(e.at)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// Owner edits to this PG's prices and rooms. Loaded only when the tab is opened.
function PriceChanges({ id }) {
  const { data, loading, error, reload } = useApiList(PG_CHANGES_PATH, { property_id: id, limit: 100 }, '/pgs')
  const rows = useMemo(() => (data?.changes || []).filter((c) => String(c.property_id) === String(id)).map(toChange), [data, id])
  const total = data?.pagination?.total
  if (error) return <ErrorBar message={error} onRetry={reload} Icon={Icon} />
  if (loading && !data) return <div className="card h-48 animate-pulse bg-white/[0.03]" />
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3 text-sm text-zinc-400">
        <span>Price and room edits the owner made{total != null && ` · ${fmt(total)} in all`}</span>
        <Link to={`/audit?view=pg&pg=${id}`} className="font-semibold text-zinc-200 hover:text-lime">Open in audit log →</Link>
      </div>
      <ChangeList rows={rows} />
    </div>
  )
}

const TABS = [
  ['overview', 'Overview'],
  ['photos', 'Photos'],
  ['rooms', 'Rooms & beds'],
  ['tenants', 'Tenants'],
  ['subscription', 'Subscription'],
  ['changes', 'Price changes'],
  ['activity', 'Activity'],
]

// Side panel for one PG. Opened from the PGs list with ?open=<property_id>.
export default function PgDetail({ id, month, onClose }) {
  const { data, loading, error, reload } = useApiList(PATH, { property_id: id, month }, '/pgs')
  const [tab, setTab] = useState('overview')
  useEffect(() => setTab('overview'), [id])

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const fresh = data && String(data.pg?.property_id) === String(id)
  const d = fresh ? data : null
  const pg = d?.pg || {}
  const counts = d?.tab_counts || {}
  const sub = subscriptionInfo(d?.subscription || { status: pg.subscription_status })
  const [listLabel, listTone] = LISTING[String(pg.listing || '').toLowerCase()] || [titleCase(pg.listing || ''), 'gray']
  const tenants = useMemo(() => d?.tenants || [], [d])
  const off = 'btn-ghost disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="flex h-full w-full max-w-[920px] flex-col border-l border-line bg-panel">
        <div className="border-b border-line px-6 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-zinc-400">PG · #{id}{pg.city && ` · ${pg.city}`}</div>
              <h2 className="mt-1 flex items-center gap-2 font-display text-2xl font-bold text-white">
                <span className="truncate">{pg.name || (loading ? 'Loading…' : `PG #${id}`)}</span>
                {Number(pg.is_verified) === 1 && (
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-lime" title="Verified">
                    <Icon name="check" className="h-3 w-3 text-[#04140a]" strokeWidth={3.5} />
                  </span>
                )}
              </h2>
            </div>
            <button onClick={onClose} className="mt-1 text-zinc-400 hover:text-white" aria-label="Close"><Icon name="x" className="h-5 w-5" /></button>
          </div>
          {d && (
            <>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {listLabel && <Pill tone={listTone}>{listLabel}</Pill>}
                <Pill tone={sub.tone}>{sub.label}</Pill>
                {pg.pg_type && <Pill tone="blue">{pg.pg_type}</Pill>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2" title={NOT_CONNECTED}>
                <button disabled className={off}>Edit details</button>
                <button disabled className={off}>{listLabel === 'Live' ? 'Unlist' : 'Make live'}</button>
                <button disabled className={`${off} !border-red-500/30 !text-red-300`}>Suspend</button>
                <button disabled className={off}>{Number(pg.is_verified) === 1 ? 'Remove verified badge' : 'Give verified badge'}</button>
                <button disabled className={off}>Support session</button>
              </div>
            </>
          )}
          <div className="mt-4 flex gap-1 overflow-x-auto">
            {TABS.map(([k, label]) => {
              const n = k === 'photos' ? counts.photos : k === 'rooms' ? counts.rooms : k === 'tenants' ? counts.tenants : null
              return (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-bold transition ${tab === k ? 'border-lime text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
                >
                  {label}
                  {n != null && <span className={`rounded-full px-1.5 py-px text-[0.6563rem] font-bold tabular-nums ${tab === k ? 'bg-white/10 text-zinc-100' : 'bg-white/5 text-zinc-400'}`}>{fmt(n)}</span>}
                </button>
              )
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <ErrorBar message={error} onRetry={reload} Icon={Icon} />
          {!d ? (
            !error && (
              <div className="space-y-3">
                <div className="grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-20 animate-pulse bg-white/[0.03]" />)}</div>
                <div className="card h-64 animate-pulse bg-white/[0.03]" />
              </div>
            )
          ) : tab === 'overview' ? (
            <Overview d={d} />
          ) : tab === 'photos' ? (
            <Photos photos={d.photos || []} />
          ) : tab === 'rooms' ? (
            <Rooms rooms={d.rooms || []} />
          ) : tab === 'tenants' ? (
            <Tenants tenants={tenants} />
          ) : tab === 'subscription' ? (
            <Subscription d={d} />
          ) : tab === 'changes' ? (
            <PriceChanges id={id} />
          ) : (
            <Activity events={d.events || []} />
          )}
        </div>
      </aside>
    </div>
  )
}
