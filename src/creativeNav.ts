// Từ trang Video reference mở đúng chi tiết creative: lưu yêu cầu chờ, StoreDetail chuyển tab Creative, CreativeBoard mở popup (KAN-157)
export const CREATIVE_NAV = 'store-hub:open-creative'
let pending: string | null = null
export const requestOpenCreative = (sid: string, creativeId: string) => {
  pending = creativeId
  window.dispatchEvent(new Event(CREATIVE_NAV))
  window.location.hash = `#/store/${encodeURIComponent(sid)}`
}
export const hasPendingCreative = () => pending !== null
export const takePendingCreative = () => { const p = pending; pending = null; return p }
