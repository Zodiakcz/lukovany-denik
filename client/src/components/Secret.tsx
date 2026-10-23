import { useState } from 'react'

// A value shown once (temporary password, connector address) with a copy button.
export function Secret({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(value).catch(() => null)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wider text-warm/70">{label}</div>
      <div className="mt-1 flex items-stretch gap-2">
        <code className="min-w-0 flex-1 break-all rounded-md bg-cream px-3 py-2 font-mono text-sm">{value}</code>
        <button className="btn-ghost shrink-0 ring-1 ring-black/10" onClick={copy}>
          {copied ? 'Zkopírováno' : 'Kopírovat'}
        </button>
      </div>
    </div>
  )
}
