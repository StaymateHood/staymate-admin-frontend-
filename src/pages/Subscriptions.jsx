import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import GenericTable from '../components/GenericTable.jsx'
import Icon from '../components/Icon.jsx'
import PromoCodes from '../components/PromoCodes.jsx'
import { CopyLinkButton, ExportButton, PageHeader, Pill, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import { ErrorBar, Pager, SkeletonRows, inr, parseDate, prettyPhone, shortDate, titleCase, useApiList, useDebounced, useUrlFilters } from '../components/list.jsx'

const PATH = '/subscriptions/subscription_list.php'

const TABS = [
  ['subscriptions', 'Subscriptions'],
  ['invoices', 'Invoices'],
  ['coupons', 'Coupons'],
  ['promos', 'Promo codes'],
  ['plans', 'Plan & pricing'],
]

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const num = (v) => Number(v) || 0
const fmt = (n) => num(n).toLocaleString('en-IN')
// ₹1,178.82 — billing amounts keep their paise
const inr2 = (n) => '₹' + num(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// "17 Nov 2026"
function longDate(s) {
  const d = parseDate(s)
  return d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : null
}

function inDays(s) {
  const d = parseDate(s)
  if (!d) return ''
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((startOf(d) - startOf(new Date())) / 86400000)
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days === -1) return 'yesterday'
  return days > 0 ? `in ${days} days` : `${-days} days ago`
}

const STATUS = {
  paying: ['Paying', 'green'],
  active: ['Paying', 'green'],
  trial: ['Free trial', 'blue'],
  free_trial: ['Free trial', 'blue'],
  trialing: ['Free trial', 'blue'],
  failed: ['Payment failed', 'red'],
  payment_failed: ['Payment failed', 'red'],
  past_due: ['Payment failed', 'red'],
  pending: ['Payment pending', 'amber'],
  created: ['Payment pending', 'amber'],
  expired: ['Expired', 'amber'],
  cancelled: ['Cancelled', 'gray'],
  canceled: ['Cancelled', 'gray'],
}
const STATUS_FILTER = [['paying', 'Paying'], ['trial', 'Free trial'], ['failed', 'Payment failed'], ['pending', 'Payment pending'], ['expired', 'Expired'], ['cancelled', 'Cancelled']]

function keyDate(s) {
  const st = s.status
  if (st === 'failed' && s.lastFailed) return { main: `Failed ${shortDate(s.lastFailed)}`, sub: inDays(s.lastFailed), tone: 'text-red-300' }
  if (st === 'trial' && s.trialUntil) return { main: `Trial ends ${shortDate(s.trialUntil)}`, sub: inDays(s.trialUntil) }
  if (st === 'cancelled') return { main: s.cancelledAt ? `Cancelled ${shortDate(s.cancelledAt)}` : 'Cancelled', sub: s.accessUntil ? `Access until ${shortDate(s.accessUntil)}` : '' }
  if (st === 'expired') return { main: s.endDate ? `Ended ${shortDate(s.endDate)}` : 'Expired', sub: '' }
  if (s.nextCharge) return { main: `Next bill ${shortDate(s.nextCharge)}`, sub: inDays(s.nextCharge) }
  if (s.accessUntil) return { main: `Paid until ${shortDate(s.accessUntil)}`, sub: inDays(s.accessUntil) }
  return { main: '—', sub: '' }
}

function autopayOf(s) {
  const m = String(s.autopay_method || '').toLowerCase()
  if (m === 'card' || s.autopay_card_last4) return { main: 'Card', sub: [s.autopay_card_network, s.autopay_card_last4 && `••${s.autopay_card_last4}`].filter(Boolean).join(' ') }
  if (m.includes('upi') || s.autopay_vpa) return { main: 'UPI AutoPay', sub: s.autopay_vpa || '' }
  if (m === 'emandate' || m === 'nach') return { main: 'Bank mandate', sub: '' }
  if (m) return { main: titleCase(m), sub: '' }
  return { main: 'Not set up', sub: num(s.auto_renew) ? '' : 'Auto-renew off', muted: true }
}

function toRow(s) {
  const key = String(s.status || '').toLowerCase()
  const [statusLabel, statusTone] = STATUS[key] || [titleCase(key || 'unknown'), 'gray']
  const status = /trial/.test(key) ? 'trial' : /fail|past_due/.test(key) ? 'failed' : key === 'active' ? 'paying' : key === 'canceled' ? 'cancelled' : key
  const pgs = (s.pgs || []).map((p) => ({ id: p.property_id, name: (p.name || '').trim() || `PG #${p.property_id}`, city: (p.city || '').trim() }))
  const amount = num(s.plan_amount)
  const row = {
    raw: s,
    id: s.subscription_id,
    ownerId: s.owner_id,
    owner: (s.owner_name || '').trim(),
    phone: (s.owner_phone || '').trim(),
    pgs,
    title: pgs[0]?.name || (s.owner_name || '').trim() || `Subscription #${s.subscription_id}`,
    city: pgs[0]?.city || '',
    status,
    statusLabel,
    statusTone,
    planName: s.plan_name || '',
    amount,
    gst: num(s.plan_gst),
    total: num(s.plan_total) || amount + num(s.plan_gst),
    gstPct: amount ? Math.round((num(s.plan_gst) / amount) * 100) : 0,
    activationFee: num(s.activation_fee),
    paid: num(s.paid_to_date),
    trialUntil: s.trial_until_date,
    nextCharge: s.next_charge_date,
    nextAmount: num(s.next_charge_amount),
    lastPaid: s.last_paid_at,
    lastFailed: s.last_failed_at,
    cancelledAt: s.cancelled_at,
    accessUntil: s.access_until_date,
    startDate: s.start_date,
    endDate: s.end_date,
    activated: s.activated_at,
    autoRenew: num(s.auto_renew) === 1,
    razorpayId: s.razorpay_subscription_id || '',
    failReason: s.failure_reason || s.last_failure_reason || '',
  }
  row.key = keyDate(row)
  row.autopay = autopayOf(s)
  row.keyTs = parseDate(row.lastFailed || row.trialUntil || row.nextCharge || row.accessUntil)?.getTime() || 0
  return row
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
      <div className="h-3 w-24 animate-pulse rounded bg-white/[0.06]" />
      <div className="mt-4 h-6 w-20 animate-pulse rounded bg-white/[0.08]" />
      <div className="mt-4 h-3 w-28 animate-pulse rounded bg-white/[0.06]" />
    </div>
  )
}

const SOON = 'Not connected yet: this action needs its API'

// ---------- Manage drawer ----------

function Field({ label, children }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="mt-0.5 text-[0.875rem] font-semibold text-white">{children}</div>
    </div>
  )
}

// Subscription payments for the PG, taken from pg_detail.php (payments carry the Razorpay invoice IDs).
function SubInvoices({ pgId }) {
  const { data, loading, error, reload } = useApiList('/pgs/pg_detail.php', { property_id: pgId }, '/subscriptions')
  const fresh = data && String(data.pg?.property_id) === String(pgId)
  const payments = fresh ? data.payments || [] : []
  const kind = (t) => (/initial|activation/i.test(t) ? 'Activation' : /recurr|renew|monthly|cycle/i.test(t) ? 'Monthly' : titleCase(t || 'Payment'))
  const tone = (st) => (/complete|success|paid|captured/i.test(st) ? 'green' : /fail/i.test(st) ? 'red' : /refund/i.test(st) ? 'blue' : 'amber')
  return (
    <section className="card p-5">
      <h3 className="font-display text-[15.5px] font-bold text-white">Invoices</h3>
      {error ? (
        <div className="mt-3 flex items-center justify-between gap-3 text-[0.8125rem] text-red-300">
          {error}
          <button className="btn-ghost" onClick={reload}>Retry</button>
        </div>
      ) : loading && !fresh ? (
        <div className="mt-3 h-16 animate-pulse rounded-lg bg-white/[0.03]" />
      ) : payments.length ? (
        <div className="mt-3 overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-black/20">
              <tr className="border-b border-line">
                <th className="th">Invoice</th>
                <th className="th">Date</th>
                <th className="th text-right">Total</th>
                <th className="th">Status</th>
                <th className="th" />
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.payment_id} className="border-b border-line last:border-0">
                  <td className="td">
                    <div className="font-mono text-xs text-zinc-100">{p.razorpay_invoice_id || `#${p.payment_id}`}</div>
                    <div className="text-xs text-zinc-400">{kind(p.payment_type)}{p.payment_method && ` · ${p.payment_method}`}</div>
                  </td>
                  <td className="td whitespace-nowrap">{longDate(p.payment_date) || '—'}</td>
                  <td className="td text-right font-semibold tabular-nums text-white">{inr2(p.amount)}</td>
                  <td className="td"><Pill tone={tone(p.payment_status)}>{p.payment_status || '—'}</Pill></td>
                  <td className="td text-right">
                    {tone(p.payment_status) === 'green' && <button disabled title={SOON} className="btn-ghost disabled:cursor-not-allowed disabled:opacity-50">Refund</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-2 text-sm text-zinc-400">No payments yet.</p>
      )}
    </section>
  )
}

function ManageDrawer({ sub: s, onClose }) {
  const navigate = useNavigate()
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const go = (to) => {
    onClose()
    navigate(to)
  }
  const btn = 'rounded-md px-2.5 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-60'

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/50" onClick={onClose} />
      <aside role="dialog" aria-label={`Subscription for ${s.title}`} className="fixed inset-y-0 right-0 z-50 flex w-[min(40rem,100vw)] flex-col border-l border-line2 bg-bg shadow-2xl shadow-black/60">
        <div className="border-b border-line px-5 pb-4 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-zinc-400">Subscription · #{s.id}</div>
              <h2 className="mt-1 truncate font-display text-[22px] font-bold leading-tight text-white">{s.title}</h2>
              <div className="mt-2"><Pill tone={s.statusTone}>{s.statusLabel}</Pill></div>
            </div>
            <button className="rounded-md p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white" onClick={onClose} aria-label="Close">
              <Icon name="x" className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {s.pgs[0] && <button className="btn-ghost" onClick={() => go(`/pgs?open=${s.pgs[0].id}`)}>Open PG</button>}
            {s.ownerId ? (
              <button className="btn-ghost" onClick={() => go(`/owners?open=${s.ownerId}`)}>Open owner</button>
            ) : (
              <button className="btn-ghost" onClick={() => go(`/owners?q=${encodeURIComponent(s.phone || s.owner)}`)}>Open owner</button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {s.status === 'failed' && (
            <div className="rounded-[10px] bg-[#3a1818] px-4 py-3 text-[0.8125rem] text-[#f47272]">
              Autopay failed{s.lastFailed && <> on <b>{longDate(s.lastFailed)}</b></>}{s.failReason ? `: ${s.failReason}` : ''}.
              {s.accessUntil && ` The owner still has access until ${longDate(s.accessUntil)}.`}
            </div>
          )}
          {s.status === 'trial' && s.trialUntil && (
            <div className="rounded-[10px] border border-sky-500/25 bg-sky-500/10 px-4 py-3 text-[0.8125rem] text-sky-200">
              Free trial ends on <b>{longDate(s.trialUntil)}</b> ({inDays(s.trialUntil)}). {s.autopay.muted ? 'Autopay is not set up yet.' : 'Autopay starts after that.'}
            </div>
          )}

          <section className="card p-5">
            <h3 className="mb-4 font-display text-[15.5px] font-bold text-white">Owner plan</h3>
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label={s.pgs.length > 1 ? `PGs (${s.pgs.length})` : 'PG'}>
                {s.pgs.length ? s.pgs.map((p) => <div key={p.id}>{p.name}{p.city && <span className="font-normal text-zinc-400"> · {p.city}</span>}</div>) : '—'}
              </Field>
              <Field label="Owner">
                {s.owner || `Owner #${s.ownerId}`}
                {s.phone && <span className="font-normal text-zinc-300"> · {prettyPhone(s.phone)}</span>}
              </Field>
              <Field label="Plan">{s.planName || '—'}</Field>
              <Field label="Price">
                {inr2(s.amount)}/mo + GST = {inr2(s.total)}
              </Field>
              <Field label="Activation fee">{s.activationFee ? inr2(s.activationFee) : 'None'}</Field>
              <Field label="Activated">{longDate(s.activated) || 'Not yet'}</Field>
              <Field label="Trial end">{longDate(s.trialUntil) || 'No trial'}</Field>
              <Field label="Access until">{longDate(s.accessUntil) || '—'}</Field>
              <Field label="Next charge">{s.nextCharge ? `${longDate(s.nextCharge)}${s.nextAmount ? ` · ${inr2(s.nextAmount)}` : ''}` : 'None scheduled'}</Field>
              <Field label="Last paid">{longDate(s.lastPaid) || 'Never'}</Field>
              <Field label="Autopay">
                {s.autopay.main}
                {s.autopay.sub && <span className="font-mono text-[0.8125rem] font-normal text-zinc-300"> · {s.autopay.sub}</span>}
              </Field>
              <Field label="Auto-renew">{s.autoRenew ? 'On' : 'Off'}</Field>
              <Field label="Paid to date">{inr2(s.paid)}</Field>
              {s.razorpayId && <Field label="Razorpay ID"><span className="font-mono text-[0.8125rem]">{s.razorpayId}</span></Field>}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {s.status === 'failed' && <button disabled title={SOON} className={`${btn} bg-lime text-[#04140a]`}>Retry charge</button>}
              <button disabled title={SOON} className={`${btn} border border-line2 bg-panel text-zinc-100`}>Record payment by UTR</button>
              {s.status === 'trial' && <button disabled title={SOON} className={`${btn} border border-line2 bg-panel text-zinc-100`}>Extend trial</button>}
              <button disabled title={SOON} className={`${btn} border border-line2 bg-panel text-zinc-100`}>Waive this month</button>
              {s.status !== 'cancelled' && <button disabled title={SOON} className={`${btn} bg-red-500/15 text-red-300 ring-1 ring-red-500/30`}>Cancel now</button>}
            </div>
            <p className="mt-2 text-xs text-zinc-500">These actions are not connected yet.</p>
          </section>

          {s.pgs[0] && <SubInvoices pgId={s.pgs[0].id} />}

          <section className="card p-5">
            <h3 className="font-display text-[15.5px] font-bold text-white">Dates</h3>
            <dl className="mt-3 divide-y divide-line text-[0.8125rem]">
              {[
                ['Started', s.startDate],
                ['Ends', s.endDate],
                ['Last payment failed', s.lastFailed],
                ['Cancelled', s.cancelledAt],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 py-2">
                    <dt className="text-zinc-400">{k}</dt>
                    <dd className="font-semibold text-zinc-100">{longDate(v)}</dd>
                  </div>
                ))}
            </dl>
          </section>
        </div>
      </aside>
    </>
  )
}

// ---------- Other tabs ----------

// ---------- Page ----------

export default function Subscriptions() {
  const [params, setParam] = useUrlFilters()
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'subscriptions'
  const status = params.get('status') || ''
  const city = params.get('city') || ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const openId = params.get('sub') || ''
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())

  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search, page: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const isSubs = tab === 'subscriptions'
  const isPromos = tab === 'promos'
  const [creatingPromo, setCreatingPromo] = useState(false)
  // The promo tab has its own API; the list call then only feeds the cards and tab counts.
  const listTab = isPromos ? 'subscriptions' : tab
  const { data, loading, error, reload } = useApiList(PATH, { tab: listTab, status: isSubs ? status : '', city: isSubs ? city : '', search: isPromos ? '' : search, page: isPromos ? 1 : page, limit: isPromos ? 1 : limit }, '/subscriptions')

  const c = data?.cards || {}
  const counts = data?.tab_counts || {}
  const fresh = data && (!data.tab || data.tab === listTab)
  const items = fresh ? data.items || [] : []

  const allRows = useMemo(() => (isSubs ? items.map(toRow) : []), [items, isSubs])
  const rows = useMemo(() => allRows.filter((r) => (!status || r.status === status) && (!city || r.pgs.some((p) => p.city === city))), [allRows, status, city])
  const sortState = useSort(rows, { id: 'status', key: (r) => ['failed', 'pending', 'trial', 'paying', 'expired', 'cancelled'].indexOf(r.status), dir: 'asc' })

  const cities = data?.cities || []
  const cityOptions = city && !cities.includes(city) ? [city, ...cities] : cities
  const pg = data?.pagination || { page, limit, total: 0, total_pages: 1 }
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + items.length)
  const noun = TABS.find(([k]) => k === tab)[1].toLowerCase()

  const open = openId ? allRows.find((r) => String(r.id) === openId) : null

  const exportRows = isSubs
    ? rows.map((r) => ({
        subscription_id: r.id, pgs: r.pgs.map((p) => p.name).join('; '), owner: r.owner, phone: r.phone, city: r.city, status: r.statusLabel,
        price: r.amount, gst: r.gst, total: r.total, key_date: r.key.main, autopay: [r.autopay.main, r.autopay.sub].filter(Boolean).join(' '), paid_to_date: r.paid,
      }))
    : items

  return (
    <div>
      <PageHeader
        title="Subscriptions"
        subtitle="Owner plan billing: trials, autopay, discounts, invoices and coupons."
        actions={<CopyLinkButton />}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {!data ? (
          Array.from({ length: 5 }, (_, i) => <KpiSkeleton key={i} />)
        ) : (
          <>
            <Kpi label="Paying PGs" value={fmt(c.paying_pgs)} foot={`${plural(c.paying_owners, 'owner')} · ${fmt(c.set_to_cancel)} set to cancel`} />
            <Kpi label="MRR before GST" value={inr(c.mrr)} foot={`${inr(c.mrr_with_gst)} with GST`} />
            <Kpi label="Collected last 30 days" value={inr(c.collected_30d)} foot="Incl. GST and activation fees" />
            <Kpi label="On free trial" value={fmt(c.trial_pgs)} valueClass={num(c.trials_ending_14d) ? 'text-amber-400' : 'text-white'} foot={`${fmt(c.trials_ending_14d)} end within 14 days`} />
            <Kpi label="Payment failed" value={fmt(c.failed_owners)} valueClass={num(c.failed_owners) ? 'text-red-400' : 'text-white'} foot={`${fmt(c.cancelled_all_time)} cancelled all time`} />
          </>
        )}
      </div>

      <div className="mt-5 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => k !== tab && setParam({ tab: k === 'subscriptions' ? '' : k, status: '', city: '', page: '', sub: '' })}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-bold transition ${tab === k ? 'border-lime text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
          >
            {label}
            {counts[k] != null && (
              <span className={`rounded-full px-1.5 py-px text-[0.6563rem] font-bold tabular-nums ${tab === k ? 'bg-white/10 text-zinc-100' : 'bg-white/5 text-zinc-400'}`}>{fmt(counts[k])}</span>
            )}
          </button>
        ))}
      </div>

      {isPromos ? (
        <PromoCodes creating={creatingPromo} setCreating={setCreatingPromo} />
      ) : (
      <>
      <div className="mb-3 mt-4 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder={isSubs ? 'Search PG, owner or phone' : `Search ${noun}`} />
        {isSubs && (
          <>
            <Select value={status || 'all'} onChange={(v) => setParam({ status: v === 'all' ? '' : v, page: '' })} options={[['all', 'Every status'], ...STATUS_FILTER]} />
            <Select value={city || 'all'} onChange={(v) => setParam({ city: v === 'all' ? '' : v, page: '' })} options={[['all', 'All cities'], ...cityOptions]} />
          </>
        )}
        <ExportButton rows={exportRows} filename={`${tab}-page-${pg.page}.csv`} />
      </div>

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {loading && !fresh ? `Loading ${noun}…` : pg.total ? `Showing ${from}–${to} of ${fmt(pg.total)}` : `No ${noun}`}
              {isSubs && rows.length !== allRows.length && ` · ${rows.length} match your filters on this page`}
            </span>
            <div className="flex items-center gap-3">
              <Select value={String(limit)} onChange={(v) => setParam({ limit: v === '25' ? '' : v, page: '' })} options={[['25', '25 per page'], ['50', '50 per page'], ['100', '100 per page']]} />
              <Pager page={pg.page || page} totalPages={pg.total_pages || 1} onPage={(p) => setParam({ page: p > 1 ? String(p) : '' })} />
            </div>
          </div>
        }
      >
        {loading && !fresh ? (
          <tbody><SkeletonRows cols={7} /></tbody>
        ) : !isSubs ? (
          <GenericTable items={items} />
        ) : (
          <>
            <thead className="bg-black/20">
              <tr className="border-b border-line">
                <SortTh id="pg" sortKey="title" sortState={sortState}>PG & owner</SortTh>
                <SortTh id="status" sortKey={(r) => ['failed', 'pending', 'trial', 'paying', 'expired', 'cancelled'].indexOf(r.status)} sortState={sortState}>Status</SortTh>
                <SortTh id="price" sortKey="amount" sortState={sortState} className="text-right">Price / month</SortTh>
                <SortTh id="key" sortKey="keyTs" sortState={sortState}>Key date</SortTh>
                <th className="th">Autopay</th>
                <SortTh id="paid" sortKey="paid" sortState={sortState} className="text-right">Paid to date</SortTh>
                <th className="th" />
              </tr>
            </thead>
            <tbody className={loading ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
              {sortState.sorted.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setParam({ sub: String(r.id) })}
                  className={`cursor-pointer border-b border-line last:border-0 hover:bg-white/[0.03] ${String(r.id) === openId ? 'bg-white/[0.05]' : ''}`}
                >
                  <td className="td">
                    <div className="flex max-w-[260px] items-baseline gap-1.5 font-bold text-white">
                      <span className="truncate" title={r.pgs.map((p) => p.name).join(', ')}>{r.title}</span>
                      {r.pgs.length > 1 && <span className="shrink-0 text-xs font-semibold text-zinc-400">+{r.pgs.length - 1} more</span>}
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-400">{[r.owner || `Owner #${r.ownerId}`, r.city].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className="td"><Pill tone={r.statusTone}>{r.statusLabel}</Pill></td>
                  <td className="td text-right">
                    <div className="font-bold tabular-nums text-white">{inr2(r.amount)}</div>
                    <div className="mt-0.5 text-xs text-zinc-400">{r.gstPct ? `+ ${r.gstPct}% GST` : 'No GST'}</div>
                  </td>
                  <td className="td">
                    <div className={`font-semibold ${r.key.tone || 'text-zinc-100'}`}>{r.key.main}</div>
                    {r.key.sub && <div className="mt-0.5 text-xs text-zinc-400">{r.key.sub}</div>}
                  </td>
                  <td className="td">
                    <div className={r.autopay.muted ? 'text-zinc-400' : 'font-semibold text-zinc-100'}>{r.autopay.main}</div>
                    {r.autopay.sub && <div className={`mt-0.5 text-xs text-zinc-400 ${r.autopay.muted ? '' : 'font-mono'}`}>{r.autopay.sub}</div>}
                  </td>
                  <td className="td text-right font-bold tabular-nums text-white">{inr2(r.paid)}</td>
                  <td className="td text-right"><button className="btn-ghost" onClick={() => setParam({ sub: String(r.id) })}>Manage</button></td>
                </tr>
              ))}
              {!loading && !error && !rows.length && (
                <tr><td colSpan={7} className="td py-12 text-center text-zinc-400">No subscriptions match these filters.</td></tr>
              )}
            </tbody>
          </>
        )}
      </TableShell>
      </>
      )}

      {open && <ManageDrawer sub={open} onClose={() => setParam({ sub: '' })} />}
    </div>
  )
}

function plural(n, word) {
  return `${fmt(n)} ${word}${num(n) === 1 ? '' : 's'}`
}
