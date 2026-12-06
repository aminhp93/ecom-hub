import { useMemo } from 'react'
import { useSb } from './sb'
import { groupCriteria, flowLabelMap, type CritRow, type FlowRow } from './criteriaLogic.ts'

export type { CritRow, FlowRow }

export function useCriteria() {
  const s = useSb<CritRow>('criteria_items?select=*&order=item_set.asc,position.asc')
  const sets = useMemo(() => groupCriteria(s.data), [s.data])
  return { loading: s.loading, error: s.error, sets }
}
/** Nhãn flow từ Supabase; trong lúc tải hoặc thiếu thì trả undefined (UI tự fallback). */
export function useFlowLabels(): Record<string, string> {
  const s = useSb<FlowRow>('video_flows?select=*&order=position.asc')
  return useMemo(() => flowLabelMap(s.data), [s.data])
}
