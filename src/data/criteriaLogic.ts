// Kiểu và hàm thuần cho tiêu chí + flow (đọc từ Supabase criteria_items, video_flows).
export interface CritRow { item_set: 'gate' | 'ads' | 'social' | 'rule'; id: string; position: number; name: string; how: string | null; src: string | null; source_doc: string | null; version: string | null }
export interface FlowRow { flow: string; label: string; legacy: boolean; position: number }

export function groupCriteria(rows: CritRow[]): Record<CritRow['item_set'], CritRow[]> {
  const out: Record<CritRow['item_set'], CritRow[]> = { gate: [], ads: [], social: [], rule: [] }
  for (const r of rows) out[r.item_set]?.push(r)
  for (const k of Object.keys(out) as CritRow['item_set'][]) out[k].sort((a, b) => a.position - b.position)
  return out
}
export function flowLabelMap(rows: FlowRow[]): Record<string, string> {
  return Object.fromEntries(rows.map((r) => [r.flow, r.label]))
}

