import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, apiGet, apiPost } from '../api.js'
import { useAuth } from '../auth.jsx'
import Icon from '../components/Icon.jsx'
import { CopyLinkButton, PageHeader, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import { ErrorBar, Pager, SkeletonRows, parseDate, prettyPhone, timeAgo, titleCase, useApiList, useUrlFilters } from '../components/list.jsx'

const PATH = '/verification/verification.php'

// Tab key = check_type sent with approve / reject.
const TABS = [
  ['tenant_id', 'Tenant ID'],
  ['new_listings', 'New listings'],
  ['owner_kyc', 'Owner KYC'],
  ['service_partners', 'Service partners'],
]
const NOUN = { tenant_id: 'tenant', new_listings: 'listing', owner_kyc: 'owner', service_partners: 'partner' }
const HINT = {
  tenant_id: 'Check the name and photo match the person and the number is readable.',
  owner_kyc: 'Check the name matches the owner account and the documents are clear.',
  new_listings: 'Check the photos, address and rent look genuine before the listing goes live.',
  service_partners: 'Check the business details and documents before the partner can take orders.',
}
const REJECT_REASONS = ['Photo not clear', 'Name does not match', 'Document expired', 'Wrong document uploaded', 'Looks edited or fake']

const fmt = (n) => (Number(n) || 0).toLocaleString('en-IN')
const pick = (o, ...keys) => {
  for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null && o?.[k] !== '') return o[k]
  return null
}
// Every document field the backend may fill. The first one present is the thumbnail.
const DOC_KEYS = ['aadhaar_front', 'aadhaar_back', 'aadhaar_image', 'id_front', 'id_back', 'kyc_photo', 'photo', 'image', 'cover_photo', 'document_url']
const DOC_LABEL = { aadhaar_front: 'Aadhaar front', aadhaar_back: 'Aadhaar back', aadhaar_image: 'Aadhaar', id_front: 'ID front', id_back: 'ID back', kyc_photo: 'Photo' }
const docLabel = (t) => DOC_LABEL[t] || titleCase(String(t || 'document'))

function toRow(it, i) {
  const at = parseDate(pick(it, 'uploaded_at', 'submitted_at', 'created_at'))
  const room = pick(it, 'room_number')
  const bed = pick(it, 'bed_number')
  return {
    id: pick(it, 'record_id', 'id') ?? i,
    name: String(pick(it, 'name', 'tenant_name', 'owner_name', 'business_name', 'pg_name', 'property_name') || '').trim(),
    phone: String(pick(it, 'phone', 'owner_phone', 'contact_phone') || ''),
    pg: String(pick(it, 'pg_name', 'property_name') || '').trim(),
    place: [room && `Room ${room}`, bed && `B${bed}`].filter(Boolean).join(' · ') || String(pick(it, 'city', 'area') || ''),
    last4: pick(it, 'id_last4'),
    idType: pick(it, 'id_type'),
    thumb: DOC_KEYS.map((k) => it?.[k]).find(Boolean) || null,
    docCount: DOC_KEYS.filter((k) => it?.[k]).length,
    at,
    atTs: at?.getTime() || 0,
  }
}

function DocThumb({ src, onClick }) {
  const [broken, setBroken] = useState(false)
  if (!src || broken)
    return (
      <div className="grid h-11 w-[72px] place-items-center rounded-md border border-dashed border-line text-[0.625rem] font-semibold text-zinc-500" title={src ? 'Image could not load' : 'No document uploaded'}>
        {src ? 'No preview' : 'No file'}
      </div>
    )
  return (
    <button onClick={onClick} className="h-11 w-[72px] overflow-hidden rounded-md border border-line bg-white/90 transition hover:ring-2 hover:ring-lime/50" title="Open document">
      <img src={src} alt="ID document" loading="lazy" className="h-full w-full object-cover" onError={() => setBroken(true)} />
    </button>
  )
}

function RejectForm({ busy, onCancel, onSubmit }) {
  const [reason, setReason] = useState(REJECT_REASONS[0])
  const [other, setOther] = useState('')
  const final = reason === 'other' ? other.trim() : reason
  return (
    <form
      className="mt-3 rounded-lg border border-red-500/30 bg-red-500/[0.06] p-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (final) onSubmit(final)
      }}
    >
      <div className="text-xs font-bold text-red-300">Why is it rejected?</div>
      <div className="mt-2 flex flex-col gap-1.5">
        {[...REJECT_REASONS, 'other'].map((r) => (
          <label key={r} className="flex cursor-pointer items-center gap-2 text-[0.8125rem] text-zinc-200">
            <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="accent-red-400" />
            {r === 'other' ? 'Something else' : r}
          </label>
        ))}
      </div>
      {reason === 'other' && (
        <input autoFocus value={other} onChange={(e) => setOther(e.target.value)} placeholder="Write the reason" className="input mt-2 !py-1.5" maxLength={200} />
      )}
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={busy || !final} className="rounded-lg bg-red-500 px-3 py-1.5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50">
          {busy ? 'Saving…' : 'Reject'}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className="btn-ghost">Cancel</button>
      </div>
    </form>
  )
}

// Full-screen document viewer with the check panel on the right.
function ReviewViewer({ tab, row, token, onClose, onDecide, onAuthFail }) {
  const [item, setItem] = useState(null)
  const [error, setError] = useState('')
  const [idx, setIdx] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [rot, setRot] = useState(0)
  const [rejecting, setRejecting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actErr, setActErr] = useState('')
  const [broken, setBroken] = useState({})

  useEffect(() => {
    let off = false
    setItem(null)
    setError('')
    apiGet(PATH, { tab, record_id: row.id }, token)
      .then((r) => !off && setItem(r.item || {}))
      .catch((e) => {
        if (off) return
        if (e.status === 401) return onAuthFail()
        setError(e.message)
      })
    return () => {
      off = true
    }
  }, [tab, row.id, token, onAuthFail])

  const docs = useMemo(() => {
    if (Array.isArray(item?.documents)) return item.documents.filter((d) => d?.url)
    const src = item || {}
    return DOC_KEYS.filter((k) => src[k]).map((k) => ({ type: k, url: src[k] }))
  }, [item])
  const doc = docs[idx]
  const go = useCallback((d) => {
    setIdx((i) => (docs.length ? (i + d + docs.length) % docs.length : 0))
    setZoom(1)
    setRot(0)
  }, [docs.length])

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') return
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, onClose])

  const decide = async (action, reason) => {
    setBusy(true)
    setActErr('')
    try {
      await onDecide(action, row, reason)
    } catch (e) {
      setActErr(e.message)
      setBusy(false)
    }
  }

  const name = String(pick(item, 'name', 'owner_name', 'business_name', 'pg_name') || row.name || `#${row.id}`)
  const room = pick(item, 'room_number')
  const bed = pick(item, 'bed_number')
  const pgLine = [pick(item, 'pg_name') || row.pg, room && `Room ${room}`, bed && `B${bed}`].filter(Boolean).join(' · ')
  const emergency = pick(item, 'emergency_contact_name')
  const emergencyLine = emergency
    ? `${emergency}${pick(item, 'emergency_relation') ? ` (${titleCase(item.emergency_relation)})` : ''}`
    : null
  const shown = new Set(['record_id', 'name', 'phone', 'pg_name', 'room_number', 'bed_number', 'id_last4', 'id_type', 'uploaded_at', 'emergency_contact_name', 'emergency_relation', 'emergency_contact', 'documents', ...DOC_KEYS])
  const extra = Object.entries(item || {}).filter(([k, v]) => !shown.has(k) && v !== null && v !== '' && typeof v !== 'object')

  const btn = 'grid h-8 w-9 place-items-center rounded-md border border-white/10 bg-white/5 text-zinc-200 transition hover:bg-white/10 disabled:opacity-40'
  const Field = ({ label, children }) => (
    <div className="mt-3.5">
      <div className="text-[0.6875rem] font-semibold text-zinc-400">{label}</div>
      <div className="mt-0.5 text-sm font-semibold text-white">{children}</div>
    </div>
  )

  return (
    <div className="fixed inset-0 z-50 flex bg-black/90" role="dialog" aria-modal="true">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <div className="truncate text-sm font-bold text-white">
            {name}
            {doc && ` · ${docLabel(doc.type)} ${idx + 1}/${docs.length}`}
          </div>
          <div className="flex gap-1.5">
            <button className={btn} onClick={() => go(-1)} disabled={docs.length < 2} aria-label="Previous document">‹</button>
            <button className={btn} onClick={() => go(1)} disabled={docs.length < 2} aria-label="Next document">›</button>
            <button className={btn} onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} disabled={!doc} aria-label="Zoom out">−</button>
            <button className={btn} onClick={() => setZoom((z) => Math.min(3, z + 0.25))} disabled={!doc} aria-label="Zoom in">+</button>
            <button className={btn} onClick={() => setRot((r) => (r + 90) % 360)} disabled={!doc} aria-label="Rotate">⟳</button>
            {doc && <a className={btn} href={doc.url} target="_blank" rel="noreferrer" aria-label="Open original" title="Open original"><Icon name="link" className="h-4 w-4" /></a>}
            <button className={btn} onClick={onClose} aria-label="Close"><Icon name="x" className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="grid min-h-0 flex-1 place-items-center overflow-auto p-6">
          {error ? (
            <div className="text-sm text-red-400">{error}</div>
          ) : !item ? (
            <div className="text-sm text-zinc-400">Loading documents…</div>
          ) : !doc ? (
            <div className="text-center text-sm text-zinc-400">No document uploaded for this record.</div>
          ) : broken[doc.url] ? (
            <div className="text-center text-sm text-zinc-400">
              This image could not be loaded.{' '}
              <a href={doc.url} target="_blank" rel="noreferrer" className="font-semibold text-lime underline">Open it in a new tab</a>
            </div>
          ) : (
            <img
              key={doc.url}
              src={doc.url}
              alt={docLabel(doc.type)}
              onError={() => setBroken((b) => ({ ...b, [doc.url]: true }))}
              className="max-h-full max-w-full rounded-xl shadow-2xl transition-transform"
              style={{ transform: `scale(${zoom}) rotate(${rot}deg)` }}
            />
          )}
        </div>
        {docs.length > 1 && (
          <div className="flex justify-center gap-2 pb-4">
            {docs.map((d, i) => (
              <button key={d.url} onClick={() => { setIdx(i); setZoom(1); setRot(0) }} className={`rounded-full px-3 py-1 text-xs font-semibold ${i === idx ? 'bg-white text-black' : 'bg-white/10 text-zinc-300 hover:bg-white/15'}`}>
                {docLabel(d.type)}
              </button>
            ))}
          </div>
        )}
      </div>

      <aside className="w-[360px] shrink-0 overflow-y-auto border-l border-line bg-panel p-6">
        <div className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-zinc-400">{tab === 'tenant_id' ? 'ID check' : titleCase(NOUN[tab] || 'record') + ' check'}</div>
        <div className="mt-2 font-display text-xl font-bold text-white">{name}</div>
        {pgLine && <Field label="PG">{pgLine}</Field>}
        {pick(item, 'phone') && <Field label="Phone">{prettyPhone(String(item.phone))}</Field>}
        {pick(item, 'id_last4') && <Field label={`${item.id_type ? titleCase(item.id_type) : 'ID'} number ends`}>••••{item.id_last4}</Field>}
        {pick(item, 'uploaded_at') && <Field label="Uploaded">{timeAgo(item.uploaded_at)}</Field>}
        {item && <Field label="Emergency contact">{emergencyLine ? <>{emergencyLine}{item.emergency_contact && <div className="text-xs font-normal text-zinc-400">{prettyPhone(String(item.emergency_contact))}</div>}</> : <span className="font-normal text-zinc-500">Not given</span>}</Field>}
        {pick(item, 'booking_id') && <Field label="Booking">#{item.booking_id}</Field>}
        {extra.filter(([k]) => k !== 'booking_id').slice(0, 8).map(([k, v]) => <Field key={k} label={titleCase(k)}>{String(v)}</Field>)}

        <p className="mt-6 text-[0.8125rem] leading-relaxed text-zinc-400">{HINT[tab]}</p>
        {actErr && <div className="mt-3 rounded-lg bg-[#3a1818] px-3 py-2 text-xs text-[#f47272]">{actErr}</div>}
        {rejecting ? (
          <RejectForm busy={busy} onCancel={() => setRejecting(false)} onSubmit={(r) => decide('reject', r)} />
        ) : (
          <div className="mt-4 flex gap-2">
            <button disabled={busy || !item} onClick={() => decide('approve')} className="rounded-lg bg-lime px-4 py-2 text-sm font-bold text-[#04140a] transition hover:brightness-110 disabled:opacity-50">
              {busy ? 'Saving…' : tab === 'tenant_id' ? 'Approve ID' : 'Approve'}
            </button>
            <button disabled={busy || !item} onClick={() => setRejecting(true)} className="btn-ghost !px-4 !py-2 !text-sm">Reject</button>
          </div>
        )}
      </aside>
    </div>
  )
}

export default function Verification() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [params, setParam] = useUrlFilters()
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'tenant_id'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const [q, setQ] = useState('')
  const [viewing, setViewing] = useState(null)
  const [rejectRow, setRejectRow] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState(null)
  const [done, setDone] = useState({}) // record ids decided here, hidden until the list reloads

  const { data, loading, error, reload } = useApiList(PATH, { tab, page, limit }, '/verification')
  const fresh = data && (!data.tab || data.tab === tab)
  const items = fresh ? data.items || [] : []
  const counts = data?.tab_counts || {}

  const allRows = useMemo(() => items.map(toRow).filter((r) => !done[`${tab}:${r.id}`]), [items, done, tab])
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? allRows.filter((r) => [r.name, r.phone, r.pg, r.last4, String(r.id)].some((v) => String(v || '').toLowerCase().includes(s))) : allRows
  }, [allRows, q])
  const sortState = useSort(rows, { id: 'uploaded', key: 'atTs', dir: 'desc' })

  const authFail = useCallback(() => {
    logout()
    navigate('/login', { replace: true, state: { from: '/verification' } })
  }, [logout, navigate])

  const decide = async (action, row, reason) => {
    try {
      await apiPost(PATH, { action, check_type: tab, record_id: row.id, reason }, user?.token)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) authFail()
      throw e
    }
    setDone((d) => ({ ...d, [`${tab}:${row.id}`]: true }))
    setNotice({ text: `${action === 'approve' ? 'Approved' : 'Rejected'} ${row.name || `#${row.id}`}${reason ? ` (${reason})` : ''}.`, tone: action === 'approve' ? 'green' : 'red' })
    setViewing(null)
    setRejectRow(null)
    reload()
  }

  const quick = async (action, row, reason) => {
    setBusyId(row.id)
    try {
      await decide(action, row, reason)
    } catch (e) {
      setNotice({ text: e.message, tone: 'red' })
    } finally {
      setBusyId(null)
    }
  }

  const pg = data?.pagination || { page, limit, total: 0, total_pages: 1 }
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + items.length)
  const isTenant = tab === 'tenant_id'

  return (
    <div>
      <PageHeader
        title="Verification"
        subtitle="Trust checks for tenants, owners, listings and suppliers. Every decision is logged with your name."
        actions={<CopyLinkButton />}
      />

      <div className="flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => k !== tab && (setParam({ tab: k === 'tenant_id' ? '' : k, page: '' }), setQ(''))}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-bold transition ${tab === k ? 'border-lime text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
          >
            {label}
            {counts[k] != null && (
              <span className={`rounded-full px-1.5 py-px text-[0.6563rem] font-bold tabular-nums ${tab === k ? 'bg-white/10 text-zinc-100' : 'bg-white/5 text-zinc-400'}`}>{fmt(counts[k])}</span>
            )}
          </button>
        ))}
      </div>

      <div className="mb-3 mt-4 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder={`Search ${NOUN[tab]} name, phone${isTenant ? ', PG or last 4 digits' : ''} on this page`} />
      </div>

      {notice && (
        <div className={`mb-3 flex items-center justify-between gap-3 rounded-[10px] border px-3 py-2.5 text-[13px] ${notice.tone === 'green' ? 'border-lime/25 bg-lime/10 text-lime' : 'border-red-500/30 bg-red-500/10 text-red-300'}`}>
          <span>{notice.text}</span>
          <button className="text-xs font-semibold opacity-80 hover:opacity-100" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      )}
      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{loading && !fresh ? 'Loading…' : pg.total ? `Showing ${from}–${to} of ${fmt(pg.total)} waiting` : 'Nothing waiting'}</span>
            <div className="flex items-center gap-3">
              <Select value={String(limit)} onChange={(v) => setParam({ limit: v === '25' ? '' : v, page: '' })} options={[['25', '25 per page'], ['50', '50 per page'], ['100', '100 per page']]} />
              <Pager page={pg.page || page} totalPages={pg.total_pages || 1} onPage={(p) => setParam({ page: p > 1 ? String(p) : '' })} />
            </div>
          </div>
        }
      >
        <thead className="bg-black/20">
          <tr className="border-b border-line">
            <SortTh id="name" sortKey="name" sortState={sortState}>{titleCase(NOUN[tab])}</SortTh>
            {isTenant && <th className="th">PG</th>}
            <th className="th">Document</th>
            <SortTh id="uploaded" sortKey="atTs" sortState={sortState}>Uploaded</SortTh>
            <th className="th" />
          </tr>
        </thead>
        <tbody className={loading && fresh ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !fresh ? (
            <SkeletonRows cols={5} />
          ) : (
            sortState.sorted.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
                <td className="td">
                  <div className="max-w-[260px] truncate font-bold text-white" title={r.name}>{r.name || `#${r.id}`}</div>
                  <div className="mt-0.5 font-mono text-xs text-zinc-400">{[`#${r.id}`, r.phone && prettyPhone(r.phone)].filter(Boolean).join(' · ')}</div>
                </td>
                {isTenant && (
                  <td className="td">
                    <div className="text-zinc-100">{r.pg || '—'}</div>
                    {r.place && <div className="mt-0.5 text-xs text-zinc-400">{r.place}</div>}
                  </td>
                )}
                <td className="td">
                  <div className="flex items-center gap-3">
                    <DocThumb src={r.thumb} onClick={() => setViewing(r)} />
                    {r.last4 && <span className="font-mono text-sm text-zinc-200">••••{r.last4}</span>}
                  </div>
                </td>
                <td className="td text-zinc-200" title={r.at ? r.at.toLocaleString() : ''}>{r.at ? timeAgo(r.at.toISOString()) : '—'}</td>
                <td className="td">
                  <div className="flex justify-end gap-1.5">
                    <button className="btn-ghost" onClick={() => setViewing(r)}>Review</button>
                    <button
                      disabled={busyId === r.id}
                      onClick={() => quick('approve', r)}
                      className="rounded-lg bg-lime px-3 py-1.5 text-xs font-bold text-[#04140a] transition hover:brightness-110 disabled:opacity-50"
                    >
                      {busyId === r.id ? 'Saving…' : 'Approve'}
                    </button>
                    <button disabled={busyId === r.id} className="btn-ghost" onClick={() => setRejectRow(r)}>Reject</button>
                  </div>
                </td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr><td colSpan={isTenant ? 5 : 4} className="td py-12 text-center text-zinc-400">{q ? 'No match on this page.' : 'All caught up. Nothing waiting for a check.'}</td></tr>
          )}
        </tbody>
      </TableShell>

      {rejectRow && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={(e) => e.target === e.currentTarget && setRejectRow(null)}>
          <div className="card w-full max-w-sm bg-panel p-5">
            <div className="font-display text-lg font-bold text-white">Reject {rejectRow.name || `#${rejectRow.id}`}?</div>
            <p className="mt-1 text-[0.8125rem] text-zinc-400">They will be asked to upload again. The reason is saved in the audit log.</p>
            <RejectForm busy={busyId === rejectRow.id} onCancel={() => setRejectRow(null)} onSubmit={(reason) => quick('reject', rejectRow, reason)} />
          </div>
        </div>
      )}

      {viewing && <ReviewViewer tab={tab} row={viewing} token={user?.token} onClose={() => setViewing(null)} onDecide={decide} onAuthFail={authFail} />}
    </div>
  )
}
