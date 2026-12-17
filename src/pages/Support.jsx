import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import { CopyLinkButton, ExportButton, PageHeader, Pill, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import { ErrorBar, Pager, SkeletonRows, parseDate, timeAgo, titleCase, useApiList, useDebounced, useUrlFilters } from '../components/list.jsx'

const PATH = '/support/support_list.php'
const NOT_CONNECTED = 'Not connected yet: this action needs its API'

const TABS = [
  ['open', 'Open'],
  ['resolved', 'Resolved'],
  ['all', 'All'],
]
const PRIORITY_RANK = { urgent: 4, high: 3, medium: 2, normal: 1, low: 0 }
const PRIORITIES = [['high', 'High'], ['medium', 'Medium'], ['normal', 'Normal'], ['low', 'Low']]
const priorityTone = (p) => (/urgent|high/.test(p) ? 'red' : /medium/.test(p) ? 'amber' : 'gray')
const statusTone = (s) => (/new|open|reopen/.test(s) ? 'red' : /progress|waiting|pending/.test(s) ? 'amber' : /resolv|clos|done/.test(s) ? 'green' : 'gray')

const fmt = (n) => (Number(n) || 0).toLocaleString('en-IN')
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fullDate = (d) => (d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours() % 12 || 12)}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'am' : 'pm'}` : '—')

function toRow(t) {
  const at = parseDate(t.opened_at)
  const priority = String(t.priority || '').trim()
  const status = String(t.status || '').trim()
  return {
    id: t.ticket_id,
    code: `TKT-${t.ticket_id}`,
    subject: String(t.subject || '').trim(),
    from: String(t.from_name || '').trim(),
    role: String(t.from_role || '').toLowerCase(),
    type: String(t.type || t.category || '').trim(),
    priority: priority || 'Normal',
    pRank: PRIORITY_RANK[priority.toLowerCase()] ?? 1,
    status: status || 'Open',
    assigned: String(t.assigned_to || '').trim(),
    at,
    atTs: at?.getTime() || 0,
  }
}

function Kpi({ label, value, foot, valueClass = 'text-white' }) {
  return (
    <div className="card min-w-0 p-4">
      <div className="text-xs font-semibold text-zinc-300">{label}</div>
      <div className={`mt-1.5 font-display text-[26px] font-bold leading-[1.15] tabular-nums ${valueClass}`}>{value}</div>
      <div className="mt-2 text-[0.7188rem] text-zinc-400">{foot}</div>
    </div>
  )
}

// Ticket side panel. Only the list fields exist so far; the controls stay disabled until their APIs are shared.
function TicketDrawer({ t, onClose }) {
  const navigate = useNavigate()
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  const firstName = t.from.split(' ')[0]
  const profile = t.role === 'tenant' ? '/tenants' : t.role === 'owner' ? '/owners' : null
  const sel = 'select w-full !py-2.5 !text-sm disabled:cursor-not-allowed disabled:opacity-60'

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="flex h-full w-full max-w-[560px] flex-col overflow-y-auto border-l border-line bg-panel">
        <div className="border-b border-line p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-zinc-400">
              Ticket · {t.code}{t.type && ` · ${t.type}`}
            </div>
            <button onClick={onClose} className="text-zinc-400 hover:text-white" aria-label="Close"><Icon name="x" className="h-4 w-4" /></button>
          </div>
          <h2 className="mt-1.5 font-display text-xl font-bold text-white">{t.subject || 'No subject'}</h2>
          <div className="mt-2 flex gap-1.5">
            <Pill tone={statusTone(t.status.toLowerCase())}>{t.status}</Pill>
            <Pill tone={priorityTone(t.priority.toLowerCase())}>{t.priority}</Pill>
          </div>
          <div className="mt-4 flex gap-2">
            {profile && t.from && <button className="btn-ghost" onClick={() => navigate(`${profile}?q=${encodeURIComponent(t.from)}`)}>Open {t.role}</button>}
            <button disabled title={NOT_CONNECTED} className="rounded-lg bg-lime px-3 py-1.5 text-xs font-bold text-[#04140a] disabled:cursor-not-allowed disabled:opacity-50">Mark resolved</button>
          </div>
        </div>

        <div className="space-y-4 p-6">
          <div className="card grid grid-cols-2 gap-3 p-4" title={NOT_CONNECTED}>
            <label className="text-xs font-semibold text-zinc-300">Status
              <select disabled className={`${sel} mt-1.5`} value={t.status}><option>{t.status}</option></select>
            </label>
            <label className="text-xs font-semibold text-zinc-300">Priority
              <select disabled className={`${sel} mt-1.5`} value={t.priority}><option>{t.priority}</option></select>
            </label>
            <label className="col-span-2 text-xs font-semibold text-zinc-300">Assigned to
              <select disabled className={`${sel} mt-1.5`} value={t.assigned || 'Nobody'}><option>{t.assigned || 'Nobody'}</option></select>
            </label>
          </div>

          <div className="card p-4">
            <h3 className="font-display text-base font-bold text-white">Conversation</h3>
            <div className="mt-3 flex gap-3 text-sm">
              <span className="w-12 shrink-0 font-mono text-xs text-zinc-400">{t.at ? `${t.at.getDate()} ${MON[t.at.getMonth()]}` : ''}</span>
              <div>
                <div className="font-bold text-white">{t.from || 'Unknown sender'}{t.role && <span className="ml-1.5 text-xs font-normal text-zinc-400">{titleCase(t.role)}</span>}</div>
                <div className="mt-0.5 text-zinc-200">{t.subject}</div>
                <div className="mt-1 text-xs text-zinc-500">Opened {fullDate(t.at)}. Full messages load once the ticket detail API is connected.</div>
              </div>
            </div>
            <div className="mt-4 text-xs font-semibold text-zinc-300">Reply</div>
            <textarea disabled title={NOT_CONNECTED} rows={3} placeholder={`Write a reply to ${firstName || 'them'}`} className="input mt-1.5 resize-y disabled:cursor-not-allowed disabled:opacity-60" />
            <button disabled title={NOT_CONNECTED} className="mt-2 rounded-lg bg-lime px-3 py-1.5 text-xs font-bold text-[#04140a] disabled:cursor-not-allowed disabled:opacity-50">Add reply</button>
          </div>
        </div>
      </aside>
    </div>
  )
}

export default function Support() {
  const [params, setParam] = useUrlFilters()
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'open'
  const priority = params.get('priority') || ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const openId = params.get('ticket')
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())

  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search, page: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const { data, loading, error, reload } = useApiList(PATH, { tab, priority, search, page, limit }, '/support')
  const fresh = data && (!data.tab || data.tab === tab)
  const allRows = useMemo(() => (fresh ? (data.tickets || []).map(toRow) : []), [data, fresh])

  // Priority and search are also checked here in case the server ignores them.
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^tkt-?/, '')
    return allRows.filter(
      (r) => (!priority || r.priority.toLowerCase() === priority) && (!s || [r.subject, r.from, String(r.id), r.type].some((v) => v.toLowerCase().includes(s))),
    )
  }, [allRows, priority, q])
  const sortState = useSort(rows, { id: 'opened', key: 'atTs', dir: 'desc' })

  const c = data?.cards || {}
  const counts = data?.tab_counts || {}
  const pg = data?.pagination || { page, limit, total: 0, total_pages: 1 }
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + allRows.length)
  const open = openId ? allRows.find((r) => String(r.id) === openId) : null

  const exportRows = rows.map((r) => ({ ticket: r.code, subject: r.subject, from: r.from, role: r.role, type: r.type, priority: r.priority, status: r.status, assigned_to: r.assigned, opened_at: r.at ? r.at.toISOString() : '' }))

  return (
    <div>
      <PageHeader title="Support" subtitle="Tickets from owners, tenants and service partners." actions={<CopyLinkButton />} />

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Open tickets" value={data ? fmt(c.open_tickets) : '…'} valueClass={Number(c.open_tickets) ? 'text-red-400' : 'text-white'} foot={`${fmt(c.open_high)} high priority`} />
        <Kpi label="Not assigned" value={data ? fmt(c.not_assigned) : '…'} valueClass={Number(c.not_assigned) ? 'text-amber-400' : 'text-white'} foot="Waiting for someone to pick up" />
        <Kpi label="Payment disputes" value={data ? fmt(c.payment_disputes) : '…'} foot="Rent, deposit or supplier dues" />
      </div>

      <div className="mt-5 flex gap-1 border-b border-line">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => k !== tab && setParam({ tab: k === 'open' ? '' : k, page: '' })}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-bold transition ${tab === k ? 'border-lime text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
          >
            {label}
            {counts[k] != null && (
              <span className={`rounded-full px-1.5 py-px text-[0.6563rem] font-bold tabular-nums ${tab === k ? 'bg-white/10 text-zinc-100' : 'bg-white/5 text-zinc-400'}`}>{fmt(counts[k])}</span>
            )}
          </button>
        ))}
      </div>

      <div className="mb-3 mt-4 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search subject, name or ticket ID" />
        <Select value={priority || 'all'} onChange={(v) => setParam({ priority: v === 'all' ? '' : v, page: '' })} options={[['all', 'Any priority'], ...PRIORITIES]} />
        <ExportButton rows={exportRows} filename={`support-${tab}-page-${pg.page}.csv`} />
      </div>

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {loading && !fresh ? 'Loading tickets…' : pg.total ? `Showing ${from}–${to} of ${fmt(pg.total)} tickets` : 'No tickets'}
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
            <th className="th">Ticket</th>
            <th className="th">From</th>
            <th className="th">Type</th>
            <SortTh id="priority" sortKey="pRank" sortState={sortState}>Priority</SortTh>
            <SortTh id="status" sortKey="status" sortState={sortState}>Status</SortTh>
            <th className="th">Assigned</th>
            <SortTh id="opened" sortKey="atTs" sortState={sortState}>Opened</SortTh>
          </tr>
        </thead>
        <tbody className={loading && fresh ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !fresh ? (
            <SkeletonRows cols={7} />
          ) : (
            sortState.sorted.map((r) => (
              <tr key={r.id} onClick={() => setParam({ ticket: String(r.id) })} className="cursor-pointer border-b border-line last:border-0 hover:bg-white/[0.03]">
                <td className="td">
                  <div className="max-w-[340px] truncate font-bold text-white" title={r.subject}>{r.subject || 'No subject'}</div>
                  <div className="mt-0.5 font-mono text-xs text-zinc-400">{r.code}</div>
                </td>
                <td className="td">
                  <div className={r.from ? 'text-zinc-100' : 'text-zinc-500'}>{r.from || 'Unknown'}</div>
                  {r.role && <div className="mt-0.5 text-xs text-zinc-400">{titleCase(r.role)}</div>}
                </td>
                <td className={`td ${r.type ? 'text-zinc-100' : 'text-zinc-500'}`}>{r.type || '—'}</td>
                <td className="td"><Pill tone={priorityTone(r.priority.toLowerCase())}>{r.priority}</Pill></td>
                <td className="td"><Pill tone={statusTone(r.status.toLowerCase())}>{r.status}</Pill></td>
                <td className={`td ${r.assigned ? 'text-zinc-100' : 'text-zinc-500'}`}>{r.assigned || 'Nobody'}</td>
                <td className="td text-zinc-100" title={fullDate(r.at)}>{r.at ? timeAgo(r.at.toISOString()) : '—'}</td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr><td colSpan={7} className="td py-12 text-center text-zinc-400">{q || priority ? 'No tickets match these filters.' : tab === 'open' ? 'No open tickets. Nice.' : 'No tickets here.'}</td></tr>
          )}
        </tbody>
      </TableShell>

      {open && <TicketDrawer t={open} onClose={() => setParam({ ticket: '' })} />}
    </div>
  )
}
