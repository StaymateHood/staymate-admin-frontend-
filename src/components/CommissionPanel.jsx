import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiPost } from '../api.js'
import { useAuth } from '../auth.jsx'
import Icon from './Icon.jsx'
import { ErrorBar, useApiList } from './list.jsx'

export const COMMISSION_PATH = '/partners/commission.php'

const num = (v) => Number(v) || 0
const fmt = (n) => num(n).toLocaleString('en-IN')
// ₹1,240 for whole rupees, ₹1,686.40 when there are paise. Rounds away float noise like 10.4000000003.
export const money = (n) => {
  const v = Math.round(num(n) * 100) / 100
  return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
}
const pctText = (p) => (p === null || p === undefined || p === '' ? null : `${Math.round(num(p) * 100) / 100}%`)

function Card({ label, value, foot, valueClass = 'text-white' }) {
  return (
    <div className="card min-w-0 p-4">
      <div className="text-xs font-semibold text-zinc-300">{label}</div>
      <div className={`mt-1.5 truncate font-display text-[26px] font-bold leading-[1.15] tracking-[-0.02em] tabular-nums ${valueClass}`}>{value}</div>
      <div className="mt-2 text-[0.7188rem] text-zinc-400">{foot}</div>
    </div>
  )
}

function RateRow({ rate, label, onSave }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const current = pctText(rate.rate_pct)

  const start = () => {
    setValue(rate.rate_pct == null ? '' : String(rate.rate_pct))
    setErr('')
    setEditing(true)
  }
  const save = async (e) => {
    e.preventDefault()
    const v = Number(value)
    if (value.trim() === '' || Number.isNaN(v) || v < 0 || v > 100) return setErr('Enter a rate between 0 and 100')
    if (rate.rate_pct != null && v === num(rate.rate_pct)) return setEditing(false)
    setBusy(true)
    setErr('')
    try {
      await onSave(rate.service_type, v)
      setEditing(false)
    } catch (ex) {
      setErr(ex.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-[54px] items-center justify-between gap-3 border-b border-line py-2.5 last:border-0">
      <div className="min-w-0">
        <div className="truncate text-sm font-bold text-white">{label}</div>
        {err && <div className="mt-0.5 text-xs text-red-400">{err}</div>}
      </div>
      {editing ? (
        <form onSubmit={save} className="flex items-center gap-1.5">
          <div className="relative">
            <input
              autoFocus
              type="number"
              step="0.1"
              min="0"
              max="100"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
              className="input w-20 !py-1.5 pr-6 text-right tabular-nums"
              aria-label={`Commission rate for ${label}`}
            />
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-zinc-400">%</span>
          </div>
          <button type="submit" disabled={busy} className="rounded-lg bg-lime px-3 py-1.5 text-xs font-bold text-[#04140a] transition hover:brightness-110 disabled:opacity-60">
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button type="button" disabled={busy} onClick={() => setEditing(false)} className="btn-ghost">Cancel</button>
        </form>
      ) : (
        <div className="flex items-center gap-2.5">
          <span className={`text-sm tabular-nums ${current ? 'text-zinc-300' : 'text-zinc-500'}`}>{current || 'Not set'}</span>
          <button className="btn-ghost" onClick={start}>{current ? 'Change' : 'Set rate'}</button>
        </div>
      )}
    </div>
  )
}

function OwesRow({ p, serviceLabel, onCollect }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const rates = (p.service_rates || []).map((r) => [serviceLabel(r.service_type), pctText(r.rate_pct)].filter(Boolean).join(' · '))
  const orders = num(p.orders_30d)
  const amount = num(p.to_collect)
  const name = (p.business_name || '').trim() || `Partner #${p.partner_id}`

  const collect = async () => {
    if (!window.confirm(`Mark ${money(amount)} from ${name} as collected?\n\nThis settles all their delivered orders up to now.`)) return
    setBusy(true)
    setErr('')
    try {
      await onCollect(p.partner_id)
    } catch (ex) {
      setErr(ex.message)
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-[58px] items-center justify-between gap-3 border-b border-line py-2.5 last:border-0">
      <div className="min-w-0">
        <div className="truncate text-sm font-bold text-white" title={name}>{name}</div>
        <div className="mt-0.5 truncate text-xs text-zinc-400">
          {[...rates, `${fmt(orders)} ${orders === 1 ? 'order' : 'orders'} in 30 days`].join(' · ')}
        </div>
        {err && <div className="mt-0.5 text-xs text-red-400">{err}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <span className="font-mono text-sm font-semibold tabular-nums text-white">{money(amount)}</span>
        <button
          onClick={collect}
          disabled={busy || amount <= 0}
          title="Mark this commission as collected"
          className="rounded-lg bg-lime px-2.5 py-1.5 text-xs font-bold text-[#04140a] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Collected'}
        </button>
      </div>
    </div>
  )
}

// Orders & commission tab: summary cards, rate per service and who still owes commission.
// onChanged lets the page refresh its orders list after a settlement.
export default function CommissionPanel({ serviceLabel, onChanged }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useApiList(COMMISSION_PATH, {}, '/partners?tab=orders')
  const [notice, setNotice] = useState('')

  const post = async (fields) => {
    try {
      return await apiPost(COMMISSION_PATH, fields, user?.token)
    } catch (ex) {
      if (ex.status === 401) {
        logout()
        navigate('/login', { replace: true, state: { from: '/partners?tab=orders' } })
      }
      throw ex
    }
  }

  const saveRate = async (service_type, rate_pct) => {
    const res = await post({ action: 'set_rate', service_type, rate_pct })
    setNotice(`${serviceLabel(service_type)} rate set to ${pctText(res.rate_pct ?? rate_pct)}. It applies to orders from now on.`)
    reload()
  }
  const collect = async (partner_id) => {
    const res = await post({ action: 'mark_collected', partner_id })
    const who = (data?.who_owes || []).find((p) => String(p.partner_id) === String(partner_id))
    const count = num(res.orders_count)
    setNotice(`Marked ${money(res.amount)} from ${who?.business_name || `partner #${partner_id}`} as collected${count ? ` (${count} ${count === 1 ? 'order' : 'orders'})` : ''}.`)
    reload()
    onChanged?.()
  }

  const c = data?.cards || {}
  const rates = data?.rates || []
  const owes = [...(data?.who_owes || [])].sort((a, b) => num(b.to_collect) - num(a.to_collect))
  const first = loading && !data

  return (
    <div className="mt-4">
      <ErrorBar message={error} onRetry={reload} Icon={Icon} />
      {notice && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-[10px] border border-lime/25 bg-lime/10 px-3 py-2.5 text-[13px] text-lime">
          <span>{notice}</span>
          <button className="text-xs font-semibold text-lime/80 hover:text-lime" onClick={() => setNotice('')}>Dismiss</button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card label="Orders delivered, 30 days" value={first ? '…' : fmt(c.orders_delivered_30d)} foot={`${money(c.order_value_30d)} order value`} />
        <Card label="Commission earned, 30 days" value={first ? '…' : money(c.commission_earned_30d)} foot="At your current rates" />
        <Card
          label="Commission to collect"
          value={first ? '…' : money(c.commission_to_collect)}
          valueClass={num(c.commission_to_collect) > 0 ? 'text-amber-400' : 'text-white'}
          foot="Delivered orders not settled yet"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-display text-[17px] font-bold text-white">Commission rates</h2>
          <p className="mt-1 text-[0.8125rem] text-zinc-400">Your cut of each delivered order, by service. Changes apply to orders from now on.</p>
          <div className="mt-3">
            {first && <div className="py-6 text-center text-sm text-zinc-500">Loading rates…</div>}
            {rates.map((r) => (
              <RateRow key={r.service_type} rate={r} label={serviceLabel(r.service_type)} onSave={saveRate} />
            ))}
            {!first && !rates.length && <div className="py-6 text-center text-sm text-zinc-500">No services set up yet.</div>}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-display text-[17px] font-bold text-white">Who owes commission</h2>
          <p className="mt-1 text-[0.8125rem] text-zinc-400">Collect from partners each month, then mark it settled.</p>
          <div className="mt-3">
            {first && <div className="py-6 text-center text-sm text-zinc-500">Loading…</div>}
            {owes.map((p) => (
              <OwesRow key={p.partner_id} p={p} serviceLabel={serviceLabel} onCollect={collect} />
            ))}
            {!first && !owes.length && <div className="py-6 text-center text-sm text-zinc-500">Nobody owes commission right now.</div>}
          </div>
        </section>
      </div>
    </div>
  )
}
