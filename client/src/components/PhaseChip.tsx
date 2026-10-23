import type { Phase } from '@/lib/types'
import { phase, PHASE_SINGULAR } from '@/lib/phases'

export function PhaseChip({ value }: { value: Phase }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${phase(value).chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${phase(value).dot}`} />
      {PHASE_SINGULAR[value]}
    </span>
  )
}
