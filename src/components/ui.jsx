import { useMemo, useState } from 'react'
import Icon from './Icon.jsx'

// Matches reference .brand: 34px mark, 18px display name, 10.5px uppercase subtitle.
export function Logo() {
  return (
    <div className="flex items-center gap-[10px]">
      <div className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-lime text-[#04140a]">
        <Icon name="door" className="h-5 w-5" strokeWidth={2.1} />
      </div>
      <div>
        <div className="font-display text-[18px] font-bold leading-[1.1] tracking-[-0.01em] text-white">Urnest</div>
        <div className="mt-[2px] text-[10.5px] uppercase tracking-[0.12em] text-[#6f877b]">Super admin</div>
      </div>
    </div>
  )
}

const TONES = {
  green: 'bg-lime/15 text-lime border-lime/25',
  red: 'bg-red-500/15 text-red-400 border-red-500/30',
  amber: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  blue: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  gray: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/25',
}

export function Pill({ tone = 'gray', children, dot = true, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.6875rem] font-semibold ${TONES[tone]} ${className}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function Avatar({ name, tone = 'green' }) {
  const initials = name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  const cls = tone === 'blue' ? 'bg-sky-700/40 text-sky-200 ring-sky-500/30' : 'bg-lime-deep/70 text-lime ring-lime/25'
  return <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[0.6875rem] font-bold ring-1 ${cls}`}>{initials}</div>
}

export function Progress({ value, className = 'w-28' }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-zinc-700/60 ${className}`}>
      <div className="h-full rounded-full bg-gradient-to-r from-[#2fbf63] to-[#4fd884]" style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[26px] font-bold leading-[1.15] tracking-[-0.02em] text-white">{title}</h1>
        <p className="mt-1.5 text-[0.875rem] text-zinc-400">{subtitle}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function CopyLinkButton() {
  const [copied, setCopied] = useState(false)
  return (
    <button
      className="btn-ghost"
      onClick={() => {
        navigator.clipboard?.writeText(window.location.href).catch(() => {})
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
    >
      <Icon name={copied ? 'check' : 'link'} className="h-3.5 w-3.5" />
      {copied ? 'Copied' : 'Copy link'}
    </button>
  )
}

export function ExportButton({ rows, filename }) {
  return (
    <button
      className="btn-ghost"
      onClick={() => {
        if (!rows.length) return
        const keys = Object.keys(rows[0])
        const csv = [keys.join(','), ...rows.map((r) => keys.map((k) => `"${String(r[k] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n')
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        a.click()
        URL.revokeObjectURL(url)
      }}
    >
      <Icon name="download" className="h-3.5 w-3.5" /> Export CSV
    </button>
  )
}

export function SearchInput({ value, onChange, placeholder }) {
  return <input className="input min-w-[13.75rem] flex-1" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
}

export function Select({ value, onChange, options, className = '' }) {
  return (
    <select className={`select ${className}`} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => {
        const [v, label] = Array.isArray(o) ? o : [o, o]
        return <option key={v} value={v} className="bg-panel">{label}</option>
      })}
    </select>
  )
}

// Sortable column header + hook
export function useSort(rows, initial = null) {
  const [sort, setSort] = useState(initial)
  const sorted = useMemo(() => {
    if (!sort) return rows
    const { key, dir } = sort
    return [...rows].sort((a, b) => {
      const va = typeof key === 'function' ? key(a) : a[key]
      const vb = typeof key === 'function' ? key(b) : b[key]
      const c = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb))
      return dir === 'asc' ? c : -c
    })
  }, [rows, sort])
  const toggle = (id, key) =>
    setSort((s) => (s?.id === id ? { id, key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { id, key, dir: 'asc' }))
  return { sorted, sort, toggle }
}

export function SortTh({ id, sortKey, sortState, children, className = '' }) {
  const active = sortState.sort?.id === id
  return (
    <th className={`th ${className}`}>
      <button className={`inline-flex items-center gap-1 uppercase hover:text-zinc-200 ${active ? 'text-zinc-100' : ''}`} onClick={() => sortState.toggle(id, sortKey ?? id)}>
        {children}
        <Icon name="sort" className="h-3 w-3 opacity-70" />
      </button>
    </th>
  )
}

export function TableShell({ children, footer }) {
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[62.5rem] border-collapse text-[0.8438rem] [&_td]:whitespace-nowrap">{children}</table>
      </div>
      {footer && <div className="border-t border-line px-4 py-3 text-xs text-zinc-400">{footer}</div>}
    </div>
  )
}
