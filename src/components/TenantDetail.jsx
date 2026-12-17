import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from './Icon.jsx'
import { Lightbox } from './PgDetail.jsx'
import { Pill } from './ui.jsx'
import { ErrorBar, parseDate, prettyPhone, timeAgo, titleCase, useApiList } from './list.jsx'

const PATH = '/tenants/tenant_detail.php'
const NOT_CONNECTED = 'Not connected yet: this action needs its API'

const num = (v) => Number(v) || 0
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const money = (n) => {
  const v = Math.round(num(n) * 100) / 100
  return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
}
const dayMon = (s) => {
  const d = parseDate(s)
  return d ? `${d.getDate()} ${MON[d.getMonth()]}` : null
}
const longDate = (s) => {
  const d = parseDate(s)
  return d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : null
}
const ymLong = (ym) => {
  const [y, m] = String(ym || '').split('-')
  return MONTHS[Number(m) - 1] ? `${MONTHS[Number(m) - 1]} ${y}` : ym || '—'
}
const ymShort = (ym) => MON[Number(String(ym || '').split('-')[1]) - 1] || ''
const ordinal = (n) => `${n}${[, 'st', 'nd', 'rd'][(n % 100 >> 3) ^ 1 && n % 10] || 'th'}`

const RENT = {
  paid: ['Paid', 'green'],
  partial: ['Part paid', 'amber'],
  part_paid: ['Part paid', 'amber'],
  due: ['Due', 'gray'],
  overdue: ['Overdue', 'red'],
  waived: ['Waived', 'blue'],
  not_due: ['Not due yet', 'gray'],
}
const rentPill = (s, dueDate) => {
  const key = String(s || '').toLowerCase()
  if (key === 'due' && dueDate) return [`Due ${dayMon(dueDate)}`, 'gray']
  return RENT[key] || [titleCase(key || 'Not due yet'), 'gray']
}
const ID = {
  verified: ['ID verified', 'green'],
  approved: ['ID verified', 'green'],
  pending: ['ID waiting for check', 'amber'],
  uploaded: ['ID waiting for check', 'amber'],
  rejected: ['ID rejected', 'red'],
  not_uploaded: ['ID not submitted', 'gray'],
}
const idPill = (status, decision) => ID[String(decision || status || '').toLowerCase()] || [titleCase(status || 'ID not submitted'), 'gray']
const DOC = { aadhaar_front: 'Aadhaar front', aadhaar_back: 'Aadhaar back', id_front: 'ID front', id_back: 'ID back', kyc_photo: 'Photo', aadhaar_image: 'Aadhaar' }
const docLabel = (t) => DOC[t] || titleCase(t || 'Document')

function Card({ value, label, tone = 'text-white' }) {
  return (
    <div className="card min-w-0 p-3.5">
      <div className={`font-display text-xl font-bold tabular-nums ${tone}`}>{value}</div>
      <div className="mt-1 text-xs leading-snug text-zinc-400">{label}</div>
    </div>
  )
}
function Field({ label, children }) {
  return (
    <div>
      <div className="text-xs font-semibold text-zinc-400">{label}</div>
      <div className="mt-0.5 text-[0.9375rem] font-semibold text-white">{children}</div>
    </div>
  )
}
const Muted = ({ children }) => <span className="font-normal text-zinc-500">{children}</span>
const Section = ({ title, children }) => (
  <section className="card p-5">
    <h3 className="font-display text-base font-bold text-white">{title}</h3>
    {children}
  </section>
)

function payRef(r) {
  const method = r.payment_method ? (/upi/i.test(r.payment_method) ? 'UPI' : titleCase(String(r.payment_method).toLowerCase())) : null
  const ref = r.utr_number || (r.transaction_id && !/^CASH_/i.test(r.transaction_id) ? r.transaction_id : null)
  if (!method && !ref) return <Muted>—</Muted>
  return <>{method}{ref && <span className="ml-1 font-mono text-xs text-zinc-400">{ref}</span>}</>
}

function activityText(a) {
  switch (a.type) {
    case 'payment_received':
      return <>Paid <b className="text-white">{money(a.amount)}</b>{a.payment_type && ` · ${/rent_cycle/.test(a.payment_type) ? 'monthly rent' : titleCase(a.payment_type)}`}{a.payment_method && ` · ${a.payment_method}`}</>
    case 'booking_requested':
      return 'Booking requested'
    case 'tenant_joined':
      return 'Moved in'
    case 'tenant_left':
      return 'Moved out'
    case 'notice_given':
      return 'Gave notice'
    default:
      return titleCase(a.type)
  }
}
const ACT_DOT = { payment_received: 'bg-lime', tenant_joined: 'bg-sky-400', booking_requested: 'bg-zinc-400', tenant_left: 'bg-zinc-500', notice_given: 'bg-amber-400' }

// Side panel for one tenant (one booking). Opened from the Tenants list with ?open=<booking_id>.
export default function TenantDetail({ bookingId, onClose }) {
  const { data, loading, error, reload } = useApiList(PATH, { booking_id: bookingId }, '/tenants')
  const [viewer, setViewer] = useState(null)

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && viewer === null && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose, viewer])

  const d = data && String(data.tenant?.booking_id) === String(bookingId) ? data : null
  const t = d?.tenant || {}
  const c = d?.cards || {}
  const stay = d?.stay || {}
  const idc = d?.id_check || {}
  const contact = d?.contact || {}
  const history = d?.rent_history || []
  const activity = d?.activity || []
  const current = history.find((h) => h.month === c.rent_month) || history[0]
  const [rentLabel, rentTone] = rentPill(t.rent_status, current?.due_date)
  const [idLabel, idTone] = idPill(idc.status || t.id_status, idc.decision || t.id_decision)
  const docs = (idc.documents || []).filter((x) => x?.url).map((x) => ({ url: x.url, name: docLabel(x.type) }))
  const depositPending = Math.max(0, num(c.deposit_amount) - num(c.deposit_paid))
  const off = 'btn-ghost disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="flex h-full w-full max-w-[760px] flex-col border-l border-line bg-panel">
        <div className="border-b border-line px-6 py-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-zinc-400">Tenant · Booking #{bookingId}</div>
              <h2 className="mt-1 truncate font-display text-2xl font-bold text-white">{t.name || (loading ? 'Loading…' : 'Tenant')}</h2>
            </div>
            <button onClick={onClose} className="mt-1 text-zinc-400 hover:text-white" aria-label="Close"><Icon name="x" className="h-5 w-5" /></button>
          </div>
          {d && (
            <>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Pill tone={rentTone}>{rentLabel}</Pill>
                <Pill tone={idTone}>{idLabel}</Pill>
                {t.booking_status && !/^active$/i.test(t.booking_status) && <Pill tone="amber">{t.booking_status}</Pill>}
                {t.booking_type === 'day' && <Pill tone="blue">Daily stay</Pill>}
                {stay.notice_given_date && <Pill tone="amber">On notice</Pill>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2" title={NOT_CONNECTED}>
                <button disabled className={off}>Edit details</button>
                <button disabled className="rounded-lg bg-lime px-3 py-1.5 text-xs font-bold text-[#04140a] disabled:cursor-not-allowed disabled:opacity-50">Record payment</button>
                <button disabled className={off}>Send rent reminder</button>
                <button disabled className={off}>Move bed</button>
                <button disabled className={off}>Put on notice</button>
                <button disabled className={`${off} !border-red-500/30 !text-red-300`}>Mark moved out</button>
              </div>
            </>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
          <ErrorBar message={error} onRetry={reload} Icon={Icon} />
          {!d ? (
            !error && (
              <>
                <div className="grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-20 animate-pulse bg-white/[0.03]" />)}</div>
                <div className="card h-64 animate-pulse bg-white/[0.03]" />
              </>
            )
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Card value={money(c.rent_per_month)} label={`Monthly rent${num(c.due_day) ? ` · due on the ${ordinal(num(c.due_day))}` : ''}`} />
                <Card value={money(c.still_due)} label={`Still due in ${ymShort(c.rent_month) || 'this month'}`} tone={num(c.still_due) ? (t.rent_status === 'overdue' ? 'text-red-400' : 'text-amber-300') : 'text-white'} />
                <Card value={money(c.deposit_paid)} label={depositPending ? `Deposit paid · ${money(depositPending)} pending` : `Deposit of ${money(c.deposit_amount)}`} tone={depositPending ? 'text-amber-300' : 'text-white'} />
                <Card value={num(c.days_stayed).toLocaleString('en-IN')} label="Days stayed" />
              </div>

              <Section title="Rent history">
                {history.length ? (
                  <div className="mt-3 overflow-x-auto rounded-lg border border-line">
                    <table className="w-full text-sm">
                      <thead className="bg-black/20">
                        <tr className="border-b border-line">
                          <th className="th">Month</th>
                          <th className="th text-right">Due</th>
                          <th className="th text-right">Paid</th>
                          <th className="th">Paid on</th>
                          <th className="th">Mode & reference</th>
                          <th className="th">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {history.map((h) => {
                          const [l, tone] = rentPill(h.status, h.due_date)
                          return (
                            <tr key={h.month} className="border-b border-line last:border-0">
                              <td className="td">
                                <div className="font-bold text-white">{ymLong(h.month)}</div>
                                {h.due_date && <div className="text-xs text-zinc-500">Due {dayMon(h.due_date)}</div>}
                              </td>
                              <td className="td text-right tabular-nums">{money(h.rent)}</td>
                              <td className="td text-right tabular-nums">
                                <span className={num(h.paid) ? 'text-white' : 'text-zinc-500'}>{money(h.paid)}</span>
                                {num(h.waived) > 0 && <div className="text-xs text-sky-300">{money(h.waived)} waived</div>}
                              </td>
                              <td className="td whitespace-nowrap">{dayMon(h.paid_on) || <Muted>—</Muted>}</td>
                              <td className="td">{payRef(h)}</td>
                              <td className="td"><Pill tone={tone}>{l}</Pill></td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-zinc-400">No rent records yet.</p>
                )}
              </Section>

              <Section title="Stay">
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
                  <Field label="PG">
                    {stay.property_id ? (
                      <Link to={`/pgs?open=${stay.property_id}`} className="hover:text-lime">{stay.pg_name || `PG #${stay.property_id}`} →</Link>
                    ) : (
                      stay.pg_name || <Muted>—</Muted>
                    )}
                    {stay.city && <div className="text-xs font-normal text-zinc-400">{stay.city}</div>}
                  </Field>
                  <Field label="Room & bed">{stay.room_number ? `Room ${stay.room_number}${stay.bed_number ? ` · B${stay.bed_number}` : ''}` : <Muted>—</Muted>}</Field>
                  <Field label="Joined">{longDate(stay.start_date) || <Muted>—</Muted>}</Field>
                  <Field label="Food">{stay.food_preference ? titleCase(stay.food_preference) : <Muted>Not set</Muted>}</Field>
                  {(stay.notice_given_date || stay.expected_checkout_date) && (
                    <>
                      <Field label="Notice given">{longDate(stay.notice_given_date) || <Muted>—</Muted>}</Field>
                      <Field label="Leaving on">{longDate(stay.expected_checkout_date) || <Muted>—</Muted>}</Field>
                    </>
                  )}
                  <Field label="Owner">
                    {stay.owner_name || <Muted>—</Muted>}
                    {stay.owner_phone && (
                      <Link to={stay.owner_id ? `/owners?open=${stay.owner_id}` : `/owners?q=${stay.owner_phone}`} className="font-mono text-sm font-normal text-zinc-300 hover:text-lime"> · {prettyPhone(stay.owner_phone)}</Link>
                    )}
                  </Field>
                </div>
              </Section>

              <Section title="ID verification">
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
                  <Field label="ID document">
                    <span className="flex flex-wrap items-center gap-2">
                      {idc.id_last4 ? <span className="font-mono">••••{idc.id_last4}</span> : null}
                      {idc.id_type && <span className="text-sm font-normal text-zinc-300">{titleCase(idc.id_type)}</span>}
                      <Pill tone={idTone}>{idLabel.replace(/^ID /, '')}</Pill>
                    </span>
                  </Field>
                  <Field label="Checked by">{idc.kyc_provider ? titleCase(String(idc.kyc_provider).toLowerCase()) : <Muted>{docs.length ? 'Manual check' : '—'}</Muted>}</Field>
                </div>
                {docs.length > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-3">
                    {docs.map((doc, i) => (
                      <button key={doc.url} onClick={() => setViewer(i)} className="relative h-28 w-40 overflow-hidden rounded-lg border border-line bg-white/90 transition hover:ring-2 hover:ring-lime/50">
                        <img src={doc.url} alt={doc.name} loading="lazy" className="h-full w-full object-cover" />
                        <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-white">{doc.name}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-zinc-500">No ID documents uploaded yet.</p>
                )}
              </Section>

              <Section title="Contact">
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
                  <Field label="Phone">{contact.phone ? <span className="font-mono">{prettyPhone(contact.phone)}</span> : <Muted>—</Muted>}</Field>
                  <Field label="College or company">{contact.college_or_office || <Muted>Not given</Muted>}</Field>
                  {(contact.occupation || contact.profession) && <Field label="Occupation">{titleCase(contact.occupation || contact.profession)}</Field>}
                  <Field label="Emergency contact">
                    {contact.emergency_contact_name ? `${contact.emergency_contact_name}${contact.emergency_relation ? ` (${titleCase(contact.emergency_relation)})` : ''}` : <Muted>Not given</Muted>}
                  </Field>
                  <Field label="Emergency phone">{contact.emergency_contact ? <span className="font-mono">{prettyPhone(String(contact.emergency_contact))}</span> : <Muted>—</Muted>}</Field>
                </div>
              </Section>

              <Section title="Activity">
                {activity.length ? (
                  <div className="mt-3 divide-y divide-line">
                    {activity.map((a, i) => (
                      <div key={i} className="flex items-start gap-3 py-2.5 text-sm">
                        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ACT_DOT[a.type] || 'bg-zinc-500'}`} />
                        <div className="min-w-0 flex-1 text-zinc-300">{activityText(a)}</div>
                        <span className="shrink-0 whitespace-nowrap text-xs text-zinc-500" title={longDate(a.at) || ''}>{timeAgo(a.at)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-zinc-500">No activity yet.</p>
                )}
              </Section>
            </>
          )}
        </div>
      </aside>
      {viewer !== null && <Lightbox photos={docs} start={viewer} onClose={() => setViewer(null)} />}
    </div>
  )
}
