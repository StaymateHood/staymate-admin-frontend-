import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import PgDetail from '../components/PgDetail.jsx'
import { CopyLinkButton, ExportButton, PageHeader, Pill, Progress, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import { ErrorBar, Pager, SUBSCRIPTION_OPTIONS, SkeletonRows, inr, monthParam, prettyPhone, subscriptionInfo, useApiList, useDebounced, useUrlFilters } from '../components/list.jsx'

function listingInfo(p) {
  if (!Number(p.is_active)) return { label: 'Inactive', tone: 'gray' }
  if (!Number(p.is_verified)) return { label: 'Waiting for review', tone: 'amber' }
  return { label: 'Live', tone: 'green' }
}

// Flatten one API row into what the table needs.
function toRow(p) {
  const sub = subscriptionInfo(p.subscription)
  const listing = listingInfo(p)
  const bedsTotal = Number(p.beds_total) || 0
  const bedsFilled = Number(p.beds_filled) || 0
  const collected = Number(p.rent_collected) || 0
  const expected = Number(p.rent_expected) || 0
  return {
    id: p.property_id,
    name: p.name || `PG #${p.property_id}`,
    type: p.pg_type || '',
    area: p.area || '',
    address: p.address || '',
    city: p.city || '',
    state: p.state || '',
    verified: Number(p.is_verified) === 1,
    rating: Number(p.rating) || 0,
    reviews: Number(p.review_count) || 0,
    ownerName: p.owner?.name || '',
    ownerPhone: p.owner?.phone || '',
    ownerId: p.owner?.owner_id,
    bedsTotal,
    bedsFilled,
    occupancy: bedsTotal ? bedsFilled / bedsTotal : 0,
    collected,
    expected,
    subLabel: sub.label,
    subTone: sub.tone,
    subNote: sub.note,
    listing: listing.label,
    listingTone: listing.tone,
    createdAt: p.created_at,
  }
}

export default function PGs() {
  const { month } = useOutletContext()
  const [params, setParam] = useUrlFilters()

  const city = params.get('city') || ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())
  const [listing, setListing] = useState('all')
  const [sub, setSub] = useState('all')
  const [selected, setSelected] = useState(new Set())
  const openId = params.get('open') || ''
  const openPg = (id) => setParam({ open: String(id) })

  // Searching starts again from page 1; the search text is kept in the URL.
  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search, page: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const { data, loading, error, reload } = useApiList('/pgs/pg_list.php', { city, page, limit, search, month: monthParam(month) }, '/pgs')
  useEffect(() => setSelected(new Set()), [data])

  const allRows = useMemo(() => (data?.pgs || []).map(toRow), [data])

  // Listing / subscription / text filters narrow the rows on the current page.
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return allRows.filter(
      (r) =>
        (listing === 'all' || r.listing === listing) &&
        (sub === 'all' || r.subLabel === sub) &&
        (!s || [r.name, String(r.id), r.area, r.address, r.city, r.ownerName, r.ownerPhone].some((v) => v.toLowerCase().includes(s))),
    )
  }, [allRows, listing, sub, q])

  const sortState = useSort(rows, { id: 'pg', key: 'name', dir: 'asc' })
  const pg = data?.pagination || { page, limit, total: 0, total_pages: 1 }
  const cities = data?.cities || []
  const cityOptions = city && !cities.includes(city) ? [city, ...cities] : cities

  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + allRows.length)
  const narrowed = rows.length !== allRows.length

  const exportRows = rows.map((r) => ({
    property_id: r.id, name: r.name, type: r.type, city: r.city, state: r.state, address: r.address,
    owner: r.ownerName, owner_phone: r.ownerPhone, beds_filled: r.bedsFilled, beds_total: r.bedsTotal,
    rent_collected: r.collected, rent_expected: r.expected, subscription: r.subLabel, listing: r.listing,
  }))

  return (
    <div>
      <PageHeader
        title="PGs"
        subtitle="Every property on Urnest. Open one to see rooms, photos, tenants, subscription and history."
        actions={<><ExportButton rows={exportRows} filename={`pgs-page-${pg.page}.csv`} /><CopyLinkButton /></>}
      />

      <div className="mb-3 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search PG name, ID, area, owner or phone" />
        <Select value={city || 'all'} onChange={(v) => setParam({ city: v === 'all' ? '' : v, page: '' })} options={[['all', 'All cities'], ...cityOptions]} />
        <Select value={listing} onChange={setListing} options={[['all', 'Any listing status'], 'Live', 'Waiting for review', 'Inactive']} />
        <Select value={sub} onChange={setSub} options={[['all', 'Any subscription'], ...SUBSCRIPTION_OPTIONS]} />
      </div>

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {loading && !data ? 'Loading PGs…' : pg.total ? `Showing ${from}–${to} of ${pg.total} PGs` : 'No PGs'}
              {narrowed && ` · ${rows.length} match your filters on this page`}
              {selected.size ? ` · ${selected.size} selected` : ''}
            </span>
            <div className="flex items-center gap-3">
              <Select value={String(limit)} onChange={(v) => setParam({ limit: v === '25' ? '' : v, page: '' })} options={[['25', '25 per page'], ['50', '50 per page'], ['100', '100 per page']]} />
              <Pager page={pg.page || page} totalPages={pg.total_pages || 1} onPage={(p) => setParam({ page: p > 1 ? String(p) : '' })} />
            </div>
          </div>
        }
      >
        <thead className="bg-black/20">
          <tr className="border-b border-line">
            <th className="th w-10">
              <input type="checkbox" className="checkbox" checked={allChecked} onChange={() => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)))} />
            </th>
            <SortTh id="pg" sortKey="name" sortState={sortState}>PG</SortTh>
            <SortTh id="location" sortKey="city" sortState={sortState}>Location</SortTh>
            <SortTh id="owner" sortKey="ownerName" sortState={sortState}>Owner</SortTh>
            <SortTh id="beds" sortKey="occupancy" sortState={sortState}>Beds filled</SortTh>
            <SortTh id="rent" sortKey="collected" sortState={sortState} className="text-right">Rent collected</SortTh>
            <SortTh id="sub" sortKey="subLabel" sortState={sortState}>Subscription</SortTh>
            <SortTh id="listing" sortState={sortState}>Listing</SortTh>
            <th className="th" />
          </tr>
        </thead>
        <tbody className={loading && data ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !data ? (
            <SkeletonRows cols={9} />
          ) : (
            sortState.sorted.map((p) => (
              <tr
                key={p.id}
                onClick={() => openPg(p.id)}
                className={`cursor-pointer border-b border-line last:border-0 hover:bg-white/[0.03] ${String(p.id) === openId ? 'bg-white/[0.05]' : ''}`}
              >
                <td className="td" onClick={(e) => e.stopPropagation()}><input type="checkbox" className="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} /></td>
                <td className="td">
                  <div className="flex items-center gap-1.5 font-bold text-white">
                    <span className="max-w-[220px] truncate" title={p.name}>{p.name}</span>
                    {p.verified && (
                      <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-lime" title="Verified">
                        <Icon name="check" className="h-2.5 w-2.5 text-[#04140a]" strokeWidth={3.5} />
                      </span>
                    )}
                    {p.reviews > 0 && <span className="text-[11px] font-semibold text-yellow-400" title={`${p.reviews} review${p.reviews > 1 ? 's' : ''}`}>★ {p.rating.toFixed(1)}</span>}
                  </div>
                  <div className="mt-0.5 text-xs text-zinc-400"><span className="font-mono">#{p.id}</span>{p.type && ` · ${p.type}`}</div>
                </td>
                <td className="td">
                  <div className="max-w-[200px] truncate font-semibold text-white" title={p.address}>{p.area || p.address.split(',').slice(0, 2).join(',').trim() || '—'}</div>
                  <div className="mt-0.5 text-xs text-zinc-400">{[p.city, p.state].filter(Boolean).join(', ') || '—'}</div>
                </td>
                <td className="td">
                  <div className={`font-semibold ${p.ownerName ? 'text-white' : 'text-zinc-500'}`}>{p.ownerName || 'No name'}</div>
                  <div className="mt-0.5 text-xs tabular-nums text-zinc-400">{prettyPhone(p.ownerPhone) || '—'}</div>
                </td>
                <td className="td">
                  {p.bedsTotal ? (
                    <div className="flex items-center gap-2">
                      <span className="w-12 text-xs font-bold tabular-nums">{p.bedsFilled}/{p.bedsTotal}</span>
                      <Progress value={p.occupancy * 100} />
                    </div>
                  ) : (
                    <span className="text-xs text-zinc-500">No beds added</span>
                  )}
                </td>
                <td className="td text-right">
                  <div className="font-bold tabular-nums text-white">{inr(p.collected)}</div>
                  <div className="mt-0.5 text-xs text-zinc-400">
                    {p.expected ? `${Math.round((p.collected / p.expected) * 100)}% of ${inr(p.expected)}` : 'Nothing due'}
                  </div>
                </td>
                <td className="td">
                  <Pill tone={p.subTone}>{p.subLabel}</Pill>
                  {p.subNote && <div className="mt-1 text-xs text-zinc-400">{p.subNote}</div>}
                </td>
                <td className="td"><Pill tone={p.listingTone}>{p.listing}</Pill></td>
                <td className="td text-right"><button className="btn-ghost" onClick={(e) => { e.stopPropagation(); openPg(p.id) }}>Open</button></td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr>
              <td colSpan={9} className="td py-12 text-center text-zinc-400">
                {allRows.length ? 'No PGs on this page match these filters.' : city ? `No PGs found in ${city}.` : 'No PGs found.'}
              </td>
            </tr>
          )}
        </tbody>
      </TableShell>

      {openId && <PgDetail id={openId} month={monthParam(month)} onClose={() => setParam({ open: '' })} />}
    </div>
  )
}
