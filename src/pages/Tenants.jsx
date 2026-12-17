import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import TenantDetail from '../components/TenantDetail.jsx'
import { Avatar, CopyLinkButton, ExportButton, PageHeader, Pill, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import {
  ErrorBar, Pager, SkeletonRows, inr, monthParam, parseDate, prettyPhone, shortDate, titleCase,
  useApiList, useDebounced, useUrlFilters,
} from '../components/list.jsx'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Values the API accepts for rent_status / id_status, with their labels.
const RENT_STATUS = [['paid', 'Paid'], ['due', 'Due'], ['overdue', 'Overdue'], ['partial', 'Part paid']]
const ID_STATUS = [['verified', 'Verified'], ['pending', 'To review'], ['not_uploaded', 'Not uploaded'], ['rejected', 'Rejected']]

function rentInfo(r = {}) {
  const status = String(r?.status || '').toLowerCase()
  const paid = Number(r?.paid) || 0
  const pending = Number(r?.pending) || 0
  if (status === 'paid' || (pending === 0 && paid > 0)) return { label: 'Paid', tone: 'green' }
  if (status === 'overdue') return { label: paid > 0 ? 'Part paid · overdue' : 'Overdue', tone: 'red' }
  if (status === 'due') return { label: r.due_date ? `Due ${shortDate(r.due_date)}` : 'Due', tone: 'gray' }
  if (status === 'partial') return { label: 'Part paid', tone: 'amber' }
  if (status === 'waived') return { label: 'Waived', tone: 'blue' }
  return { label: status ? titleCase(status) : 'No rent', tone: 'gray' }
}

function idInfo(c = {}) {
  const status = String(c?.status || 'not_uploaded').toLowerCase()
  if (status === 'verified' || status === 'approved') return { label: 'Verified', tone: 'green' }
  if (status === 'pending' || status === 'submitted' || status === 'in_review') return { label: 'To review', tone: 'amber' }
  if (status === 'rejected' || status === 'failed') return { label: 'Rejected', tone: 'red' }
  if (status === 'not_uploaded') return { label: 'Not uploaded', tone: 'gray' }
  return { label: titleCase(status), tone: 'gray' }
}

function toRow(t) {
  const person = t.tenant || {}
  const stay = t.stay || {}
  const rent = t.rent || {}
  const dep = t.deposit || {}
  const r = rentInfo(rent)
  const id = idInfo(t.id_check)
  const bookingStatus = stay.booking_status || ''
  const onNotice = /notice/i.test(bookingStatus) || Boolean(stay.notice_given_date)
  const roomBits = [stay.room_number && `Room ${stay.room_number}`, stay.bed_number && `Bed ${stay.bed_number}`].filter(Boolean)
  return {
    id: t.booking_id,
    userId: person.user_id,
    name: (person.name || '').trim(),
    phone: person.phone || '',
    email: person.email || '',
    work: person.college_or_office || person.profession || '',
    propertyId: stay.property_id,
    pg: stay.pg_name || '',
    city: stay.city || '',
    room: roomBits.join(' · '),
    roomType: stay.room_type || '',
    bookingStatus,
    onNotice,
    noticeDate: stay.notice_given_date,
    checkout: stay.expected_checkout_date || (onNotice ? stay.end_date : null),
    rentAmount: Number(rent.amount ?? rent.rent_per_month) || 0,
    rentPaid: Number(rent.paid) || 0,
    rentPending: Number(rent.pending) || 0,
    rentWaived: Number(rent.waived) || 0,
    totalPending: Number(rent.total_pending) || 0,
    rentStatus: String(rent.status || '').toLowerCase(),
    rentLabel: r.label,
    rentTone: r.tone,
    depositAmount: Number(dep.amount) || 0,
    depositPaid: Number(dep.paid) || 0,
    depositPending: Number(dep.pending) || 0,
    idStatus: String(t.id_check?.status || 'not_uploaded').toLowerCase(),
    idLabel: id.label,
    idTone: id.tone,
    idProvider: t.id_check?.kyc_provider || '',
    joined: stay.start_date,
    joinedTs: parseDate(stay.start_date)?.getTime() || 0,
  }
}

export default function Tenants() {
  const { month } = useOutletContext()
  const [params, setParam] = useUrlFilters()
  const openId = params.get('open') || ''
  const openTenant = (id) => id && setParam({ open: String(id) })

  const city = params.get('city') || ''
  const pgId = params.get('pg') || ''
  const rentStatus = params.get('rent') || ''
  const idStatus = params.get('id') || ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())
  const [more, setMore] = useState('all')
  const [selected, setSelected] = useState(new Set())

  // Searching starts again from page 1; the search text is kept in the URL.
  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search, page: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const { data, loading, error, reload } = useApiList(
    '/tenants/tenant_list.php',
    { month: monthParam(month), city, property_id: pgId, rent_status: rentStatus, id_status: idStatus, search, page, limit },
    '/tenants',
  )
  useEffect(() => setSelected(new Set()), [data])

  const allRows = useMemo(() => (data?.tenants || []).map(toRow), [data])

  // The server filters by city / rent / ID; these checks also cover the current page if it does not.
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return allRows.filter(
      (r) =>
        (!pgId || String(r.propertyId) === pgId) &&
        (!rentStatus || r.rentStatus === rentStatus) &&
        (!idStatus || r.idStatus === idStatus) &&
        (more === 'all' ||
          (more === 'notice' && r.onNotice) ||
          (more === 'deposit' && r.depositPending > 0) ||
          (more === 'arrears' && r.totalPending > r.rentPending)) &&
        (!s || [r.name, r.phone, r.email, String(r.id), String(r.userId), r.pg, r.work].some((v) => String(v || '').toLowerCase().includes(s))),
    )
  }, [allRows, pgId, rentStatus, idStatus, more, q])

  const sortState = useSort(rows, { id: 'tenant', key: 'name', dir: 'asc' })
  const pg = data?.pagination || { page, limit, total: 0, total_pages: 1 }
  const cities = data?.cities || []
  const cityOptions = city && !cities.includes(city) ? [city, ...cities] : cities
  const pgOptions = (data?.pgs || [])
    .filter((p) => !city || p.city === city)
    .map((p) => [String(p.property_id), (p.name || `PG #${p.property_id}`).trim()])
    .sort((a, b) => a[1].localeCompare(b[1]))
  const apiMonth = data?.month || monthParam(month) || ''
  const monShort = MON[Number(apiMonth.split('-')[1]) - 1] || ''

  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + allRows.length)
  const narrowed = rows.length !== allRows.length

  const exportRows = rows.map((r) => ({
    booking_id: r.id, name: r.name, phone: r.phone, pg: r.pg, city: r.city, room: r.room, room_type: r.roomType,
    booking_status: r.bookingStatus, rent: r.rentAmount, rent_paid: r.rentPaid, rent_pending: r.rentPending, rent_status: r.rentLabel,
    total_pending: r.totalPending, deposit: r.depositAmount, deposit_paid: r.depositPaid, id_check: r.idLabel, joined: r.joined || '',
  }))

  return (
    <div>
      <PageHeader
        title="Tenants"
        subtitle={`Everyone staying in a PG on Urnest. Rent column shows ${month}.`}
        actions={<><ExportButton rows={exportRows} filename={`tenants-${apiMonth}-page-${pg.page}.csv`} /><CopyLinkButton /></>}
      />

      <div className="mb-3 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search name, phone, ID, PG, college or company" />
        <Select value={city || 'all'} onChange={(v) => setParam({ city: v === 'all' ? '' : v, pg: '', page: '' })} options={[['all', 'All cities'], ...cityOptions]} />
        <Select value={pgId || 'all'} onChange={(v) => setParam({ pg: v === 'all' ? '' : v, page: '' })} className="max-w-[220px]" options={[['all', 'All PGs'], ...pgOptions]} />
        <Select value={rentStatus || 'all'} onChange={(v) => setParam({ rent: v === 'all' ? '' : v, page: '' })} options={[['all', 'Any rent status'], ...RENT_STATUS]} />
        <Select value={idStatus || 'all'} onChange={(v) => setParam({ id: v === 'all' ? '' : v, page: '' })} options={[['all', 'Any ID status'], ...ID_STATUS]} />
        <Select value={more} onChange={setMore} options={[['all', 'More filters'], ['notice', 'On notice'], ['deposit', 'Deposit pending'], ['arrears', 'Older rent pending']]} />
      </div>

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {loading && !data ? 'Loading tenants…' : pg.total ? `Showing ${from}–${to} of ${pg.total} tenants` : 'No tenants'}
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
            <SortTh id="tenant" sortKey="name" sortState={sortState}>Tenant</SortTh>
            <SortTh id="stay" sortKey="pg" sortState={sortState}>Stay</SortTh>
            <SortTh id="rent" sortKey="rentPending" sortState={sortState}>Rent{monShort && ` (${monShort})`}</SortTh>
            <SortTh id="deposit" sortKey="depositAmount" sortState={sortState} className="text-right">Deposit</SortTh>
            <SortTh id="idcheck" sortKey="idLabel" sortState={sortState}>ID check</SortTh>
            <SortTh id="joined" sortKey="joinedTs" sortState={sortState} className="text-right">Joined</SortTh>
          </tr>
        </thead>
        <tbody className={loading && data ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          {loading && !data ? (
            <SkeletonRows cols={7} />
          ) : (
            sortState.sorted.map((t) => (
              <tr
                key={t.id}
                onClick={() => openTenant(t.id)}
                className={`cursor-pointer border-b border-line last:border-0 hover:bg-white/[0.03] ${String(t.id) === openId ? 'bg-white/[0.05]' : ''}`}
              >
                <td className="td" onClick={(e) => e.stopPropagation()}><input type="checkbox" className="checkbox" checked={selected.has(t.id)} onChange={() => toggle(t.id)} /></td>
                <td className="td">
                  <div className="flex items-center gap-3">
                    <Avatar name={t.name || '?'} tone="blue" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`max-w-[180px] truncate font-bold ${t.name ? 'text-white' : 'text-zinc-500'}`} title={t.name}>{t.name || 'No name'}</span>
                        {t.onNotice && <Pill tone="amber">Notice</Pill>}
                      </div>
                      <div className="mt-0.5 text-xs tabular-nums text-zinc-400">{prettyPhone(t.phone) || '—'}</div>
                    </div>
                  </div>
                </td>
                <td className="td">
                  <div className="max-w-[220px] truncate font-semibold text-white" title={t.pg}>{t.pg || '—'}</div>
                  <div className="mt-0.5 text-xs text-zinc-400">{[t.room, t.roomType, t.city].filter(Boolean).join(' · ') || '—'}</div>
                  {t.onNotice && (t.noticeDate || t.checkout) && (
                    <div className="mt-0.5 text-xs text-amber-400">
                      {t.noticeDate && `Notice ${shortDate(t.noticeDate)}`}
                      {t.noticeDate && t.checkout && ' · '}
                      {t.checkout && `Leaves ${shortDate(t.checkout)}`}
                    </div>
                  )}
                </td>
                <td className="td">
                  <div className="flex items-center gap-2">
                    <span className="font-bold tabular-nums text-white">{inr(t.rentAmount)}</span>
                    <Pill tone={t.rentTone}>{t.rentLabel}</Pill>
                  </div>
                  <div className="mt-0.5 text-xs text-zinc-400">
                    {t.rentPaid > 0 && t.rentPending > 0 && `${inr(t.rentPaid)} paid · `}
                    {t.totalPending > t.rentPending ? (
                      <span className="text-red-300">{inr(t.totalPending)} pending in total</span>
                    ) : t.rentPending > 0 ? (
                      `${inr(t.rentPending)} pending`
                    ) : t.rentWaived > 0 ? (
                      `${inr(t.rentWaived)} waived`
                    ) : (
                      'Nothing pending'
                    )}
                  </div>
                </td>
                <td className="td text-right">
                  <div className="font-bold tabular-nums text-white">{inr(t.depositPaid)}</div>
                  <div className={`mt-0.5 text-xs ${t.depositPending > 0 ? 'text-amber-400' : 'text-zinc-400'}`}>
                    {t.depositPending > 0 ? `${inr(t.depositPending)} pending` : `of ${inr(t.depositAmount)}`}
                  </div>
                </td>
                <td className="td">
                  <Pill tone={t.idTone}>{t.idLabel}</Pill>
                  {t.idProvider && <div className="mt-1 text-xs text-zinc-400">{titleCase(t.idProvider.toLowerCase())}</div>}
                </td>
                <td className="td text-right">
                  <div className="font-semibold text-zinc-200">{shortDate(t.joined) || '—'}</div>
                  {t.bookingStatus && !/^active$/i.test(t.bookingStatus) && <div className="mt-0.5 text-xs text-zinc-400">{t.bookingStatus}</div>}
                </td>
              </tr>
            ))
          )}
          {!loading && !error && !rows.length && (
            <tr>
              <td colSpan={7} className="td py-12 text-center text-zinc-400">
                {allRows.length ? 'No tenants on this page match these filters.' : 'No tenants match these filters.'}
              </td>
            </tr>
          )}
        </tbody>
      </TableShell>

      {openId && <TenantDetail bookingId={openId} onClose={() => setParam({ open: '' })} />}
    </div>
  )
}
