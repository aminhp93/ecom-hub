// Chuyển từ tab Creative sang tab Social và mở đúng bài (kênh + id bài trong UI)
export const SOCIAL_NAV = 'store-hub:open-post'
let pending: { k: string; id: string } | null = null
export const requestOpenPost = (k: string, id: string) => { pending = { k, id }; window.dispatchEvent(new Event(SOCIAL_NAV)) }
export const takePendingPost = () => { const p = pending; pending = null; return p }
