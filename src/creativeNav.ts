// Từ trang Video reference mở đúng chi tiết creative: lưu yêu cầu chờ, StoreDetail chuyển tab Creative, CreativeBoard mở popup (KAN-157)
export const CREATIVE_NAV = 'store-hub:open-creative'
let pending: string | null = null
export const requestOpenCreative = (sid: string, creativeId: string) => {
  pending = creativeId
  window.dispatchEvent(new Event(CREATIVE_NAV))
  window.location.hash = `#/store/${encodeURIComponent(sid)}`
}
// Từ bảng Sản phẩm: bấm ô đếm Creative → tab Creative (cùng bảng) lọc theo Product ID (KAN-178)
let pendingProduct: string | undefined
export const requestCreativeProduct = (sid: string, productId: string) => {
  pendingProduct = productId
  window.dispatchEvent(new Event(CREATIVE_NAV))
  window.history.replaceState(null, '', `#/store/${encodeURIComponent(sid)}/creative`)
}
export const takePendingProduct = () => { const p = pendingProduct; pendingProduct = undefined; return p }
export const hasPendingCreative = () => pending !== null
export const takePendingCreative = () => { const p = pending; pending = null; return p }

// Mở popup chi tiết creative ngay tại chỗ (không đổi tab): CreativeBoard đang mount sẽ bắt sự kiện này (KAN-178)
export const CREATIVE_POPUP = 'store-hub:creative-popup'
export const openCreativePopup = (uiId: string) => window.dispatchEvent(new CustomEvent(CREATIVE_POPUP, { detail: uiId }))
export const SLUG_OF_CODE: Record<string, string> = { AQ: 'aquanest', WW: 'whiskerwall', HB: 'heartbond', GC: 'gracecanvas' }
/** ID trong DB (AQ-101-01) → ID trên UI (aquanest-101-01) */
export const uiCreativeId = (dbId: string): string => { if (/^[A-Z]{2}-C\d+$/.test(dbId)) return dbId; const m = dbId.match(/^([A-Z]{2})-(.+)$/); return m && SLUG_OF_CODE[m[1]] ? `${SLUG_OF_CODE[m[1]]}-${m[2]}` : dbId }
