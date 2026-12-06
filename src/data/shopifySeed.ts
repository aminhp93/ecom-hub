// Mockup HTML Shopify của từng store (KAN-93/94/95). Snapshot 2026-11-11 từ README của các session
// (stores/<store>/4-shopify/README.md). Bản hiện tại (style Noctanest, nhiều ảnh ít chữ) do Claude dựng
// HTML; bản đầu do Muse dựng (0 credit theo Muse) chỉ còn ở link Muse, chưa lưu mã nguồn.
export interface ShopifyPreview {
  task: string
  taskUrl: string
  status: string
  /** Link bản Muse đầu tiên (cần đăng nhập Muse), chỉ để đối chiếu. */
  museUrl: string
  threadUrl: string
  credit: string
  asOf: string
  madeBy: string
  images: string
  includes: string[]
  missing: string[]
  placeholders: string[]
  notes: string[]
  /** Thư mục kết quả của session (tính từ working/). */
  folder: string
}

export const JIRA = 'https://phamsworkspace-42448765.atlassian.net/browse/'
export const COMMON_MISSING = ['Checkout và thanh toán thật', 'Email đơn hàng', 'Pixel Meta/TikTok', 'Domain', 'Đơn test end-to-end', 'Store Shopify thật (chưa tạo)']
export const STYLE = 'Style Noctanest: nền tối #070B14, chữ kem, nhấn hổ phách, serif + Inter, nút viên thuốc'

