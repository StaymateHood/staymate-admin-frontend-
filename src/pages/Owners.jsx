import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { API_BASE } from '../api.js'
import Icon from '../components/Icon.jsx'
import OwnerDetail from '../components/OwnerDetail.jsx'
import { CopyLinkButton, ExportButton, PageHeader, Pill, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import {
  ErrorBar, Pager, SUBSCRIPTION_OPTIONS, SkeletonRows, monthParam, parseDate, prettyPhone, shortDate,
  subscriptionInfo, timeAgo, titleCase, useApiList, useDebounced, useUrlFilters,
} from '../components/list.jsx'

// Backend kyc.status -> pill label, tone and a short note
function kycInfo(k = {}) {
  const status = String(k?.status || 'not_started').toLowerCase()
  switch (status) {
    case 'verified':
    case 'approved':
      return { label: 'KYC verified', tone: 'green', note: k.verified_at ? `Verified ${shortDate(k.verified_at)}` : '' }
    case 'pending':
    case 'submitted':
    case 'in_review':
      return { label: 'KYC to review', tone: 'amber', note: k.submitted_at ? `Sent ${shortDate(k.submitted_at)}` : '' }
    case 'rejected':
    case 'failed':
      return { label: 'KYC rejected', tone: 'red', note: '' }
    case 'not_started':
      return { label: 'Not started', tone: 'gray', note: '' }
    default:
      return { label: titleCase(status), tone: 'gray', note: '' }
  }
}

function accountInfo(status) {
  const s = String(status || '').toLowerCase()
  if (s === 'active') return { label: 'Active', tone: 'green' }
  if (['blocked', 'suspended', 'banned', 'disabled'].includes(s)) return { label: titleCase(s), tone: 'red' }
  return { label: titleCase(s || 'unknown'), tone: 'gray' }
}

// Where "uploads/..." paths are served from. Set VITE_UPLOADS_BASE in .env once known; initials show if the image fails.
const UPLOADS_BASE = import.meta.env.VITE_UPLOADS_BASE || API_BASE
const imageUrl = (path) => (!path ? null : /^https?:\/\//.test(path) ? path : `${UPLOADS_BASE.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`)

function OwnerAvatar({ name, image }) {
  const [broken, setBroken] = useState(false)
  const initials = (name || '?').trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  if (image && !broken) {
    return <img src={image} alt="" onError={() => setBroken(true)} className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-lime/25" />
  }
  return <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-lime-deep/70 text-[11px] font-bold text-lime ring-1 ring-lime/25">{initials}</div>
}

function toRow(o) {
  const sub = subscriptionInfo(o.subscription)
  const kyc = kycInfo(o.kyc)
  const account = accountInfo(o.account_status)
  const pgs = Array.isArray(o.pgs) ? o.pgs : []
  const lastLogin = o.login?.last_login_at || null
  const lastApp = o.login?.last_app_at || null
  // Most recent of web login and app use, for sorting by activity.
  const lastSeen = Math.max(parseDate(lastLogin)?.getTime() || 0, parseDate(lastApp)?.getTime() || 0)
  return {
    id: o.owner_id,
    name: o.name || '',
    phone: o.phone || '',
    email: o.email || '',
    image: imageUrl(o.profile_image),
    pgs,
    pgCount: Number(o.pg_count) || pgs.length,
    cities: [...new Set(pgs.map((p) => p.city).filter(Boolean))],
    bedsTotal: Number(o.beds_total) || 0,
    bedsFilled: Number(o.beds_filled) || 0,
    subLabel: sub.label,
    subTone: sub.tone,
    subNote: sub.note,
    kycLabel: kyc.label,
    kycTone: kyc.tone,
    kycNote: kyc.note,
    accountLabel: account.label,
    accountTone: account.tone,
    lastLogin,
    lastApp,
    appPlatform: o.login?.last_app_platform || '',
    lastSeen,
    createdAt: o.created_at,
  }
}

export default function Owners() {
  const { month } = useOutletContext()
  const [params, setParam] = useUrlFilters()
  const openId = params.get('open') || ''

  const city = params.get('city') || ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())
  const [kyc, setKyc] = useState('all')
  const [sub, setSub] = useState('all')
  const [account, setAccount] = useState('all')

  // Searching starts again from page 1; the search text is kept in the URL.
  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search, page: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const { data, loading, error, reload } = useApiList('/owners/owner_list.php', { city, page, limit, search, month: monthParam(month) }, '/owners')

  const allRows = useMemo(() => (data?.owners || []).map(toRow), [data])

  // KYC / subscription / account / text filters narrow the rows on the current page.
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return allRows.filter(
      (r) =>
        (kyc === 'all' || r.kycLabel === kyc) &&
        (sub === 'all' || r.subLabel === sub) &&
        (account === 'all' || r.accountLabel === account) &&
        (!s || [r.name, String(r.id), r.phone, r.email, ...r.pgs.map((p) => p.name || '')].some((v) => v.toLowerCase().includes(s))),
    )
  }, [allRows, kyc, sub, account, q])

  const sortState = useSort(rows, { id: 'owner', key: 'name', dir: 'asc' })
  const pg = data?.pagination || { page, limit, total: 0, total_pages: 1 }
  const cities = data?.cities || []
  const cityOptions = city && !cities.includes(city) ? [city, ...cities] : cities
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + allRows.length)
  const narrowed = rows.length !== allRows.length

  const exportRows = rows.map((r) => ({
    owner_id: r.id, name: r.name, phone: r.phone, email: r.email, pg_count: r.pgCount,
    pgs: r.pgs.map((p) => p.name).join('; '), cities: r.cities.join('; '), beds_filled: r.bedsFilled, beds_total: r.bedsTotal,
    subscription: r.subLabel, kyc: r.kycLabel, last_login: r.lastLogin || '', last_app: r.lastApp || '', account: r.accountLabel,
  }))

  return (
    <div>
      <PageHeader
        title="Owners"
        subtitle="Owner accounts, their PGs, KYC and login activity."
        actions={<><ExportButton rows={exportRows} filename={`owners-page-${pg.page}.csv`} /><CopyLinkButton /></>}
      />

      <div className="mb-3 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search name, phone, email or PG" />
        <Select value={city || 'all'} onChange={(v) => setParam({ city: v === 'all' ? '' : v, page: '' })} options={[['all', 'All cities'], ...cityOptions]} />
        <Select value={kyc} onChange={setKyc} options={[['all', 'Any KYC'], 'KYC verified', 'KYC to review', 'Not started', 'KYC rejected']} />
        <Select value={sub} onChange={setSub} options={[['all', 'Any subscription'], ...SUBSCRIPTION_OPTIONS]} />
        <Select value={account} onChange={setAccount} options={[['all', 'Active and blocked'], 'Active', 'Blocked']} />
      </div>

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {loading && !data ? 'Loading owners…' : pg.total ? `Showing ${from}–${to} of ${pg.total} owners` : 'No owners'}
              {narrowed && ` · ${rows.length} match your filters on this page`}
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
            <SortTh id="owner" sortKey="name" sortState={sortState}>Owner</SortTh>
            <th className="th">Contact</th>
            <SortTh id="pgs" sortKey="pgCount" sortState={sortState}>PGs</SortTh>
            <SortTh id="beds" sortKey="bedsTotal" sortState={sortState} className="text-right">Beds</SortTh>
            <SortTh id="sub" sortKey="subLabel" sortState={sortState}>Subscription</SortTh>
            <SortTh id="kyc" sortKey="kycLabel" sortState={sortState}>KYC</SortTh>
            <SortTh id="login" sortKey="lastSeen" sortState={sortState}>Last login</SortTh>
            <th className="th">Account</th>
          </tr>
        </thead>
        <tbody className={loading && data ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !data ? (
            <SkeletonRows cols={8} />
          ) : (
            sortState.sorted.map((o) => (
              <tr
                key={o.id}
                onClick={() => setParam({ open: String(o.id) })}
                className={`cursor-pointer border-b border-line last:border-0 hover:bg-white/[0.03] ${String(o.id) === openId ? 'bg-white/[0.05]' : ''}`}
              >
                <td className="td">
                  <div className="flex items-center gap-3">
                    <OwnerAvatar name={o.name} image={o.image} />
                    <div>
                      <div className={`font-bold ${o.name ? 'text-white' : 'text-zinc-500'}`}>{o.name || 'No name'}</div>
                      <div className="mt-0.5 font-mono text-[11.5px] text-zinc-400">#{o.id}</div>
                    </div>
                  </div>
                </td>
                <td className="td">
                  <div className="font-semibold tabular-nums text-white">{prettyPhone(o.phone) || '—'}</div>
                  <div className="mt-0.5 max-w-[220px] truncate text-xs text-zinc-400" title={o.email}>{o.email || 'No email'}</div>
                </td>
                <td className="td">
                  {o.pgs.length ? (
                    <div title={o.pgs.map((p) => p.name).join('\n')}>
                      {o.pgs.slice(0, 2).map((p) => (
                        <div key={p.property_id} className="flex max-w-[220px] items-center gap-1.5 font-semibold text-white">
                          <span className="truncate">{p.name}</span>
                          {Number(p.is_verified) === 1 && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime" title="Verified" />}
                        </div>
                      ))}
                      <div className="mt-0.5 text-xs text-zinc-400">
                        {o.pgs.length > 2 && <span className="font-semibold text-zinc-300">+{o.pgs.length - 2} more · </span>}
                        {o.cities.join(', ') || '—'}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-zinc-500">No PGs yet</span>
                  )}
                </td>
                <td className="td text-right">
                  <div className="font-bold tabular-nums">{o.bedsTotal}</div>
                  {o.bedsTotal > 0 && <div className="mt-0.5 text-xs text-zinc-400">{o.bedsFilled} filled</div>}
                </td>
                <td className="td">
                  <Pill tone={o.subTone}>{o.subLabel}</Pill>
                  {o.subNote && <div className="mt-1 text-xs text-zinc-400">{o.subNote}</div>}
                </td>
                <td className="td">
                  <Pill tone={o.kycTone}>{o.kycLabel}</Pill>
                  {o.kycNote && <div className="mt-1 text-xs text-zinc-400">{o.kycNote}</div>}
                </td>
                <td className="td">
                  <div className={`font-semibold ${o.lastLogin ? 'text-zinc-200' : 'text-zinc-500'}`}>{timeAgo(o.lastLogin) || 'Never'}</div>
                  {o.lastApp && (
                    <div className="mt-0.5 text-xs text-zinc-400">
                      App{o.appPlatform && ` · ${titleCase(o.appPlatform)}`} · {timeAgo(o.lastApp)}
                    </div>
                  )}
                </td>
                <td className="td"><Pill tone={o.accountTone}>{o.accountLabel}</Pill></td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr>
              <td colSpan={8} className="td py-12 text-center text-zinc-400">
                {allRows.length ? 'No owners on this page match these filters.' : city ? `No owners found in ${city}.` : 'No owners found.'}
              </td>
            </tr>
          )}
        </tbody>
      </TableShell>

      {openId && <OwnerDetail ownerId={openId} onClose={() => setParam({ open: '' })} />}
    </div>
  )
}
