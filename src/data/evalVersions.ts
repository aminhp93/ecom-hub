/** Phiên bản đánh giá của trang "Đánh giá chung" (Amin 06/12/2026): 5 tab = tổng hợp 4 store + từng store.
 *  Danh mục nằm ở Supabase bảng `eval_versions` (KHÔNG hardcode).
 *  LUẬT (Amin 11/12/2026): mỗi version có 2 file cùng tên: Markdown (bản gốc) ở Drive + HTML (visualize) trong repo này ở `public/danh-gia/<thư mục>/` (Drive không xem trước được HTML).
 *  Đánh giá lại = thêm dòng version mới (v tăng dần), không ghi đè version cũ.
 *  Thêm version mới: tạo `lan-<n>-<ngày>-<tên>.md` trên Drive + `public/danh-gia/.../lan-<n>-<ngày>-<tên>.html` trong repo (ảnh kèm: bản thu nhỏ cạnh file), rồi insert 1 dòng eval_versions (html_path = 'public/danh-gia/...'). */
/** Loại đánh giá (Amin 11/12/2026): chung · market research · video creative. Mỗi loại có version tăng dần riêng. */
export type EvalCategory = 'general' | 'market' | 'creative' | 'results'
export const EVAL_CATEGORIES: { key: EvalCategory; label: string; hint: string }[] = [
  { key: 'general', label: 'Đánh giá chung', hint: 'Cơ hội và rủi ro của 4 store.' },
  { key: 'market', label: 'Đánh giá market research', hint: 'Kết quả tổng hợp market research: đối thủ, sản phẩm, mức giá, phân khúc.' },
  { key: 'creative', label: 'Đánh giá video creative', hint: 'Plan và kết quả creative: đề xuất creative, lịch và kết quả đăng social.' },
  { key: 'results', label: 'Đánh giá kết quả store', hint: 'Kết quả bán hàng thật: đơn, traffic, phễu mua hàng và việc cần cải thiện.' },
]
export interface EvalVersion {
  id: number; tab_key: string; category?: EvalCategory; tab_label: string; tab_order: number; v: number
  /** YYYY-MM-DD */
  evaluated_on: string
  task_key: string | null; note: string | null
  /** md_path: tương đối từ Working/ trên Drive. html_path: từ gốc repo store-hub (public/danh-gia/...), web mở tại /danh-gia/... */
  md_path: string; html_path: string
  /** Id Drive (file .md, file .html, thư mục chứa) — web chỉ mở bằng link Drive. */
  md_drive_id: string | null; html_drive_id: string | null; folder_drive_id: string | null
}
export interface EvalTab { key: string; name: string; versions: EvalVersion[] }

/** Gom các dòng eval_versions thành tab theo tab_order. */
export function groupTabs(rows: EvalVersion[]): EvalTab[] {
  const m = new Map<string, EvalTab & { order: number }>()
  for (const r of rows) {
    const t = m.get(r.tab_key) ?? { key: r.tab_key, name: r.tab_label, order: r.tab_order, versions: [] }
    t.versions.push(r); m.set(r.tab_key, t)
  }
  return [...m.values()].sort((a, b) => a.order - b.order).map(({ order: _o, ...t }) => t)
}
/** Version mới nhất = số v lớn nhất (không phụ thuộc thứ tự). */
export const latestVersion = (t: EvalTab): EvalVersion | undefined => t.versions.reduce<EvalVersion | undefined>((a, b) => (!a || b.v > a.v ? b : a), undefined)
export const versionsNewestFirst = (t: EvalTab): EvalVersion[] => [...t.versions].sort((a, b) => b.v - a.v)
export const nextVersionNo = (t: EvalTab): number => (latestVersion(t)?.v ?? 0) + 1
