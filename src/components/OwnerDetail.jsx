import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from './Icon.jsx'
import { Lightbox } from './PgDetail.jsx'
import { Pill } from './ui.jsx'
import { ErrorBar, parseDate, prettyPhone, subscriptionInfo, timeAgo, titleCase, useApiList } from './list.jsx'

const PATH = '/owners/owner_detail.php'
const NOT_CONNECTED = 'Not connected yet: this action needs its API'

const num = (v) => Number(v) || 0
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const longDate = (s) => {
  const d = parseDate(s)
  return d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : null
}

const ACCOUNT = { active: ['Active', 'green'], suspended: ['Suspended', 'red'], blocked: ['Blocked', 'red'], inactive: ['Inactive', 'gray'], deleted: ['Deleted', 'gray'] }
const KYC = { verified: ['KYC verified', 'green'], approved: ['KYC verified', 'green'], pending: ['KYC pending', 'amber'], rejected: ['KYC rejected', 'red'], not_started: ['KYC not started', 'gray'], none: ['KYC not started', 'gray'] }
const LISTING = { live: ['Live', 'green'], waiting_review: ['Waiting for review', 'amber'], pending: ['Waiting for review', 'amber'], inactive: ['Unlisted', 'gray'], unlisted: ['Unlisted', 'gray'], suspended: ['Suspended', 'red'] }
const look = (map, v) => map[String(v || '').toLowerCase()] || [titleCase(v || 'Unknown'), 'gray']
const ticketTone = (s) => (/new|open/i.test(s) ? 'red' : /progress|wait/i.test(s) ? 'amber' : /resolv|clos/i.test(s) ? 'green' : 'gray')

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
    <div className="min-w-0">
      <div className="text-xs font-semibold text-zinc-400">{label}</div>
      <div className="mt-0.5 break-words text-[0.9375rem] font-semibold text-white">{children}</div>
    </div>
  )
}
const Muted = ({ children }) => <span className="font-normal text-zinc-500">{children}</span>
const Section = ({ title, right, children }) => (
  <section className="card p-5">
    <div className="flex items-center justify-between gap-3">
      <h3 className="font-display text-base font-bold text-white">{title}</h3>
      {right}
    </div>
    {children}
  </section>
)

// Side panel for one owner. Opened with ?open=<owner_id> on the Owners page.
export default function OwnerDetail({ ownerId, onClose }) {
  const { data, loading, error, reload } = useApiList(PATH, { owner_id: ownerId }, '/owners')
  const [viewer, setViewer] = useState(null)

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && viewer === null && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose, viewer])

  const d = data && String(data.owner?.owner_id) === String(ownerId) ? data : null
  const o = d?.owner || {}
  const p = d?.profile || {}
  const payout = p.payout || {}
  const pgs = d?.pgs || []
  const tickets = d?.tickets || []
  const activity = d?.activity || []
  const docs = (d?.documents || []).filter((x) => x?.url).map((x) => ({ url: x.url, name: titleCase(x.type || x.name || 'Document') }))
  const [accLabel, accTone] = look(ACCOUNT, o.account_status)
  const [kycLabel, kycTone] = look(KYC, o.kyc_status)
  const sub = subscriptionInfo({ status: o.subscription_status })
  const bedsFilled = pgs.reduce((s, x) => s + num(x.beds_filled), 0)
  const bedsTotal = pgs.reduce((s, x) => s + num(x.beds_total), 0)
  const openTickets = tickets.filter((t) => !/resolv|clos/i.test(t.status)).length
  const off = 'btn-ghost disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="flex h-full w-full max-w-[760px] flex-col border-l border-line bg-panel">
        <div className="border-b border-line px-6 py-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-zinc-400">Owner · #{ownerId}{p.city && ` · ${p.city}`}</div>
              <h2 className="mt-1 truncate font-display text-2xl font-bold text-white">{o.name || (loading ? 'Loading…' : `Owner #${ownerId}`)}</h2>
            </div>
            <button onClick={onClose} className="mt-1 text-zinc-400 hover:text-white" aria-label="Close"><Icon name="x" className="h-5 w-5" /></button>
          </div>
          {d && (
            <>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Pill tone={accTone}>{accLabel}</Pill>
                <Pill tone={kycTone}>{kycLabel}</Pill>
                <Pill tone={sub.tone}>{sub.label}</Pill>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {p.phone && <a href={`tel:+91${p.phone}`} className="btn-ghost">Call</a>}
                <Link to={`/subscriptions?q=${encodeURIComponent(p.phone || o.name || '')}`} className="btn-ghost">Subscription</Link>
                <span className="contents" title={NOT_CONNECTED}>
                  <button disabled className={off}>Edit details</button>
                  <button disabled className={`${off} !border-red-500/30 !text-red-300`}>{/suspend/i.test(o.account_status) ? 'Reactivate' : 'Suspend'}</button>
                </span>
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
                <Card value={pgs.length} label={pgs.length === 1 ? 'PG' : 'PGs'} />
                <Card value={`${bedsFilled}/${bedsTotal}`} label={`Beds filled${bedsTotal ? ` · ${Math.round((bedsFilled / bedsTotal) * 100)}%` : ''}`} />
                <Card value={openTickets} label="Open tickets" tone={openTickets ? 'text-red-400' : 'text-white'} />
                <Card value={timeAgo(p.last_login_at) || 'Never'} label="Last active" />
              </div>

              <Section title="Profile">
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
                  <Field label="Phone">{p.phone ? <span className="font-mono">{prettyPhone(p.phone)}</span> : <Muted>—</Muted>}</Field>
                  <Field label="Email">{p.email || <Muted>Not given</Muted>}</Field>
                  <Field label="City">{p.city || <Muted>—</Muted>}</Field>
                  <Field label="Joined">{longDate(p.joined_at) || <Muted>—</Muted>}</Field>
                  <Field label="Payout bank">
                    {payout.bank_name || payout.account_last4 ? (
                      <>{payout.bank_name || 'Bank'}{payout.account_last4 && <span className="font-mono text-sm font-normal text-zinc-300"> ••{payout.account_last4}</span>}</>
                    ) : (
                      <Muted>Not added</Muted>
                    )}
                  </Field>
                  <Field label="Payout UPI">{payout.upi_id ? <span className="font-mono text-sm">{payout.upi_id}</span> : <Muted>Not added</Muted>}</Field>
                </div>
              </Section>

              <Section title="KYC">
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
                  <Field label="Status"><Pill tone={kycTone}>{kycLabel.replace(/^KYC /, '')}</Pill></Field>
                  <Field label="Provider">{o.kyc_provider ? titleCase(String(o.kyc_provider).toLowerCase()) : <Muted>—</Muted>}</Field>
                  <Field label="Verified on">{longDate(o.kyc_verified_at) || <Muted>Not yet</Muted>}</Field>
                </div>
                {docs.length > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-3">
                    {docs.map((doc, i) => (
                      <button key={doc.url} onClick={() => setViewer(i)} className="relative h-28 w-40 overflow-hidden rounded-lg border border-line bg-white/90 hover:ring-2 hover:ring-lime/50">
                        <img src={doc.url} alt={doc.name} loading="lazy" className="h-full w-full object-cover" />
                        <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-white">{doc.name}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-zinc-500">No documents uploaded.</p>
                )}
                {/pending/i.test(o.kyc_status) && (
                  <Link to="/verification?tab=owner_kyc" className="mt-3 inline-block text-sm font-semibold text-lime hover:underline">Review in Verification →</Link>
                )}
              </Section>

              <Section title={`PGs (${pgs.length})`}>
                {pgs.length ? (
                  <div className="mt-3 divide-y divide-line">
                    {pgs.map((pg) => {
                      const [l, t] = look(LISTING, pg.listing)
                      const pct = num(pg.beds_total) ? (num(pg.beds_filled) / num(pg.beds_total)) * 100 : 0
                      return (
                        <Link key={pg.property_id} to={`/pgs?open=${pg.property_id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-3 hover:bg-white/[0.04]">
                          <div className="min-w-0">
                            <div className="truncate font-bold text-white">{pg.name || `PG #${pg.property_id}`}</div>
                            <div className="text-xs text-zinc-400">#{pg.property_id}{pg.city && ` · ${pg.city}`}</div>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            <div className="text-right">
                              <div className="text-xs font-bold tabular-nums text-zinc-100">{num(pg.beds_filled)}/{num(pg.beds_total)} beds</div>
                              <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-zinc-700/60"><div className="h-full rounded-full bg-lime" style={{ width: `${pct}%` }} /></div>
                            </div>
                            <Pill tone={t}>{l}</Pill>
                            <span className="text-zinc-500">→</span>
                          </div>
                        </Link>
                      )
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-zinc-500">No PGs listed yet.</p>
                )}
              </Section>

              <Section title="Support tickets">
                {tickets.length ? (
                  <div className="mt-3 divide-y divide-line">
                    {tickets.map((t) => (
                      <Link key={t.ticket_id} to={`/support?tab=all&ticket=${t.ticket_id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 hover:bg-white/[0.04]">
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-white">{t.subject || 'No subject'}</div>
                          <div className="text-xs text-zinc-400"><span className="font-mono">TKT-{t.ticket_id}</span>{t.pg_name && ` · ${t.pg_name}`} · {timeAgo(t.created_at)}</div>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          {t.priority && <Pill tone={/high|urgent/i.test(t.priority) ? 'red' : 'gray'}>{t.priority}</Pill>}
                          <Pill tone={ticketTone(t.status)}>{t.status}</Pill>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-zinc-500">No tickets raised.</p>
                )}
              </Section>

              <Section title="Activity">
                {activity.length ? (
                  <div className="mt-3 divide-y divide-line">
                    {activity.map((a, i) => (
                      <div key={i} className="flex items-start gap-3 py-2.5 text-sm">
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-zinc-500" />
                        <div className="min-w-0 flex-1 text-zinc-300">
                          {titleCase(a.type || a.action || 'Event')}
                          {(a.name || a.details) && <span className="text-zinc-500"> · {a.name || (typeof a.details === 'string' ? a.details : '')}</span>}
                        </div>
                        <span className="shrink-0 whitespace-nowrap text-xs text-zinc-500">{timeAgo(a.at || a.created_at)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-zinc-500">No admin changes yet.</p>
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
