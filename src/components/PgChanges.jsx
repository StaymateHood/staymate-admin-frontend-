import { Link } from 'react-router-dom'
import { parseDate, titleCase } from './list.jsx'

// Owner-side edits to a PG's prices and rooms. Works with or without property_id.
export const PG_CHANGES_PATH = '/pgs/pg_changes.php'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "1 Dec, 10:00 am"
export function changeWhen(d) {
  if (!d) return '—'
  const h = d.getHours()
  const t = `${String(h % 12 || 12).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
  return `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''}, ${t}`
}

const FIELDS = {
  rent_per_bed: 'Rent per bed',
  rent_per_room: 'Rent per room',
  security_deposit: 'Security deposit',
  wifi_charge_amount: 'Wi-Fi charge',
  electricity_charge_amount: 'Electricity charge',
  maintenance_charge: 'Maintenance charge',
  food_charge: 'Food charge',
  notice_period: 'Notice period',
}
export const fieldLabel = (f) => FIELDS[f] || titleCase(f || '')

export const CHANGE_TYPES = { added: ['Added', 'bg-lime'], updated: ['Changed', 'bg-sky-400'], removed: ['Removed', 'bg-red-400'], deleted: ['Removed', 'bg-red-400'] }
export const AREAS = { pg: 'PG pricing', room: 'Room' }

// 7000 -> ₹7,000, "300.00" -> ₹300. Text like "2 Sharing | 9000" is tidied, not converted.
export function money(v) {
  if (v == null || v === '') return ''
  const s = String(v).trim()
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Math.round(Number(s) * 100) / 100
    return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
  }
  if (/^[\d.,\s]+$/.test(s)) return s.split(',').map((x) => money(x.trim())).join(', ')
  return s.split('|').map((x) => { const t = x.trim(); return /^\d+(\.\d+)?$/.test(t) ? money(t) : t }).join(' · ')
}

export function toChange(c) {
  const at = parseDate(c.changed_at)
  const type = String(c.change_type || '').toLowerCase()
  const area = String(c.area || '').toLowerCase()
  const room = c.room_number ? `Room ${c.room_number}` : c.room_id ? `Room #${c.room_id}` : ''
  const field = c.field_name ? fieldLabel(c.field_name) : ''
  let title
  if (area === 'room' && type === 'added') title = `${room || 'Room'} added`
  else if (area === 'room' && (type === 'removed' || type === 'deleted')) title = `${room || 'Room'} removed`
  else if (area === 'room') title = [room, field].filter(Boolean).join(' · ') || 'Room changed'
  else title = field ? `${field} ${type === 'added' ? 'set' : type === 'removed' ? 'removed' : 'changed'}` : `${titleCase(type || 'changed')}`
  return {
    id: c.change_id,
    at,
    atTs: at?.getTime() || 0,
    propertyId: c.property_id,
    pgName: (c.pg_name || '').trim() || (c.property_id ? `PG #${c.property_id}` : ''),
    area,
    areaLabel: AREAS[area] || titleCase(area),
    type,
    typeLabel: CHANGE_TYPES[type]?.[0] || titleCase(type),
    dot: CHANGE_TYPES[type]?.[1] || 'bg-zinc-500',
    title,
    field: c.field_name || '',
    oldValue: money(c.old_value),
    newValue: money(c.new_value),
    bySharing: Array.isArray(c.by_sharing) ? c.by_sharing.map((b) => ({ sharing: b.sharing, old: money(b.old), new: money(b.new) })) : [],
  }
}

// Old → new. When by_sharing is present it says exactly which sharing moved, which reads better than the raw list.
export function ChangeValues({ r }) {
  if (r.bySharing.length) {
    return (
      <div className="space-y-0.5">
        {r.bySharing.map((b, i) => (
          <div key={i} className="text-sm">
            <span className="text-zinc-400">{b.sharing}: </span>
            <span className="text-zinc-500 line-through decoration-zinc-600">{b.old || '—'}</span>
            <span className="px-1.5 text-zinc-500">→</span>
            <span className="font-semibold text-white">{b.new || '—'}</span>
          </div>
        ))}
      </div>
    )
  }
  if (!r.oldValue) return <span className="font-semibold text-white">{r.newValue || '—'}</span>
  return (
    <span className="text-sm">
      <span className="text-zinc-500 line-through decoration-zinc-600">{r.oldValue}</span>
      <span className="px-1.5 text-zinc-500">→</span>
      <span className="font-semibold text-white">{r.newValue || '—'}</span>
    </span>
  )
}

// Compact list used in the PG panel.
export function ChangeList({ rows, empty = 'No price or room changes yet.' }) {
  if (!rows.length) return <div className="card p-6 text-sm text-zinc-400">{empty}</div>
  return (
    <div className="card divide-y divide-line">
      {rows.map((r) => (
        <div key={r.id} className="flex items-start gap-3 px-4 py-3">
          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${r.dot}`} title={r.typeLabel} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">{r.title}</div>
            <div className="mt-0.5"><ChangeValues r={r} /></div>
          </div>
          <span className="shrink-0 whitespace-nowrap font-mono text-xs text-zinc-500">{changeWhen(r.at)}</span>
        </div>
      ))}
    </div>
  )
}

export const pgLink = (r) => (r.propertyId ? <Link to={`/pgs?open=${r.propertyId}`} className="font-semibold text-zinc-100 hover:text-lime">{r.pgName}</Link> : <span className="text-zinc-500">—</span>)
