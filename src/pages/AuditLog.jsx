import { useEffect, useMemo, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { useAuth } from '../auth.jsx'
import { CopyLinkButton, ExportButton, PageHeader, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import { ErrorBar, Pager, SkeletonRows, parseDate, prettyPhone, shortDate, titleCase, useApiList, useDebounced, useUrlFilters } from '../components/list.jsx'

import { ChangeValues, PG_CHANGES_PATH, changeWhen, pgLink, toChange } from '../components/PgChanges.jsx'
const AUDIT_PATH = '/audit/audit_log.php'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fmt = (n) => (Number(n) || 0).toLocaleString('en-IN')

// "5 Dec, 12:42 am"
function when(d) {
  if (!d) return '—'
  const h = d.getHours()
  const t = `${String(h % 12 || 12).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
  return `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''}, ${t}`
}

// Readable names for the action keys the backend logs. Unknown keys fall back to "Some action".
const ACTIONS = {
  signed_in: 'Signed in',
  signed_out: 'Signed out',
  owner_call_logged: 'Logged a call',
  review_published: 'Published review',
  review_hidden: 'Hid review',
  review_reset: 'Moved review back to flagged',
  listing_approved: 'Approved listing',
  listing_rejected: 'Rejected listing',
  pg_suspended: 'Suspended PG',
  kyc_approved: 'Approved KYC',
  kyc_rejected: 'Rejected KYC',
  ticket_resolved: 'Resolved ticket',
  broadcast_sent: 'Sent broadcast',
}
const actionLabel = (a) => ACTIONS[a] || titleCase(String(a || 'unknown action'))

const TYPES = { admin: 'Admin', owner: 'Owner', review: 'Review', pg: 'PG', property: 'PG', tenant: 'Tenant', ticket: 'Ticket', booking: 'Booking', subscription: 'Subscription', broadcast: 'Broadcast' }
const typeLabel = (t) => TYPES[String(t || '').toLowerCase()] || titleCase(String(t || ''))

const OUTCOME = { answered: 'Answered', busy: 'Busy', no_answer: 'No answer', not_reachable: 'Not reachable', call_back: 'Asked to call back' }

// Turn the details object into a short line. "sample" and empty values are left out.
function detailLine(action, d) {
  if (!d || typeof d !== 'object') return d ? String(d) : ''
  const parts = []
  if (d.outcome) parts.push(OUTCOME[d.outcome] || titleCase(d.outcome))
  if (d.follow_up_date) parts.push(`follow up ${shortDate(d.follow_up_date) || d.follow_up_date}`)
  if (d.role && action === 'signed_in') parts.push(`as ${titleCase(d.role)}`)
  Object.entries(d).forEach(([k, v]) => {
    if (['sample', 'outcome', 'follow_up_date', 'role', 'call_id'].includes(k) || v === null || v === '' || typeof v === 'object') return
    parts.push(`${titleCase(k)}: ${v}`)
  })
  return parts.join(' · ')
}

const isPhone = (s) => /^\d{10}$/.test(String(s || ''))

function toRow(e, myPhone) {
  const at = parseDate(e.created_at)
  const type = String(e.record_type || '').toLowerCase()
  const recId = e.record_id == null ? '' : String(e.record_id)
  const adminPhone = String(e.admin_phone || '')
  return {
    id: e.audit_id,
    at,
    atTs: at?.getTime() || 0,
    adminPhone,
    admin: adminPhone ? (adminPhone === myPhone ? 'You' : prettyPhone(adminPhone)) : 'System',
    actionKey: e.action || '',
    action: actionLabel(e.action),
    detail: detailLine(e.action, e.details),
    sample: Boolean(e.details?.sample),
    record: (e.record_name || '').trim() || (type === 'admin' && isPhone(recId) ? prettyPhone(recId) : ''),
    type: typeLabel(type),
    recId: type === 'admin' && isPhone(recId) ? '' : recId ? `#${recId}` : '',
    ip: e.ip_address || '',
  }
}

function AdminEntries({ tabs }) {
  const { user } = useAuth()
  const [params, setParam] = useUrlFilters()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const action = params.get('action') || ''
  const admin = params.get('admin') || ''
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())

  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search, page: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const { data, loading, error, reload } = useApiList(AUDIT_PATH, { search, action, admin, page, limit }, '/audit')

  const allRows = useMemo(() => (data?.entries || []).map((e) => toRow(e, user?.phone)), [data, user?.phone])

  // Action and admin are also checked here in case the server ignores those params.
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return allRows.filter(
      (r) =>
        (!action || r.actionKey === action) &&
        (!admin || r.adminPhone === admin) &&
        (!s || [r.admin, r.adminPhone, r.action, r.record, r.type, r.recId, r.detail].some((v) => String(v).toLowerCase().includes(s))),
    )
  }, [allRows, action, admin, q])

  const actionOptions = (data?.actions || []).map((a) => [a.action, `${actionLabel(a.action)} (${fmt(a.total)})`])
  if (action && !actionOptions.some(([k]) => k === action)) actionOptions.unshift([action, actionLabel(action)])
  const adminOptions = (data?.admins || []).map((p) => [String(p), String(p) === user?.phone ? `You (${prettyPhone(p)})` : prettyPhone(String(p))])
  if (admin && !adminOptions.some(([k]) => k === admin)) adminOptions.unshift([admin, prettyPhone(admin)])

  const sortState = useSort(rows, { id: 'when', key: 'atTs', dir: 'desc' })
  const pg = data?.pagination || { page, limit, total: allRows.length, total_pages: 1 }
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + allRows.length)
  const filtered = Boolean(q || action || admin)

  const exportRows = rows.map((r) => ({
    audit_id: r.id, when: r.at ? r.at.toISOString() : '', admin_phone: r.adminPhone, action: r.action, details: r.detail,
    record: r.record, record_type: r.type, record_id: r.recId.replace('#', ''), ip_address: r.ip,
  }))

  return (
    <div>
      <PageHeader
        title="Audit log"
        subtitle="Who changed what, and when. Entries cannot be edited or deleted."
        actions={<><ExportButton rows={exportRows} filename={`audit-log-page-${pg.page}.csv`} /><CopyLinkButton /></>}
      />
      {tabs}

      <div className="mb-3 mt-4 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search admin, action, PG, tenant or ID" />
        <Select value={action || 'all'} onChange={(v) => setParam({ action: v === 'all' ? '' : v, page: '' })} options={[['all', 'Every action'], ...actionOptions]} />
        <Select value={admin || 'all'} onChange={(v) => setParam({ admin: v === 'all' ? '' : v, page: '' })} options={[['all', 'Every admin'], ...adminOptions]} />
      </div>

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {loading && !data ? 'Loading entries…' : pg.total ? `${fmt(from)}–${fmt(to)} of ${fmt(pg.total)}` : 'No entries'}
              {rows.length !== allRows.length && ` · ${rows.length} match on this page`}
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
            <SortTh id="when" sortKey="atTs" sortState={sortState}>When</SortTh>
            <SortTh id="admin" sortKey="admin" sortState={sortState}>Admin</SortTh>
            <SortTh id="action" sortKey="action" sortState={sortState}>Action</SortTh>
            <th className="th">Record</th>
          </tr>
        </thead>
        <tbody className={loading && data ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !data ? (
            <SkeletonRows cols={4} />
          ) : (
            sortState.sorted.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
                <td className="td">
                  <div className="font-mono text-[0.8125rem] text-zinc-200">{when(r.at)}</div>
                  {r.ip && <div className="mt-0.5 font-mono text-[0.6875rem] text-zinc-500" title="IP address">{r.ip}</div>}
                </td>
                <td className="td">
                  <span className={r.admin === 'You' ? 'font-semibold text-lime' : 'text-zinc-100'}>{r.admin}</span>
                  {r.admin === 'You' && <div className="mt-0.5 font-mono text-xs text-zinc-500">{prettyPhone(r.adminPhone)}</div>}
                </td>
                <td className="td !whitespace-normal">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{r.action}</span>
                    {r.sample && <span className="rounded bg-white/[0.06] px-1.5 py-px text-[0.625rem] font-bold uppercase tracking-wide text-zinc-400" title="Sample entry created by the backend">Sample</span>}
                  </div>
                  {r.detail && <div className="mt-0.5 max-w-[420px] text-xs text-zinc-400">{r.detail}</div>}
                </td>
                <td className="td">
                  <div className={`max-w-[280px] truncate ${r.record ? 'text-zinc-100' : 'text-zinc-500'}`} title={r.record}>{r.record || '—'}</div>
                  {(r.type || r.recId) && <div className="mt-0.5 font-mono text-xs text-zinc-500">{[r.type, r.recId].filter(Boolean).join(' · ')}</div>}
                </td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr>
              <td colSpan={4} className="td py-12 text-center text-zinc-400">{filtered ? 'No entries match these filters.' : 'No admin activity yet.'}</td>
            </tr>
          )}
        </tbody>
      </TableShell>
    </div>
  )
}

const AREA_OPTIONS = [['all', 'PG pricing and rooms'], ['pg', 'PG pricing only'], ['room', 'Rooms only']]
const TYPE_OPTIONS = [['all', 'Any change'], ['added', 'Added'], ['updated', 'Changed'], ['removed', 'Removed']]

// Owner edits to prices and rooms, from pg_changes.php. ?pg= narrows it to one PG (sent as property_id).
function PgChangesView({ tabs }) {
  const [params, setParam] = useUrlFilters()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const pgId = params.get('pg') || ''
  const area = params.get('area') || ''
  const type = params.get('type') || ''
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())

  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search, page: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const { data, loading, error, reload } = useApiList(PG_CHANGES_PATH, { property_id: pgId, area, change_type: type, search, page, limit }, '/audit?view=pg')
  const allRows = useMemo(() => (data?.changes || []).map(toChange), [data])

  // Remember every PG seen so the PG filter keeps its options after narrowing to one.
  const [seenPgs, setSeenPgs] = useState({})
  useEffect(() => {
    if (!allRows.length) return
    setSeenPgs((prev) => {
      const next = { ...prev }
      allRows.forEach((r) => { if (r.propertyId) next[r.propertyId] = r.pgName })
      return next
    })
  }, [allRows])
  const pgOptions = Object.entries(seenPgs).sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => [id, `${name} (#${id})`])
  if (pgId && !seenPgs[pgId]) pgOptions.unshift([pgId, `PG #${pgId}`])

  // Also filtered here in case the server ignores area, change_type or search.
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return allRows.filter(
      (r) =>
        (!area || r.area === area) &&
        (!type || r.type === type || (type === 'removed' && r.type === 'deleted')) &&
        (!s || [r.pgName, r.propertyId, r.title, r.field, r.oldValue, r.newValue, ...r.bySharing.map((b) => b.sharing)].some((v) => String(v ?? '').toLowerCase().includes(s))),
    )
  }, [allRows, area, type, q])

  const sortState = useSort(rows, { id: 'when', key: 'atTs', dir: 'desc' })
  const pg = data?.pagination || { page, limit, total: allRows.length, total_pages: 1 }
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + allRows.length)
  const filtered = Boolean(q || area || type || pgId)

  const exportRows = rows.map((r) => ({
    change_id: r.id, when: r.at ? r.at.toISOString() : '', property_id: r.propertyId, pg_name: r.pgName, area: r.areaLabel,
    change: r.typeLabel, what: r.title, old_value: r.oldValue, new_value: r.newValue,
    by_sharing: r.bySharing.map((b) => `${b.sharing}: ${b.old} -> ${b.new}`).join('; '),
  }))

  return (
    <div>
      <PageHeader
        title="Audit log"
        subtitle="Price and room changes owners made to their PGs."
        actions={<><ExportButton rows={exportRows} filename={`pg-changes-page-${pg.page}.csv`} /><CopyLinkButton /></>}
      />
      {tabs}

      <div className="mb-3 mt-4 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search PG, room, field or amount" />
        <Select value={pgId || 'all'} onChange={(v) => setParam({ pg: v === 'all' ? '' : v, page: '' })} options={[['all', 'Every PG'], ...pgOptions]} />
        <Select value={area || 'all'} onChange={(v) => setParam({ area: v === 'all' ? '' : v, page: '' })} options={AREA_OPTIONS} />
        <Select value={type || 'all'} onChange={(v) => setParam({ type: v === 'all' ? '' : v, page: '' })} options={TYPE_OPTIONS} />
      </div>

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {loading && !data ? 'Loading changes…' : pg.total ? `${fmt(from)}–${fmt(to)} of ${fmt(pg.total)}` : 'No changes'}
              {rows.length !== allRows.length && ` · ${rows.length} match on this page`}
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
            <SortTh id="when" sortKey="atTs" sortState={sortState}>When</SortTh>
            <SortTh id="pg" sortKey="pgName" sortState={sortState}>PG</SortTh>
            <SortTh id="what" sortKey="title" sortState={sortState}>What changed</SortTh>
            <th className="th">Old → new</th>
          </tr>
        </thead>
        <tbody className={loading && data ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !data ? (
            <SkeletonRows cols={4} />
          ) : (
            sortState.sorted.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
                <td className="td">
                  <div className="font-mono text-[0.8125rem] text-zinc-200">{changeWhen(r.at)}</div>
                  <div className="mt-0.5 font-mono text-[0.6875rem] text-zinc-500">#{r.id}</div>
                </td>
                <td className="td">
                  <div className="max-w-[240px] truncate" title={r.pgName}>{pgLink(r)}</div>
                  {r.propertyId && <div className="mt-0.5 font-mono text-xs text-zinc-500">#{r.propertyId}</div>}
                </td>
                <td className="td !whitespace-normal">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${r.dot}`} />
                    <span className="font-bold text-white">{r.title}</span>
                  </div>
                  <div className="mt-0.5 pl-4 text-xs text-zinc-500">{[r.areaLabel, r.typeLabel].filter(Boolean).join(' · ')}</div>
                </td>
                <td className="td !whitespace-normal"><ChangeValues r={r} /></td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr>
              <td colSpan={4} className="td py-12 text-center text-zinc-400">{filtered ? 'No changes match these filters.' : 'No owner has changed prices or rooms yet.'}</td>
            </tr>
          )}
        </tbody>
      </TableShell>
    </div>
  )
}

const VIEWS = [['admin', 'Admin actions'], ['pg', 'PG changes']]

export default function AuditLog() {
  const [params, setParam] = useUrlFilters()
  const view = params.get('view') === 'pg' ? 'pg' : 'admin'
  const tabs = (
    <div className="flex gap-1 border-b border-line">
      {VIEWS.map(([k, label]) => (
        <button
          key={k}
          onClick={() => k !== view && setParam({ view: k === 'admin' ? '' : k, q: '', page: '', action: '', admin: '', pg: '', area: '', type: '' })}
          className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-bold transition ${view === k ? 'border-lime text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
  return view === 'pg' ? <PgChangesView key="pg" tabs={tabs} /> : <AdminEntries key="admin" tabs={tabs} />
}
