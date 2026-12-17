import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import { CopyLinkButton, ExportButton, PageHeader, Pill, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import { ErrorBar, SkeletonRows, inr, parseDate, prettyPhone, shortDate, timeAgo, titleCase, useApiList, useDebounced, useUrlFilters } from '../components/list.jsx'

const HEALTH_PATH = '/owners/owner_health.php'

const num = (v) => Number(v) || 0
const fmt = (n) => num(n).toLocaleString('en-IN')
const dash = (v) => (v === null || v === undefined ? '—' : fmt(v))

// Score bands, matching the cards: under 50, 50 to 74, 75 and above.
const BANDS = {
  likely_to_cancel: { label: 'Likely to cancel', ring: 'border-red-400 text-red-300', tone: 'red' },
  keep_an_eye_on: { label: 'Keep an eye on', ring: 'border-amber-400 text-amber-300', tone: 'amber' },
  healthy: { label: 'Healthy', ring: 'border-lime text-lime', tone: 'green' },
}
const bandOf = (status, score) => {
  const s = String(status || '').toLowerCase()
  if (BANDS[s]) return s
  if (score < 50) return 'likely_to_cancel'
  if (score < 75) return 'keep_an_eye_on'
  return 'healthy'
}

const PLAN = {
  paying: ['Paying', 'green'],
  active: ['Paying', 'green'],
  trial: ['Free trial', 'blue'],
  free_trial: ['Free trial', 'blue'],
  failed: ['Payment failed', 'red'],
  payment_failed: ['Payment failed', 'red'],
  expired: ['Expired', 'amber'],
  cancelled: ['Cancelled', 'gray'],
  pending: ['Payment pending', 'amber'],
  none: ['Not subscribed', 'gray'],
}

// A reason may arrive as plain text or as { text|label|reason, tone|severity }.
const CHIP = {
  red: 'bg-red-500/15 text-red-300 ring-red-500/25',
  amber: 'bg-amber-500/15 text-amber-300 ring-amber-500/25',
  gray: 'bg-white/[0.06] text-zinc-300 ring-white/10',
}
function reasonOf(r) {
  if (r && typeof r === 'object') {
    const text = r.text || r.label || r.reason || r.message || ''
    const t = String(r.tone || r.severity || '').toLowerCase()
    const tone = /red|high|bad|danger|critical/.test(t) ? 'red' : /amber|medium|warn/.test(t) ? 'amber' : t ? 'gray' : guessTone(text)
    return { text, tone }
  }
  return { text: String(r || ''), tone: guessTone(String(r || '')) }
}
function guessTone(text) {
  if (/ticket|last login|trial ends/i.test(text)) return /ticket|last login/i.test(text) ? 'amber' : 'gray'
  return 'red'
}

// The last call may arrive as text or as { outcome, at, by, follow_up_on, note }.
function callOf(c) {
  if (!c) return null
  if (typeof c !== 'object') return { outcome: String(c) }
  return {
    outcome: titleCase(c.outcome || c.result || c.status || 'Called'),
    when: c.at || c.called_at || c.created_at,
    by: c.by || c.called_by || c.admin_name || '',
    followUp: c.follow_up_on || c.follow_up_date || c.follow_up || null,
    note: c.note || c.notes || '',
  }
}

function toRow(o) {
  const score = Math.round(num(o.score))
  const band = bandOf(o.status, score)
  const [planLabel, planTone] = PLAN[String(o.plan_status || 'none').toLowerCase()] || [titleCase(o.plan_status), 'gray']
  const pgs = (o.pgs || []).map((p) => ({ id: p.property_id, name: (p.name || '').trim() || `PG #${p.property_id}`, city: (p.city || '').trim() }))
  return {
    id: o.owner_id,
    name: (o.name || '').trim(),
    phone: (o.phone || '').trim(),
    city: (o.city || '').trim(),
    pgs,
    cities: [...new Set([o.city, ...pgs.map((p) => p.city)].map((c) => (c || '').trim()).filter(Boolean))],
    score,
    band,
    reasons: (o.reasons || []).map(reasonOf).filter((r) => r.text),
    planLabel,
    planTone,
    planAmount: num(o.plan_amount),
    trialEnds: o.trial_ends_on,
    lastLogin: o.last_login,
    lastLoginTs: parseDate(o.last_login)?.getTime() || 0,
    tenants: num(o.tenants),
    rentPct: o.rent_recorded_pct,
    tickets: num(o.open_tickets),
    call: callOf(o.last_call),
  }
}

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
      <div className="h-3 w-24 animate-pulse rounded bg-white/[0.06]" />
      <div className="mt-4 h-6 w-12 animate-pulse rounded bg-white/[0.08]" />
      <div className="mt-4 h-3 w-28 animate-pulse rounded bg-white/[0.06]" />
    </div>
  )
}

const SOON = 'Not connected yet: logging calls needs its API'

export default function OwnerHealth() {
  const navigate = useNavigate()
  const [params, setParam] = useUrlFilters()
  const band = params.get('score') || ''
  const city = params.get('city') || ''
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())

  // The search text is kept in the URL so Copy link shares it.
  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  // The server filters by status, city and search; the same filters also run on the rows in the browser.
  const { data, loading, error, reload } = useApiList(HEALTH_PATH, { status: band, city, search }, '/owner-health')
  const c = data?.cards || {}

  const allRows = useMemo(() => (data?.owners || []).map(toRow), [data])
  const cities = useMemo(() => [...new Set([...allRows.flatMap((r) => r.cities), city].filter(Boolean))].sort(), [allRows, city])

  // Search is left to the server, which may match fields not shown here.
  const rows = useMemo(
    () => allRows.filter((r) => (!band || r.band === band) && (!city || r.cities.includes(city))),
    [allRows, band, city],
  )

  // Lowest score first: these are the owners to call.
  const sortState = useSort(rows, { id: 'score', key: 'score', dir: 'asc' })

  const exportRows = rows.map((r) => ({
    owner_id: r.id, name: r.name, phone: r.phone, pgs: r.pgs.map((p) => p.name).join('; '), score: r.score, band: BANDS[r.band].label,
    why: r.reasons.map((x) => x.text).join('; '), plan: r.planLabel, plan_amount: r.planAmount, tenants: r.tenants,
    rent_recorded_pct: r.rentPct ?? '', open_tickets: r.tickets, last_login: r.lastLogin || '', last_call: r.call?.outcome || '',
  }))

  return (
    <div>
      <PageHeader
        title="Owner health"
        subtitle="Owners on trial or paying, scored on how much they use Urnest. Call the lowest scores first: owners who cancel usually stopped using the app weeks before."
        actions={<><ExportButton rows={exportRows} filename="owner-health.csv" /><CopyLinkButton /></>}
      />

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {!data ? (
          Array.from({ length: 5 }, (_, i) => <KpiSkeleton key={i} />)
        ) : (
          <>
            <Kpi label="Likely to cancel" value={fmt(c.likely_to_cancel)} valueClass={num(c.likely_to_cancel) ? 'text-red-400' : 'text-white'} foot={num(c.amount_at_risk) ? `${inr(c.amount_at_risk)}/mo at risk` : 'Nothing at risk right now'} />
            <Kpi label="Keep an eye on" value={fmt(c.keep_an_eye_on)} valueClass={num(c.keep_an_eye_on) ? 'text-amber-400' : 'text-white'} foot="Score 50 to 74" />
            <Kpi label="Healthy" value={fmt(c.healthy)} foot="Score 75 and above" />
            <Kpi label="Calls this week" value={dash(c.calls_this_week)} foot="Logged by your team" />
            <Kpi label="Follow-ups due" value={dash(c.follow_ups_due)} valueClass={num(c.follow_ups_due) ? 'text-amber-400' : 'text-white'} foot="Promised on earlier calls" />
          </>
        )}
      </div>

      <div className="mb-3 mt-5 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search owner, PG or phone" />
        <Select
          value={band || 'all'}
          onChange={(v) => setParam({ score: v === 'all' ? '' : v })}
          options={[['all', 'Every score'], ['likely_to_cancel', 'Likely to cancel'], ['keep_an_eye_on', 'Keep an eye on'], ['healthy', 'Healthy']]}
        />
        <Select value={city || 'all'} onChange={(v) => setParam({ city: v === 'all' ? '' : v })} options={[['all', 'All cities'], ...cities]} />
      </div>

      <TableShell
        footer={<span>{loading && !data ? 'Loading owners…' : `${fmt(rows.length)} owner${rows.length === 1 ? '' : 's'}${rows.length !== allRows.length ? ` of ${fmt(allRows.length)}` : ''}`}</span>}
      >
        <thead className="bg-black/20">
          <tr className="border-b border-line">
            <SortTh id="score" sortKey="score" sortState={sortState}>Score</SortTh>
            <SortTh id="owner" sortKey="name" sortState={sortState}>Owner</SortTh>
            <th className="th">Why</th>
            <SortTh id="plan" sortKey="planLabel" sortState={sortState}>Plan</SortTh>
            <SortTh id="login" sortKey="lastLoginTs" sortState={sortState}>Last login</SortTh>
            <th className="th">Last call</th>
            <th className="th" />
          </tr>
        </thead>
        <tbody className={loading && data ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !data ? (
            <SkeletonRows cols={7} />
          ) : (
            sortState.sorted.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
                <td className="td">
                  <div className={`grid h-11 w-11 place-items-center rounded-full border-2 font-display text-[15px] font-bold tabular-nums ${BANDS[r.band].ring}`} title={BANDS[r.band].label}>
                    {r.score}
                  </div>
                </td>
                <td className="td !whitespace-normal">
                  <div className={`font-bold ${r.name ? 'text-white' : 'text-zinc-500'}`}>{r.name || `Owner #${r.id}`}</div>
                  <div className="mt-0.5 max-w-[300px] text-xs text-zinc-400">
                    <span className="font-mono tabular-nums">{prettyPhone(r.phone) || '—'}</span>
                    {r.pgs.length > 0 && <> · {r.pgs[0].name}{r.pgs.length > 1 && <span title={r.pgs.slice(1).map((p) => p.name).join(', ')}> and {r.pgs.length - 1} more</span>}</>}
                  </div>
                  <div className="mt-0.5 text-xs text-zinc-500">
                    {fmt(r.tenants)} tenants{r.rentPct != null ? ` · rent recorded for ${Math.round(num(r.rentPct))}%` : ''}
                  </div>
                </td>
                <td className="td !whitespace-normal">
                  {r.reasons.length ? (
                    <div className="flex max-w-[460px] flex-wrap gap-1.5">
                      {r.reasons.map((x, i) => (
                        <span key={i} className={`rounded px-2 py-0.5 text-xs font-semibold ring-1 ${CHIP[x.tone]}`}>{x.text}</span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-zinc-500">{r.band === 'healthy' ? 'Using Urnest well' : 'No reasons given'}</span>
                  )}
                </td>
                <td className="td">
                  <Pill tone={r.planTone}>{r.planLabel}</Pill>
                  <div className="mt-1 text-xs tabular-nums text-zinc-400">
                    {r.planAmount ? `${inr(r.planAmount)}/mo` : '—'}
                    {r.trialEnds && ` · trial ends ${shortDate(r.trialEnds)}`}
                  </div>
                </td>
                <td className="td font-semibold text-zinc-200">{timeAgo(r.lastLogin) || 'Never'}</td>
                <td className="td !whitespace-normal">
                  {r.call ? (
                    <div className="max-w-[180px]">
                      <div className="font-semibold text-white">{r.call.outcome}</div>
                      <div className="mt-0.5 text-xs text-zinc-400">{[timeAgo(r.call.when), r.call.by].filter(Boolean).join(' · ')}</div>
                      {r.call.followUp && <div className="mt-0.5 text-xs font-semibold text-red-300">Follow up {shortDate(r.call.followUp)}</div>}
                    </div>
                  ) : (
                    <span className="text-zinc-400">Not called yet</span>
                  )}
                </td>
                <td className="td">
                  <div className="flex flex-col items-end gap-1.5">
                    <button disabled title={SOON} className="inline-flex items-center gap-1.5 rounded-md bg-lime px-2.5 py-1 text-xs font-bold text-[#04140a] disabled:cursor-not-allowed disabled:opacity-60">
                      <Icon name="chat" className="h-3.5 w-3.5" /> Log call
                    </button>
                    <button className="btn-ghost !py-1" onClick={() => navigate(`/owners?q=${encodeURIComponent(r.phone || r.name)}`)}>Open</button>
                  </div>
                </td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr>
              <td colSpan={7} className="td py-12 text-center text-zinc-400">{allRows.length ? 'No owners match these filters.' : 'No owners on trial or paying yet.'}</td>
            </tr>
          )}
        </tbody>
      </TableShell>
    </div>
  )
}
