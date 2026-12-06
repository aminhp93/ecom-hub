import type { GateKey, GateState, LedgerStatus, RightsStatus } from './types'

// Dữ liệu nghiệp vụ flow (nhãn, router, workflow...) nằm ở Supabase: video_flows, video_flow_meta. Ở đây chỉ còn hằng số giao diện.
export const GATES: [GateKey, string][] = [['A', 'Cổng A · prompt'], ['C', 'Cổng C · ảnh neo'], ['B', 'Cổng B · video']]

export const GATE_TONE: Record<GateState, string> = { 'Đạt': 'ok', 'Không đạt': 'bad', 'Chưa review': 'warn', 'Không áp dụng': 'idle' }
export const RIGHTS_TONE: Record<RightsStatus, string> = { owned: 'ok', licensed: 'ok', permitted: 'ok', unknown: 'warn', not_permitted: 'bad' }
export const LEDGER_TONE: Record<LedgerStatus, string> = { approved: 'ok', pending: 'warn', blocked: 'bad' }
