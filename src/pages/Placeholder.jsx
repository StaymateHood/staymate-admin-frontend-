import Icon from '../components/Icon.jsx'
import { CopyLinkButton, PageHeader } from '../components/ui.jsx'

export default function Placeholder({ item }) {
  return (
    <div>
      <PageHeader title={item.label} subtitle={`Manage ${item.label.toLowerCase()} across every PG on Urnest.`} actions={<CopyLinkButton />} />
      <div className="card grid place-items-center px-6 py-20 text-center">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-lime-deep/60 text-lime ring-1 ring-lime/25">
          <Icon name={item.icon} className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-extrabold text-white">{item.label} is coming next</h2>
        <p className="mt-1 max-w-md text-sm text-zinc-300">This screen uses the same layout as PGs, Owners and Tenants. Share the reference for it and it can be built out the same way.</p>
      </div>
    </div>
  )
}
