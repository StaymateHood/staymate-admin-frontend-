import { useMemo } from 'react'
import { Pill } from './ui.jsx'
import { parseDate, titleCase } from './list.jsx'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const inr2 = (n) => '₹' + (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function longDate(s) {
  const d = parseDate(s)
  return d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : null
}

// For list tabs whose response shape is not known yet: shows whatever simple fields come back,
// with dates, amounts, yes/no flags and statuses formatted.
export default function GenericTable({ items }) {
  const cols = useMemo(() => {
    const first = items.find(Boolean) || {}
    return Object.keys(first).filter((k) => first[k] === null || ['string', 'number', 'boolean'].includes(typeof first[k])).slice(0, 9)
  }, [items])
  const cell = (k, v) => {
    if (v === null || v === undefined || v === '') return <span className="text-zinc-500">—</span>
    if (/(_at|_date|date)$/.test(k) && parseDate(v)) return longDate(v)
    if (/(amount|total|price|gst|fee|discount)/.test(k) && !Number.isNaN(Number(v)) && typeof v !== 'boolean') return inr2(v)
    if (/^(is_|has_)/.test(k) || typeof v === 'boolean') return Number(v) ? 'Yes' : 'No'
    if (/status/.test(k)) return <Pill tone={/paid|active|live|success/i.test(v) ? 'green' : /fail|expired|cancel/i.test(v) ? 'red' : 'gray'}>{titleCase(String(v))}</Pill>
    return String(v)
  }
  return (
    <>
      <thead className="bg-black/20">
        <tr className="border-b border-line">{cols.map((k) => <th key={k} className="th">{titleCase(k.replace(/_id$/, ' ID'))}</th>)}</tr>
      </thead>
      <tbody>
        {items.map((it, i) => (
          <tr key={i} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
            {cols.map((k) => <td key={k} className="td">{cell(k, it[k])}</td>)}
          </tr>
        ))}
        {!items.length && (
          <tr><td colSpan={Math.max(1, cols.length)} className="td py-12 text-center text-zinc-400">Nothing here yet.</td></tr>
        )}
      </tbody>
    </>
  )
}
