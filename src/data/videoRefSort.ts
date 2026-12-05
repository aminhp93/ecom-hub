/** Logic sắp xếp bảng Video reference (thuần, có test ở tests/videoRefSort.test.ts). */
export type SortKey = 'ref_no' | 'duration_s' | 'views' | 'likes' | 'orders' | 'gmv_usd' | 'sales_28d' | 'sales_90d' | 'unused_first'
export type SortDir = 'asc' | 'desc'
export interface SortState { key: SortKey; dir: SortDir }

export const DEFAULT_SORT: SortState = { key: 'ref_no', dir: 'asc' }

export const SORT_LABEL: Record<SortKey, string> = {
  ref_no: 'Mã VR', duration_s: 'Thời lượng', views: 'View', likes: 'Like', orders: 'Đơn video', gmv_usd: 'GMV video',
  sales_28d: 'Bán 28 ngày', sales_90d: 'Bán 90 ngày', unused_first: 'Chưa dùng trước (view cao)',
}

export interface SortRow { ref_no: number; duration_s: number | null; views: number | null; likes: number | null; orders: number | null; gmv_usd: number | null; sales_28d: number | null; sales_90d: number | null }

/** Giá trị rỗng/không hợp lệ coi như thiếu → luôn xuống cuối, bất kể chiều. */
const val = (x: number | null | undefined): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)
/** Thời lượng 0 hiển thị là "—" trên bảng nên coi là thiếu (dữ liệu có 14 dòng duration_s = 0). */
const get = (r: SortRow, k: Exclude<SortKey, 'unused_first'>): number | null => { const x = val(r[k]); return k === 'duration_s' && x !== null && x <= 0 ? null : x }

/** Bấm lại cùng cột: đảo chiều. Cột khác: bắt đầu bằng chiều mặc định (VR tăng, số liệu giảm). */
export function nextSort(cur: SortState, key: SortKey): SortState {
  if (cur.key === key && key !== 'unused_first') return { key, dir: cur.dir === 'asc' ? 'desc' : 'asc' }
  return { key, dir: key === 'ref_no' || key === 'duration_s' ? 'asc' : 'desc' }
}

/** Trả về bản sao đã sắp xếp. `isUsed` chỉ cần cho unused_first. Thiếu giá trị luôn cuối; hoà thì theo ref_no tăng. */
export function sortRows<T extends SortRow>(rows: T[], s: SortState, isUsed: (r: T) => boolean = () => false): T[] {
  const sign = s.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    if (s.key === 'unused_first') {
      return (isUsed(a) ? 1 : 0) - (isUsed(b) ? 1 : 0) || cmpMissingLast(val(a.views), val(b.views), -1) || a.ref_no - b.ref_no
    }
    return cmpMissingLast(get(a, s.key), get(b, s.key), sign) || a.ref_no - b.ref_no
  })
}

function cmpMissingLast(x: number | null, y: number | null, sign: number): number {
  if (x === null && y === null) return 0
  if (x === null) return 1
  if (y === null) return -1
  return (x - y) * sign
}

/** Nhãn + mũi tên cho chỉ báo trạng thái sort. */
export const sortText = (s: SortState) => s.key === 'unused_first' ? SORT_LABEL.unused_first : `${SORT_LABEL[s.key]} ${s.dir === 'asc' ? '↑' : '↓'}`
