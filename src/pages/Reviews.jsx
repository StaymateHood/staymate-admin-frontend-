import { useEffect, useMemo, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { CopyLinkButton, ExportButton, PageHeader, Pill, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import { ErrorBar, Pager, SkeletonRows, parseDate, prettyPhone, timeAgo, useApiList, useDebounced, useUrlFilters } from '../components/list.jsx'

const TABS = [
  ['flagged', 'Flagged'],
  ['published', 'Published'],
  ['hidden', 'Hidden'],
  ['all', 'All'],
]

const num = (v) => Number(v) || 0
const clean = (s) => String(s ?? '').trim()
const fmt = (n) => num(n).toLocaleString('en-IN')
// 4.70000000000000017 -> "4.7", 5 -> "5"
const rating = (v) => String(Math.round(num(v) * 10) / 10)

function flagsOf(r) {
  const flags = []
  if (num(r.contains_phone)) flags.push('Contains a phone number')
  if (num(r.contains_link)) flags.push('Contains a link')
  if (num(r.never_stayed)) flags.push('Posted by someone who never stayed')
  return flags
}

const STATUS = {
  published: ['Published', 'green'],
  flagged: ['Flagged', 'amber'],
  hidden: ['Hidden', 'gray'],
}

function toRow(r) {
  const status = clean(r.admin_status || r.status).toLowerCase()
  const [statusLabel, statusTone] = STATUS[status] || [status || 'Unknown', 'gray']
  return {
    id: r.review_id,
    text: clean(r.review),
    overall: num(r.overall_rating),
    food: num(r.food_rating),
    cleanliness: num(r.cleanliness_rating),
    maintenance: num(r.maintenance_rating),
    posted: r.posted_at,
    postedTs: parseDate(r.posted_at)?.getTime() || 0,
    reviewer: clean(r.reviewer_name),
    phone: clean(r.reviewer_phone),
    userId: r.user_id,
    verified: num(r.verified_stay) === 1,
    propertyId: r.property_id,
    pg: clean(r.pg_name),
    city: clean(r.city),
    status,
    statusLabel,
    statusTone,
    flags: flagsOf(r),
    ownerReply: clean(r.owner_reply || r.reply),
  }
}

function Stars({ value }) {
  const full = Math.round(num(value))
  return (
    <span className="inline-flex items-center gap-1.5" title={`${rating(value)} out of 5`}>
      <span className="text-[0.8125rem] leading-none tracking-[0.05em]">
        <span className="text-yellow-400">{'★'.repeat(full)}</span>
        <span className="text-zinc-600">{'★'.repeat(Math.max(0, 5 - full))}</span>
      </span>
      <span className="text-xs font-bold tabular-nums text-zinc-300">{rating(value)}</span>
    </span>
  )
}

// Moderation buttons are shown for the layout but stay disabled until their APIs exist.
const SOON = 'Not connected yet: this action needs its API'
const btn = 'rounded-md px-2.5 py-1 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-60'

export default function Reviews() {
  const [params, setParam] = useUrlFilters()
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'flagged'
  const stars = params.get('rating') || ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())
  const [selected, setSelected] = useState(new Set())

  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search, page: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const { data, loading, error, reload } = useApiList('/reviews/review_list.php', { tab, search, rating: stars, page, limit }, '/reviews')
  useEffect(() => setSelected(new Set()), [data])

  const counts = data?.tab_counts || {}
  const fresh = data && (!data.tab || data.tab === tab)
  const allRows = useMemo(() => (fresh ? data.reviews || [] : []).map(toRow), [data, fresh])

  // The server filters by tab, rating and search; this repeats them on the current page in case it does not.
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return allRows.filter(
      (r) =>
        (tab === 'all' || r.status === tab) &&
        (!stars || Math.round(r.overall) === Number(stars)) &&
        (!s || [r.text, r.reviewer, r.pg, r.city, r.phone, String(r.id)].some((v) => String(v || '').toLowerCase().includes(s))),
    )
  }, [allRows, tab, stars, q])

  const sortState = useSort(rows, { id: 'posted', key: 'postedTs', dir: 'desc' })
  const pg = data?.pagination || { page, limit, total: 0, total_pages: 1 }
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + allRows.length)
  const narrowed = fresh && rows.length !== allRows.length
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  const exportRows = rows.map((r) => ({
    review_id: r.id, status: r.statusLabel, rating: rating(r.overall), food: r.food, cleanliness: r.cleanliness, maintenance: r.maintenance,
    review: r.text, pg: r.pg, city: r.city, reviewer: r.reviewer, phone: r.phone, verified_stay: r.verified ? 'yes' : 'no',
    flags: r.flags.join('; '), posted: r.posted || '',
  }))

  return (
    <div>
      <PageHeader
        title="Reviews"
        subtitle="What tenants say about PGs. Flagged reviews stay live until you publish or hide them."
        actions={<><ExportButton rows={exportRows} filename={`reviews-${tab}-page-${pg.page}.csv`} /><CopyLinkButton /></>}
      />

      <div className="flex gap-1 border-b border-line">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => k !== tab && setParam({ tab: k === 'flagged' ? '' : k, page: '' })}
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
        <SearchInput value={q} onChange={setQ} placeholder="Search review text, name or PG" />
        <Select
          value={stars || 'all'}
          onChange={(v) => setParam({ rating: v === 'all' ? '' : v, page: '' })}
          options={[['all', 'Any rating'], ['5', '5 stars'], ['4', '4 stars'], ['3', '3 stars'], ['2', '2 stars'], ['1', '1 star']]}
        />
      </div>

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {loading && !fresh ? 'Loading reviews…' : pg.total ? `Showing ${from}–${to} of ${fmt(pg.total)} reviews` : 'No reviews'}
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
            <th className="th w-10"><input type="checkbox" className="checkbox" checked={allChecked} onChange={() => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)))} /></th>
            <SortTh id="review" sortKey="overall" sortState={sortState}>Review</SortTh>
            <SortTh id="pg" sortKey="pg" sortState={sortState}>PG</SortTh>
            <SortTh id="by" sortKey="reviewer" sortState={sortState}>By</SortTh>
            <SortTh id="posted" sortKey="postedTs" sortState={sortState}>Posted</SortTh>
            <th className="th" />
          </tr>
        </thead>
        <tbody className={loading && fresh ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !fresh ? (
            <SkeletonRows cols={6} />
          ) : (
            sortState.sorted.map((r) => (
              <tr key={r.id} className="border-b border-line align-top last:border-0 hover:bg-white/[0.03]">
                <td className="td pt-4"><input type="checkbox" className="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} /></td>
                <td className="td !whitespace-normal">
                  <Stars value={r.overall} />
                  <div className={`mt-1 max-w-[520px] text-[0.8125rem] ${r.text ? 'font-semibold text-white' : 'italic text-zinc-500'}`}>
                    {r.text || 'Rating only, no written review'}
                  </div>
                  <div className="mt-1 text-xs text-zinc-400">Food {rating(r.food)} · Cleanliness {rating(r.cleanliness)} · Maintenance {rating(r.maintenance)}</div>
                  {r.flags.map((f) => <div key={f} className="mt-0.5 text-xs font-semibold text-red-300">{f}</div>)}
                  {r.ownerReply && <div className="mt-1 text-xs text-zinc-400">Owner replied: “{r.ownerReply}”</div>}
                </td>
                <td className="td">
                  <div className={`max-w-[200px] truncate font-semibold ${r.pg ? 'text-white' : 'text-zinc-500'}`} title={r.pg}>{r.pg || `PG #${r.propertyId ?? '—'}`}</div>
                  <div className="mt-0.5 text-xs text-zinc-400">{r.city || (r.pg ? '—' : 'PG not found')}</div>
                </td>
                <td className="td">
                  <div className={`font-semibold ${r.reviewer ? 'text-white' : 'text-zinc-500'}`}>{r.reviewer || `User #${r.userId ?? '—'}`}</div>
                  <div className={`mt-0.5 text-xs ${r.verified ? 'text-lime' : 'text-zinc-400'}`}>{r.verified ? 'Verified stay' : 'Stay not verified'}</div>
                  {r.phone && <div className="mt-0.5 font-mono text-xs text-zinc-500">{prettyPhone(r.phone)}</div>}
                </td>
                <td className="td">
                  <div className="font-semibold text-zinc-200">{timeAgo(r.posted) || '—'}</div>
                  {tab === 'all' && <div className="mt-1"><Pill tone={r.statusTone}>{r.statusLabel}</Pill></div>}
                </td>
                <td className="td">
                  <div className="flex justify-end gap-1.5">
                    {r.status !== 'published' && <button disabled title={SOON} className={`${btn} bg-lime text-[#04140a]`}>Publish</button>}
                    {r.status !== 'hidden' && <button disabled title={SOON} className={`${btn} border border-line2 bg-panel text-zinc-100`}>Hide</button>}
                  </div>
                </td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr>
              <td colSpan={6} className="td py-12 text-center text-zinc-400">
                {allRows.length ? 'No reviews on this page match these filters.' : tab === 'flagged' ? 'No flagged reviews. Nothing to moderate.' : 'No reviews match these filters.'}
              </td>
            </tr>
          )}
        </tbody>
      </TableShell>
    </div>
  )
}
