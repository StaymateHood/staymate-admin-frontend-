import { useEffect, useMemo, useState } from 'react'
import CommissionPanel, { money } from '../components/CommissionPanel.jsx'
import GenericTable from '../components/GenericTable.jsx'
import Icon from '../components/Icon.jsx'
import { CopyLinkButton, ExportButton, PageHeader, Pill, SearchInput, Select, SortTh, TableShell, useSort } from '../components/ui.jsx'
import { ErrorBar, Pager, SkeletonRows, inr, parseDate, prettyPhone, titleCase, useApiList, useDebounced, useUrlFilters } from '../components/list.jsx'

const PATH = '/partners/partner_list.php'

const TABS = [
  ['partners', 'Partners'],
  ['orders', 'Orders & commission'],
]

const num = (v) => Number(v) || 0
const fmt = (n) => num(n).toLocaleString('en-IN')
// First field that has a value. The partner row shape was not shared yet, so several names are tried.
const pick = (o, ...keys) => {
  for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null && o?.[k] !== '') return o[k]
  return null
}

// Service keys the backend uses (e.g. water_supplier) and how they read.
const SERVICES = {
  gas_supplier: 'Gas cylinders',
  gas: 'Gas cylinders',
  water_supplier: 'Water tanker',
  water: 'Water tanker',
  grocery_supplier: 'Groceries',
  groceries: 'Groceries',
  vegetable_supplier: 'Vegetables',
  vegetables: 'Vegetables',
  milk_supplier: 'Milk',
  laundry: 'Laundry',
  cleaning: 'Cleaning',
  repairs: 'Repairs',
  electrician: 'Electrician',
  plumber: 'Plumber',
  maintenance: 'Maintenance',
  ac_service: 'AC service',
}
// Same order as the backend's commission rates list.
const KNOWN_SERVICES = ['water_supplier', 'gas_supplier', 'grocery_supplier', 'cleaning', 'maintenance', 'electrician', 'plumber', 'ac_service']
export const serviceLabel = (s) => SERVICES[String(s || '').toLowerCase()] || titleCase(String(s || '').replace(/_supplier$/, ''))

const STATUS = {
  active: ['Active', 'green'],
  approved: ['Active', 'green'],
  pending: ['Waiting for approval', 'amber'],
  waiting_approval: ['Waiting for approval', 'amber'],
  pending_approval: ['Waiting for approval', 'amber'],
  suspended: ['Suspended', 'red'],
  blocked: ['Suspended', 'red'],
  rejected: ['Rejected', 'red'],
  inactive: ['Inactive', 'gray'],
}
const STATUS_FILTER = [['active', 'Active'], ['pending', 'Waiting for approval'], ['suspended', 'Suspended'], ['inactive', 'Inactive']]
const ORDER_STATUS_FILTER = [['delivered', 'Delivered'], ['pending', 'Pending'], ['cancelled', 'Cancelled']]
const orderTone = (s) => (/deliver|complete|settled|paid/.test(s) ? 'blue' : /pend|placed|accept|progress|dispatch/.test(s) ? 'amber' : /cancel|reject|fail/.test(s) ? 'red' : 'gray')

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayLabel = (d) => (d ? `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''}` : '—')

// Orders rows. The orders shape was not shared yet, so common field names are tried.
const ORDER_AMOUNT_KEYS = ['amount', 'order_value', 'total_amount', 'order_amount', 'total']
function toOrder(o, i) {
  const at = parseDate(pick(o, 'delivered_at', 'order_date', 'created_at', 'date'))
  const statusKey = String(pick(o, 'status', 'order_status') || '').toLowerCase()
  const commission = pick(o, 'commission', 'commission_amount')
  const qty = num(pick(o, 'quantity', 'qty'))
  const item = pick(o, 'order_title', 'item_name', 'description', 'items', 'order_summary')
  return {
    id: pick(o, 'order_id', 'id') ?? i,
    at,
    atTs: at?.getTime() || 0,
    partner: String(pick(o, 'business_name', 'partner_name') || '').trim(),
    service: serviceLabel(pick(o, 'service_type', 'service', 'category') || ''),
    pg: String(pick(o, 'pg_name', 'property_name', 'pg') || '').trim(),
    order: Array.isArray(item)
      ? item.map((x) => (typeof x === 'object' ? x?.name : x)).filter(Boolean).join(', ')
      : `${item || ''}${item && qty > 1 ? ` × ${qty}` : ''}`,
    amount: num(pick(o, ...ORDER_AMOUNT_KEYS)),
    commission: commission == null ? 0 : num(commission),
    statusKey,
    status: titleCase(statusKey || 'unknown'),
  }
}

function toRow(p, i) {
  const statusKey = String(pick(p, 'status', 'account_status') || '').toLowerCase()
  const [statusLabel, statusTone] = STATUS[statusKey] || [statusKey ? titleCase(statusKey) : 'Unknown', 'gray']
  const service = pick(p, 'service', 'service_type', 'category', 'type') || ''
  const pgs = pick(p, 'connected_pgs', 'pgs_count', 'connected_pg_count', 'pg_count')
  return {
    id: pick(p, 'partner_id', 'id', 'supplier_id') ?? i,
    name: String(pick(p, 'business_name', 'partner_name', 'name', 'shop_name') || '').trim(),
    contact: String(pick(p, 'contact_name', 'owner_name', 'contact_person') || '').trim(),
    phone: String(pick(p, 'phone', 'contact_phone', 'mobile') || '').trim(),
    serviceKey: String(service).toLowerCase(),
    service: serviceLabel(service),
    city: String(pick(p, 'city') || '').trim(),
    pgs: Array.isArray(pgs) ? pgs.length : num(pgs),
    deliveries: num(pick(p, 'deliveries_30d', 'orders_30d', 'deliveries_last_30_days', 'deliveries')),
    owed: num(pick(p, 'owed_by_pgs', 'owed_amount', 'outstanding', 'amount_owed', 'pending_amount')),
    status: statusKey === 'approved' ? 'active' : /pending|waiting/.test(statusKey) ? 'pending' : statusKey === 'blocked' ? 'suspended' : statusKey,
    statusLabel,
    statusTone,
  }
}

export default function Partners() {
  const [params, setParam] = useUrlFilters()
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'partners'
  const service = params.get('service') || ''
  const status = params.get('status') || ''
  const city = params.get('city') || ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Number(params.get('limit')) || 25
  const [q, setQ] = useState(params.get('q') || '')
  const search = useDebounced(q.trim())

  useEffect(() => {
    if ((params.get('q') || '') !== search) setParam({ q: search, page: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const isPartners = tab === 'partners'
  const { data, loading, error, reload } = useApiList(PATH, { tab, service, status, city, search, page, limit }, '/partners')

  const counts = data?.tab_counts || {}
  const fresh = data && (!data.tab || data.tab === tab)
  const items = fresh ? data.items || [] : []

  const allRows = useMemo(() => (isPartners ? items.map(toRow) : []), [items, isPartners])
  // Also checked here in case the server ignores a filter.
  const rows = useMemo(
    () => allRows.filter((r) => (!service || r.serviceKey === service) && (!status || r.status === status) && (!city || r.city === city)),
    [allRows, service, status, city],
  )
  const sortState = useSort(rows, { id: 'partner', key: 'name', dir: 'asc' })

  // Typed orders table when the rows look like orders, otherwise show whatever fields come back.
  const typedOrders = !isPartners && items.some((o) => o && ORDER_AMOUNT_KEYS.some((k) => k in o))
  const orders = useMemo(() => (typedOrders ? items.map(toOrder) : []), [items, typedOrders])
  const orderSort = useSort(orders, { id: 'date', key: 'atTs', dir: 'desc' })

  // Service options: the known list plus any service the backend sent that is not in it.
  const serviceOptions = useMemo(() => {
    const seen = new Map()
    KNOWN_SERVICES.forEach((k) => seen.set(k, serviceLabel(k)))
    allRows.forEach((r) => r.serviceKey && !seen.has(r.serviceKey) && seen.set(r.serviceKey, r.service))
    if (service && !seen.has(service)) seen.set(service, serviceLabel(service))
    return [...seen]
  }, [allRows, service])
  const cities = data?.cities || []
  const cityOptions = city && !cities.includes(city) ? [city, ...cities] : cities

  const pg = data?.pagination || { page, limit, total: 0, total_pages: 1 }
  const from = pg.total ? (pg.page - 1) * pg.limit + 1 : 0
  const to = Math.min(pg.total, (pg.page - 1) * pg.limit + items.length)
  const noun = isPartners ? 'partners' : 'orders'
  const filtered = Boolean(q || service || status || city)

  const exportRows = typedOrders
    ? orders.map((o) => ({ order_id: o.id, date: o.at ? o.at.toISOString().slice(0, 10) : '', partner: o.partner, service: o.service, pg: o.pg, order: o.order, amount: o.amount, commission: o.commission, status: o.status }))
    : isPartners
    ? rows.map((r) => ({ partner_id: r.id, partner: r.name, contact: r.contact, phone: r.phone, service: r.service, city: r.city, connected_pgs: r.pgs, deliveries_30d: r.deliveries, owed_by_pgs: r.owed, status: r.statusLabel }))
    : items

  return (
    <div>
      <PageHeader
        title="Service partners"
        subtitle="Suppliers on the Urnest Partner app: gas, groceries, water, laundry and repairs."
        actions={<CopyLinkButton />}
      />

      <div className="flex gap-1 border-b border-line">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => k !== tab && setParam({ tab: k === 'partners' ? '' : k, status: '', page: '' })}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-bold transition ${tab === k ? 'border-lime text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
          >
            {label}
            {counts[k] != null && (
              <span className={`rounded-full px-1.5 py-px text-[0.6563rem] font-bold tabular-nums ${tab === k ? 'bg-white/10 text-zinc-100' : 'bg-white/5 text-zinc-400'}`}>{fmt(counts[k])}</span>
            )}
          </button>
        ))}
      </div>

      {!isPartners && <CommissionPanel serviceLabel={serviceLabel} onChanged={reload} />}

      <div className="mb-3 mt-4 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder={isPartners ? 'Search partner, contact, phone or city' : 'Search orders'} />
        <Select value={service || 'all'} onChange={(v) => setParam({ service: v === 'all' ? '' : v, page: '' })} options={[['all', 'Every service'], ...serviceOptions]} />
        <Select value={status || 'all'} onChange={(v) => setParam({ status: v === 'all' ? '' : v, page: '' })} options={[['all', 'Any status'], ...(isPartners ? STATUS_FILTER : ORDER_STATUS_FILTER)]} />
        <Select value={city || 'all'} onChange={(v) => setParam({ city: v === 'all' ? '' : v, page: '' })} options={[['all', 'All cities'], ...cityOptions]} />
        <ExportButton rows={exportRows} filename={`${tab}-page-${pg.page}.csv`} />
      </div>

      <ErrorBar message={error} onRetry={reload} Icon={Icon} />

      <TableShell
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {loading && !fresh ? `Loading ${noun}…` : pg.total ? `Showing ${from}–${to} of ${fmt(pg.total)} ${noun}` : `No ${noun}`}
              {isPartners && rows.length !== allRows.length && ` · ${rows.length} match your filters on this page`}
            </span>
            <div className="flex items-center gap-3">
              <Select value={String(limit)} onChange={(v) => setParam({ limit: v === '25' ? '' : v, page: '' })} options={[['25', '25 per page'], ['50', '50 per page'], ['100', '100 per page']]} />
              <Pager page={pg.page || page} totalPages={pg.total_pages || 1} onPage={(p) => setParam({ page: p > 1 ? String(p) : '' })} />
            </div>
          </div>
        }
      >
        {loading && !fresh ? (
          <tbody><SkeletonRows cols={7} /></tbody>
        ) : !isPartners && !typedOrders ? (
          <GenericTable items={items} />
        ) : !isPartners ? (
          <>
            <thead className="bg-black/20">
              <tr className="border-b border-line">
                <SortTh id="date" sortKey="atTs" sortState={orderSort}>Date</SortTh>
                <SortTh id="opartner" sortKey="partner" sortState={orderSort}>Partner</SortTh>
                <th className="th">PG</th>
                <th className="th">Order</th>
                <SortTh id="amount" sortKey="amount" sortState={orderSort} className="text-right">Amount</SortTh>
                <SortTh id="commission" sortKey="commission" sortState={orderSort} className="text-right">Commission</SortTh>
                <SortTh id="ostatus" sortKey="status" sortState={orderSort}>Status</SortTh>
              </tr>
            </thead>
            <tbody className={loading ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
              {orderSort.sorted.map((o) => (
                <tr key={o.id} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
                  <td className="td text-zinc-100">{dayLabel(o.at)}</td>
                  <td className="td">
                    <div className="max-w-[240px] truncate font-bold text-white" title={o.partner}>{o.partner || '—'}</div>
                    {o.service && <div className="mt-0.5 text-xs text-zinc-400">{o.service}</div>}
                  </td>
                  <td className="td text-zinc-100">{o.pg || '—'}</td>
                  <td className="td text-zinc-100"><div className="max-w-[260px] truncate" title={o.order}>{o.order || '—'}</div></td>
                  <td className="td text-right font-semibold tabular-nums text-white">{money(o.amount)}</td>
                  <td className="td text-right tabular-nums text-zinc-100">{o.commission ? money(o.commission) : <span className="text-zinc-500">—</span>}</td>
                  <td className="td"><Pill tone={orderTone(o.statusKey)}>{o.status}</Pill></td>
                </tr>
              ))}
            </tbody>
          </>
        ) : (
          <>
            <thead className="bg-black/20">
              <tr className="border-b border-line">
                <SortTh id="partner" sortKey="name" sortState={sortState}>Partner</SortTh>
                <SortTh id="service" sortKey="service" sortState={sortState}>Service</SortTh>
                <SortTh id="city" sortKey="city" sortState={sortState}>City</SortTh>
                <SortTh id="pgs" sortKey="pgs" sortState={sortState} className="text-right">Connected PGs</SortTh>
                <SortTh id="deliveries" sortKey="deliveries" sortState={sortState} className="text-right">Deliveries (30 days)</SortTh>
                <SortTh id="owed" sortKey="owed" sortState={sortState} className="text-right">Owed by PGs</SortTh>
                <SortTh id="status" sortKey="statusLabel" sortState={sortState}>Status</SortTh>
              </tr>
            </thead>
            <tbody className={loading ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
              {sortState.sorted.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
                  <td className="td">
                    <div className={`max-w-[260px] truncate font-bold ${r.name ? 'text-white' : 'text-zinc-500'}`} title={r.name}>{r.name || `Partner #${r.id}`}</div>
                    <div className="mt-0.5 text-xs text-zinc-400">
                      {[r.contact, r.phone && prettyPhone(r.phone)].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </td>
                  <td className="td text-zinc-100">{r.service || '—'}</td>
                  <td className="td text-zinc-100">{r.city || '—'}</td>
                  <td className="td text-right font-semibold tabular-nums text-zinc-100">{fmt(r.pgs)}</td>
                  <td className="td text-right font-semibold tabular-nums text-zinc-100">{fmt(r.deliveries)}</td>
                  <td className={`td text-right font-bold tabular-nums ${r.owed ? 'text-white' : 'text-zinc-500'}`}>{r.owed ? inr(r.owed) : '—'}</td>
                  <td className="td"><Pill tone={r.statusTone}>{r.statusLabel}</Pill></td>
                </tr>
              ))}
              {!loading && !error && !rows.length && (
                <tr><td colSpan={7} className="td py-12 text-center text-zinc-400">{filtered ? 'No partners match these filters.' : 'No service partners yet.'}</td></tr>
              )}
            </tbody>
          </>
        )}
      </TableShell>
    </div>
  )
}
