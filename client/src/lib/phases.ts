import type { Phase } from './types'

export const PHASES: { key: Phase; label: string; hint: string; dot: string; chip: string }[] = [
  { key: 'NAPAD', label: 'Nápady', hint: 'Co by se dalo udělat', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-800 ring-amber-200' },
  { key: 'PRIPRAVA', label: 'Příprava', hint: 'Zjišťuje se, plánuje, shání peníze', dot: 'bg-sky-600', chip: 'bg-sky-50 text-sky-800 ring-sky-200' },
  { key: 'REALIZACE', label: 'Realizace', hint: 'Už se dělá', dot: 'bg-green', chip: 'bg-green-light text-green-dark ring-green/30' },
  { key: 'HOTOVO', label: 'Hotovo', hint: 'Uzavřené', dot: 'bg-stone-400', chip: 'bg-stone-100 text-stone-600 ring-stone-200' },
]

export const phase = (key: Phase) => PHASES.find((p) => p.key === key)!

// Singular form for sentences: "přesunul do fáze Realizace"
export const PHASE_SINGULAR: Record<Phase, string> = {
  NAPAD: 'Nápad',
  PRIPRAVA: 'Příprava',
  REALIZACE: 'Realizace',
  HOTOVO: 'Hotovo',
}

// A věc in progress that nobody has touched for this long gets a quiet marker.
export const QUIET_DAYS = 30
