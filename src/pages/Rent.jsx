import { useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import PgDetail from '../components/PgDetail.jsx'
import { CopyLinkButton, ExportButton, PageHeader, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import { ErrorBar, SkeletonRows, inr, monthParam, useApiList, useUrlFilters } from '../components/list.jsx'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const num = (v) => Number(v) || 0
const fmt = (n) => num(n).toLocaleString('en-IN')
const monShort = (ym) => MON[Number(String(ym || '').split('-')[1]) - 1] || ''
// 2.9 -> "2.9%", 20.94 -> "21%", 100 -> "100%"
const pctLabel = (p) => `${num(p) > 0 && num(p) < 10 ? Math.round(num(p) * 10) / 10 : Math.round(num(p))}%`

function Kpi({ label, value, delta, foot, valueClass = 'text-white' }) {
  return (
    <div className="card flex min-w-0 flex-col p-4">
      <div className="text-xs font-semibold leading-tight text-zinc-300">{label}</div>
      <div className={`mt-1.5 truncate font-display text-[26px] font-bold leading-[1.15] tracking-[-0.02em] tabular-nums ${valueClass}`}>{value}</div>
      {delta && <div className="mt-2">{delta}</div>}
      <div className="mt-auto pt-2 text-[0.7188rem] leading-snug text-zinc-300">{foot}</div>
    </div>
  )
}

function KpiSkeleton() {
  return (
    <div className="card p-4">
      <div className="h-3 w-24 animate-pulse rounded bg-white/[0.06]" />
      <div className="mt-4 h-6 w-28 animate-pulse rounded bg-white/[0.08]" />
      <div className="mt-5 h-3 w-32 animate-pulse rounded bg-white/[0.06]" />
    </div>
  )
}

// Change vs the month before, as sent by the API in percent.
function Delta({ pct, vs }) {
  if (pct === null || pct === undefined) return null
  const p = num(pct)
  if (Math.abs(p) < 0.05) return <span className="inline-block rounded bg-zinc-600/40 px-1.5 py-0.5 font-mono text-[0.6875rem] font-semibold text-zinc-300">No change vs {vs}</span>
  const up = p > 0
  return (
    <span className={`inline-block rounded px-1.5 py-0.5 font-mono text-[0.6875rem] font-semibold ${up ? 'bg-lime/20 text-lime' : 'bg-red-500/20 text-red-300'}`}>
      {up ? '▲' : '▼'} {Math.abs(p).toFixed(1)}% vs {vs}
    </span>
  )
}

const barTone = (p) => (p >= 80 ? 'bg-lime' : p >= 50 ? 'bg-amber-400' : 'bg-red-400')

function toRow(p) {
  const expected = num(p.expected)
  const collected = num(p.collected)
  const pct = p.collected_pct != null ? num(p.collected_pct) : expected ? (collected / expected) * 100 : 0
  return {
    id: p.property_id,
    name: (p.name || '').trim() || `PG #${p.property_id}`,
    city: (p.city || '').trim(),
    expected,
    collected,
    outstanding: num(p.outstanding ?? expected - collected),
    overdue: num(p.overdue_tenants),
    pct,
  }
}

export default function Rent() {
  const { month } = useOutletContext()
  const navigate = useNavigate()
  const [params, setParam] = useUrlFilters()
  const openId = params.get('open') || ''
  const city = params.get('city') || ''
  const [q, setQ] = useState(params.get('q') || '')

  const { data, loading, error, reload } = useApiList('/payments/rent_collection.php', { month: monthParam(month) }, '/rent')

  const c = data?.cards || {}
  const apiMonth = data?.month || monthParam(month) || ''
  const thisMon = monShort(apiMonth) || month.split(' ')[0].slice(0, 3)
  const m = Number(apiMonth.split('-')[1])
  const prevMon = m ? MON[(m + 10) % 12] : 'last month'

  const allRows = useMemo(() => (data?.collection_by_pg || []).map(toRow), [data])
  const cities = useMemo(() => [...new Set(allRows.map((r) => r.city).filter(Boolean))].sort(), [allRows])

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return allRows.filter((r) => (!city || r.city === city) && (!s || [r.name, r.city, String(r.id)].some((v) => v.toLowerCase().includes(s))))
  }, [allRows, city, q])

  // Lowest collection first, so the PGs to chase are at the top.
  const sortState = useSort(rows, { id: 'collected', key: 'pct', dir: 'asc' })

  const totals = rows.reduce((t, r) => ({ expected: t.expected + r.expected, collected: t.collected + r.collected, outstanding: t.outstanding + r.outstanding, overdue: t.overdue + r.overdue }), { expected: 0, collected: 0, outstanding: 0, overdue: 0 })

  const exportRows = rows.map((r) => ({
    property_id: r.id, pg: r.name, city: r.city, expected: r.expected, collected: r.collected, collected_pct: Math.round(r.pct * 10) / 10,
    outstanding: r.outstanding, overdue_tenants: r.overdue,
  }))

  return (
    <div>
      <PageHeader
        title="Rent & payments"
        subtitle={`Rent tenants pay to owners in ${month}. Urnest tracks it; owners receive it.`}
        actions={<><ExportButton rows={exportRows} filename={`rent-collection-${apiMonth}.csv`} /><CopyLinkButton /></>}
      />

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <div className={`grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5 ${loading && data ? 'opacity-50 transition-opacity' : 'transition-opacity'}`}>
        {!data ? (
          Array.from({ length: 5 }, (_, i) => <KpiSkeleton key={i} />)
        ) : (
          <>
            <Kpi label={`Expected in ${thisMon}`} value={inr(c.expected)} delta={<Delta pct={c.expected_change_pct} vs={prevMon} />} foot="All tenants staying that month" />
            <Kpi label="Collected" value={inr(c.collected)} delta={<Delta pct={c.collected_change_pct} vs={prevMon} />} foot={`${pctLabel(c.collected_pct)} of expected`} />
            <Kpi label="Still outstanding" value={inr(c.outstanding)} valueClass={num(c.outstanding) ? 'text-amber-400' : 'text-white'} foot="Includes rent not due yet" />
            <Kpi label="Overdue tenants" value={fmt(c.overdue_tenants)} valueClass={num(c.overdue_tenants) ? 'text-red-400' : 'text-white'} foot={`${inr(c.overdue_amount)} overdue`} />
            <Kpi label="Paid by UPI" value={pctLabel(c.upi_pct)} foot="Of rent collected" />
          </>
        )}
      </div>

      <div className="mb-3 mt-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[15.5px] font-bold text-white">Collection by PG</h2>
          <p className="mt-1 text-[0.7813rem] text-zinc-400">Lowest collection first. Open a PG to see its rooms, tenants and rent. Click an overdue count to list those tenants.</p>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search PG name, city or ID" />
        <Select value={city || 'all'} onChange={(v) => setParam({ city: v === 'all' ? '' : v })} options={[['all', 'All cities'], ...cities]} />
      </div>

      <TableShell
        footer={
          <span>
            {loading && !data
              ? 'Loading PGs…'
              : rows.length
                ? `${fmt(rows.length)} PG${rows.length === 1 ? '' : 's'} · ${inr(totals.collected)} of ${inr(totals.expected)} collected · ${inr(totals.outstanding)} outstanding`
                : 'No PGs'}
          </span>
        }
      >
        <thead className="bg-black/20">
          <tr className="border-b border-line">
            <SortTh id="pg" sortKey="name" sortState={sortState}>PG</SortTh>
            <SortTh id="collected" sortKey="pct" sortState={sortState}>Collected</SortTh>
            <SortTh id="expected" sortKey="expected" sortState={sortState} className="text-right">Expected</SortTh>
            <SortTh id="outstanding" sortKey="outstanding" sortState={sortState} className="text-right">Outstanding</SortTh>
            <SortTh id="overdue" sortKey="overdue" sortState={sortState} className="text-right">Overdue tenants</SortTh>
            <th className="th w-8" />
          </tr>
        </thead>
        <tbody className={loading && data ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !data ? (
            <SkeletonRows cols={6} />
          ) : (
            sortState.sorted.map((r) => (
              <tr
                key={r.id}
                onClick={() => setParam({ open: String(r.id) })}
                title={`Open ${r.name}`}
                className={`group cursor-pointer border-b border-line last:border-0 hover:bg-white/[0.03] ${String(r.id) === openId ? 'bg-white/[0.05]' : ''}`}
              >
                <td className="td">
                  <div className="max-w-[240px] truncate font-bold text-white" title={r.name}>{r.name}</div>
                  <div className="mt-0.5 text-xs text-zinc-400">{r.city || '—'}</div>
                </td>
                <td className="td">
                  <div className="flex items-center gap-3">
                    <div className="h-1.5 w-[clamp(8rem,22vw,18rem)] overflow-hidden rounded-full bg-zinc-700/60">
                      <div className={`h-full rounded-full ${barTone(r.pct)}`} style={{ width: `${Math.min(100, r.pct)}%` }} />
                    </div>
                    <span className="w-11 text-xs font-bold tabular-nums text-zinc-100">{pctLabel(r.pct)}</span>
                  </div>
                  <div className="mt-1 text-xs tabular-nums text-zinc-400">{inr(r.collected)}</div>
                </td>
                <td className="td text-right font-semibold tabular-nums text-zinc-100">{inr(r.expected)}</td>
                <td className={`td text-right font-bold tabular-nums ${r.outstanding ? 'text-white' : 'text-zinc-500'}`}>{r.outstanding ? inr(r.outstanding) : '—'}</td>
                <td className={`td text-right font-bold tabular-nums ${r.overdue ? 'text-red-300' : 'text-zinc-500'}`}>
                  {r.overdue ? (
                    <button
                      onClick={(e) => { e.stopPropagation(); navigate(`/tenants?pg=${r.id}&rent=overdue`) }}
                      title={`List the overdue tenants of ${r.name}`}
                      className="underline decoration-red-300/40 underline-offset-2 hover:text-red-200"
                    >
                      {fmt(r.overdue)}
                    </button>
                  ) : '—'}
                </td>
                <td className="td text-right text-zinc-500 group-hover:text-lime">→</td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr>
              <td colSpan={6} className="td py-12 text-center text-zinc-400">
                {allRows.length ? 'No PGs match these filters.' : `No rent expected in ${month}.`}
              </td>
            </tr>
          )}
        </tbody>
      </TableShell>

      {openId && <PgDetail id={openId} month={monthParam(month)} onClose={() => setParam({ open: '' })} />}
    </div>
  )
}
