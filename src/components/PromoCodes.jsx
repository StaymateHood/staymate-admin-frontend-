import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiPost } from '../api.js'
import { useAuth } from '../auth.jsx'
import Icon from './Icon.jsx'
import { ExportButton, Pill, SearchInput, Select, SortTh, TableShell, useSort } from './ui.jsx'
import { ErrorBar, SkeletonRows, parseDate, useApiList } from './list.jsx'

const LIST_PATH = '/subscriptions/get_promocodes.php'
const CREATE_PATH = '/subscriptions/create_promocode.php'
const RETURN_TO = '/subscriptions?tab=promos'

const num = (v) => Number(v) || 0
const fmt = (n) => num(n).toLocaleString('en-IN')
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (s) => {
  const d = parseDate(s)
  return d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : ''
}
const rupees = (n) => '₹' + num(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const plural = (n, w) => `${fmt(n)} ${w}${num(n) === 1 ? '' : 's'}`

// "30% off" plus the extras: "on a 3-month payment", "+1 free month", "+7 free days", "no activation fee".
function offerParts(p) {
  const parts = []
  const v = num(p.discount_value)
  if (v) parts.push(String(p.discount_type).toLowerCase() === 'percent' ? `${v}% off` : `${rupees(v)} off`)
  if (num(p.free_months)) parts.push(`${plural(p.free_months, 'free month')}`)
  if (num(p.extra_free_days)) parts.push(`${plural(p.extra_free_days, 'extra free day')}`)
  if (num(p.waive_activation_fee)) parts.push('No activation fee')
  return parts
}

function ownerIds(p) {
  if (!p.owner_ids) return []
  if (Array.isArray(p.owner_ids)) return p.owner_ids
  return String(p.owner_ids).split(',').map((s) => s.trim()).filter(Boolean)
}

function toRow(p) {
  const expired = num(p.is_expired) === 1
  const active = num(p.is_active) === 1
  const max = num(p.max_uses)
  const used = num(p.used_count)
  const ids = ownerIds(p)
  const status = !active ? 'inactive' : expired ? 'expired' : max && used >= max ? 'used_up' : 'active'
  const [statusLabel, statusTone] = { active: ['Active', 'green'], inactive: ['Off', 'gray'], expired: ['Expired', 'red'], used_up: ['Used up', 'amber'] }[status]
  const from = day(p.valid_from)
  const to = day(p.valid_to)
  return {
    id: p.promo_id,
    code: p.code || '',
    title: p.title || '',
    offer: offerParts(p),
    payMonths: num(p.pay_months),
    discountValue: num(p.discount_value),
    validity: from && to ? `${from} – ${to}` : from ? `From ${from}` : to ? `Until ${to}` : 'No end date',
    validTs: parseDate(p.valid_to)?.getTime() || Infinity,
    used,
    max,
    pending: num(p.pending_count),
    left: p.places_left,
    who: ids.length ? `${plural(ids.length, 'chosen owner')}` : num(p.new_owners_only) ? 'New owners only' : 'All owners',
    whoTitle: ids.length ? `Owner IDs: ${ids.join(', ')}` : '',
    status,
    statusLabel,
    statusTone,
    created: day(p.created_at),
    createdTs: parseDate(p.created_at)?.getTime() || 0,
    raw: p,
  }
}

function CopyCode({ code }) {
  const [done, setDone] = useState(false)
  const copy = (e) => {
    e.stopPropagation()
    navigator.clipboard?.writeText(code).then(() => {
      setDone(true)
      setTimeout(() => setDone(false), 1200)
    })
  }
  return (
    <button onClick={copy} title="Copy code" className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-lime/40 bg-lime/[0.06] px-2 py-1 font-mono text-[0.8125rem] font-bold tracking-wide text-lime hover:bg-lime/10">
      {code}
      <Icon name={done ? 'check' : 'copy'} className="h-3 w-3 opacity-70" />
    </button>
  )
}

const EMPTY = {
  code: '', title: '', discount_type: 'percent', discount_value: '', pay_months: '', free_months: '', extra_free_days: '',
  waive_activation_fee: false, max_uses: '', valid_from: '', valid_to: '', new_owners_only: false, owner_ids: '',
}

function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-zinc-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.6875rem] text-zinc-500">{hint}</span>}
    </label>
  )
}

function Check({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line px-3 py-2.5 hover:bg-white/[0.03]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-lime" />
      <span>
        <span className="block text-sm font-semibold text-zinc-100">{label}</span>
        {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
      </span>
    </label>
  )
}

// Form fields -> create_promocode.php body. Blank optional fields are left out so the server uses its defaults.
function toBody(f) {
  const body = { code: f.code.trim().toUpperCase(), title: f.title.trim(), discount_type: f.discount_type }
  ;['discount_value', 'pay_months', 'free_months', 'extra_free_days', 'max_uses'].forEach((k) => {
    if (String(f[k]).trim() !== '') body[k] = String(Number(f[k]))
  })
  if (f.valid_from) body.valid_from = f.valid_from
  if (f.valid_to) body.valid_to = f.valid_to
  if (f.waive_activation_fee) body.waive_activation_fee = '1'
  if (f.new_owners_only) body.new_owners_only = '1'
  const ids = f.owner_ids.split(/[\s,]+/).filter(Boolean)
  if (ids.length) body.owner_ids = ids.join(',')
  return body
}

function validate(f) {
  if (!/^[A-Z0-9_-]{3,30}$/i.test(f.code.trim())) return 'Code must be 3–30 letters or numbers, no spaces'
  if (!f.title.trim()) return 'Give the offer a title owners will see'
  const v = Number(f.discount_value || 0)
  if (Number.isNaN(v) || v < 0) return 'Discount must be 0 or more'
  if (f.discount_type === 'percent' && v > 100) return 'A percent discount cannot be more than 100'
  for (const k of ['pay_months', 'free_months', 'extra_free_days', 'max_uses']) {
    const n = Number(f[k] || 0)
    if (Number.isNaN(n) || n < 0 || !Number.isInteger(n)) return 'Months, days and max uses must be whole numbers'
  }
  if (!v && !Number(f.free_months) && !Number(f.extra_free_days) && !f.waive_activation_fee) return 'Add a discount, free months, free days or waive the activation fee'
  if (f.valid_from && f.valid_to && f.valid_to < f.valid_from) return 'The end date is before the start date'
  if (f.owner_ids.trim() && !/^[\d\s,]+$/.test(f.owner_ids)) return 'Owner IDs must be numbers separated by commas'
  return ''
}

function CreateDrawer({ onClose, onCreated, post, existing }) {
  const [f, setF] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v && v.target ? v.target.value : v }))

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose, busy])

  const preview = offerParts({ ...toBody(f), discount_type: f.discount_type })
  const pay = Number(f.pay_months) || 0

  const submit = async (e) => {
    e.preventDefault()
    const problem = validate(f) || (existing.includes(f.code.trim().toUpperCase()) ? `${f.code.trim().toUpperCase()} already exists` : '')
    if (problem) return setErr(problem)
    setBusy(true)
    setErr('')
    try {
      const res = await post(toBody(f))
      if (res && res.success === false) throw new Error(res.message || 'Could not create the promo code')
      onCreated(res?.promo?.code || toBody(f).code)
    } catch (ex) {
      setErr(ex.message)
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form onSubmit={submit} className="flex h-full w-full max-w-[520px] flex-col border-l border-line bg-panel">
        <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-5">
          <div>
            <div className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-zinc-400">Subscriptions · Promo codes</div>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">New promo code</h2>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="mt-1 text-zinc-400 hover:text-white" aria-label="Close"><Icon name="x" className="h-5 w-5" /></button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Code" hint="Owners type this at checkout">
              <input autoFocus value={f.code} onChange={(e) => set('code')(e.target.value.toUpperCase().replace(/\s/g, ''))} placeholder="DIWALI30" className="input w-full font-mono uppercase" maxLength={30} />
            </Field>
            <Field label="Title">
              <input value={f.title} onChange={set('title')} placeholder="Diwali offer" className="input w-full" maxLength={80} />
            </Field>
          </div>

          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.08em] text-zinc-400">Offer</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Discount type">
                <select value={f.discount_type} onChange={set('discount_type')} className="input w-full">
                  <option value="percent">Percent off</option>
                  <option value="flat">Fixed amount off (₹)</option>
                </select>
              </Field>
              <Field label={f.discount_type === 'percent' ? 'Discount (%)' : 'Discount (₹)'}>
                <input type="number" min="0" max={f.discount_type === 'percent' ? 100 : undefined} step="any" value={f.discount_value} onChange={set('discount_value')} placeholder={f.discount_type === 'percent' ? '30' : '500'} className="input w-full tabular-nums" />
              </Field>
              <Field label="Only when paying for" hint="Leave blank for any plan length">
                <div className="relative">
                  <input type="number" min="0" step="1" value={f.pay_months} onChange={set('pay_months')} placeholder="Any" className="input w-full pr-16 tabular-nums" />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500">months</span>
                </div>
              </Field>
              <Field label="Free months">
                <input type="number" min="0" step="1" value={f.free_months} onChange={set('free_months')} placeholder="0" className="input w-full tabular-nums" />
              </Field>
              <Field label="Extra free trial days">
                <input type="number" min="0" step="1" value={f.extra_free_days} onChange={set('extra_free_days')} placeholder="0" className="input w-full tabular-nums" />
              </Field>
            </div>
            <div className="mt-3">
              <Check checked={f.waive_activation_fee} onChange={set('waive_activation_fee')} label="Waive the activation fee" />
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.08em] text-zinc-400">Limits</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Valid from" hint="Blank starts today">
                <input type="date" value={f.valid_from} onChange={set('valid_from')} className="input w-full" />
              </Field>
              <Field label="Valid until" hint="Blank never ends">
                <input type="date" value={f.valid_to} min={f.valid_from || undefined} onChange={set('valid_to')} className="input w-full" />
              </Field>
              <Field label="Max uses" hint="Blank or 0 for unlimited">
                <input type="number" min="0" step="1" value={f.max_uses} onChange={set('max_uses')} placeholder="Unlimited" className="input w-full tabular-nums" />
              </Field>
              <Field label="Only these owner IDs" hint="Comma separated. Blank for everyone">
                <input value={f.owner_ids} onChange={set('owner_ids')} placeholder="454, 607" className="input w-full font-mono" />
              </Field>
            </div>
            <div className="mt-3">
              <Check checked={f.new_owners_only} onChange={set('new_owners_only')} label="New owners only" hint="Owners who have never paid for a plan" />
            </div>
          </section>

          <div className="rounded-xl border border-line bg-black/20 p-4">
            <div className="text-xs font-semibold text-zinc-400">Owners will see</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {f.code ? <span className="rounded-md border border-dashed border-lime/40 bg-lime/[0.06] px-2 py-1 font-mono text-sm font-bold text-lime">{f.code}</span> : <span className="text-sm text-zinc-500">No code yet</span>}
              <span className="text-sm font-semibold text-white">{f.title || '—'}</span>
            </div>
            <div className="mt-1.5 text-sm text-zinc-300">
              {preview.length ? preview.join(' · ') : <span className="text-zinc-500">No offer yet</span>}
              {pay > 0 && <span className="text-zinc-400"> when paying for {plural(pay, 'month')}</span>}
            </div>
          </div>
        </div>

        <div className="border-t border-line px-6 py-4">
          {err && <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{err}</div>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={busy} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={busy} className="rounded-lg bg-lime px-4 py-2 text-sm font-bold text-[#04140a] transition hover:brightness-110 disabled:opacity-60">
              {busy ? 'Creating…' : 'Create promo code'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

const STATUS_OPTIONS = [['all', 'Every status'], ['active', 'Active'], ['expired', 'Expired'], ['used_up', 'Used up'], ['inactive', 'Off']]

// Promo codes tab on the Subscriptions page: get_promocodes.php + create_promocode.php.
export default function PromoCodes({ creating, setCreating }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useApiList(LIST_PATH, {}, RETURN_TO)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [flash, setFlash] = useState('')

  const all = useMemo(() => (data?.promos || []).map(toRow), [data])
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return all.filter((r) => (status === 'all' || r.status === status) && (!s || [r.code, r.title, ...r.offer].some((v) => String(v).toLowerCase().includes(s))))
  }, [all, q, status])
  const sortState = useSort(rows, { id: 'created', key: 'createdTs', dir: 'desc' })

  const post = async (fields) => {
    try {
      return await apiPost(CREATE_PATH, fields, user?.token)
    } catch (ex) {
      if (ex.status === 401) {
        logout()
        navigate('/login', { replace: true, state: { from: RETURN_TO } })
      }
      throw ex
    }
  }

  const activeCount = all.filter((r) => r.status === 'active').length
  const usedTotal = all.reduce((s, r) => s + r.used, 0)
  const pendingTotal = all.reduce((s, r) => s + r.pending, 0)

  const exportRows = rows.map((r) => ({
    promo_id: r.id, code: r.code, title: r.title, offer: r.offer.join('; '), pay_months: r.payMonths || '', valid: r.validity,
    used: r.used, max_uses: r.max || 'unlimited', pending: r.pending, places_left: r.left ?? '', who: r.who, status: r.statusLabel, created: r.created,
  }))

  return (
    <div>
      <div className="mb-3 mt-4 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search code, title or offer" />
        <Select value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        <ExportButton rows={exportRows} filename="promo-codes.csv" />
        <button onClick={() => setCreating(true)} className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-lime px-3.5 py-2 text-sm font-bold text-[#04140a] transition hover:brightness-110">
          <Icon name="plus" className="h-4 w-4" strokeWidth={3} /> New promo code
        </button>
      </div>

      {flash && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-lime/30 bg-lime/10 px-3 py-2 text-sm text-lime">
          <span>{flash}</span>
          <button onClick={() => setFlash('')} className="text-lime/70 hover:text-lime" aria-label="Dismiss"><Icon name="x" className="h-4 w-4" /></button>
        </div>
      )}

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <span>
            {loading && !data ? 'Loading promo codes…' : `${plural(data?.count ?? all.length, 'promo code')} · ${fmt(activeCount)} active · ${fmt(usedTotal)} used${pendingTotal ? ` · ${fmt(pendingTotal)} pending` : ''}`}
            {rows.length !== all.length && ` · ${rows.length} match`}
          </span>
        }
      >
        <thead className="bg-black/20">
          <tr className="border-b border-line">
            <SortTh id="code" sortKey="code" sortState={sortState}>Code</SortTh>
            <SortTh id="offer" sortKey="discountValue" sortState={sortState}>Offer</SortTh>
            <SortTh id="valid" sortKey="validTs" sortState={sortState}>Valid</SortTh>
            <SortTh id="used" sortKey="used" sortState={sortState} className="text-right">Used</SortTh>
            <th className="th">Who can use</th>
            <SortTh id="status" sortKey="status" sortState={sortState}>Status</SortTh>
            <SortTh id="created" sortKey="createdTs" sortState={sortState}>Created</SortTh>
          </tr>
        </thead>
        <tbody className={loading && data ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !data ? (
            <SkeletonRows cols={7} />
          ) : (
            sortState.sorted.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
                <td className="td">
                  <CopyCode code={r.code} />
                  <div className="mt-1 max-w-[220px] truncate text-xs text-zinc-400" title={r.title}>{r.title}</div>
                </td>
                <td className="td !whitespace-normal">
                  <div className="font-bold text-white">{r.offer[0] || '—'}</div>
                  <div className="mt-0.5 max-w-[240px] text-xs text-zinc-400">
                    {[...r.offer.slice(1), r.payMonths ? `When paying for ${plural(r.payMonths, 'month')}` : 'Any plan length'].join(' · ')}
                  </div>
                </td>
                <td className="td">
                  <div className={r.status === 'expired' ? 'text-red-300' : 'text-zinc-100'}>{r.validity}</div>
                </td>
                <td className="td text-right">
                  <div className="font-bold tabular-nums text-white">{fmt(r.used)}{r.max ? <span className="font-normal text-zinc-500"> / {fmt(r.max)}</span> : ''}</div>
                  <div className="mt-0.5 text-xs text-zinc-400">
                    {[r.pending ? `${fmt(r.pending)} pending` : '', r.max ? `${fmt(r.left ?? Math.max(0, r.max - r.used))} left` : 'Unlimited'].filter(Boolean).join(' · ')}
                  </div>
                </td>
                <td className="td"><span className="text-zinc-100" title={r.whoTitle}>{r.who}</span></td>
                <td className="td"><Pill tone={r.statusTone}>{r.statusLabel}</Pill></td>
                <td className="td text-zinc-400">{r.created || '—'}</td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr>
              <td colSpan={7} className="td py-12 text-center text-zinc-400">
                {all.length ? 'No promo codes match these filters.' : (
                  <>No promo codes yet. <button onClick={() => setCreating(true)} className="font-semibold text-lime hover:underline">Create the first one</button></>
                )}
              </td>
            </tr>
          )}
        </tbody>
      </TableShell>

      {creating && (
        <CreateDrawer
          existing={all.map((r) => r.code.toUpperCase())}
          post={post}
          onClose={() => setCreating(false)}
          onCreated={(code) => {
            setCreating(false)
            setFlash(`${code} created.`)
            reload()
          }}
        />
      )}
    </div>
  )
}
