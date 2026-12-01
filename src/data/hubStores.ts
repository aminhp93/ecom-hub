import type { Store } from './types'
/** Danh sách store đầy đủ (kèm products) do App ghi mỗi lần render, để tab Market Research mở được chi tiết SP giống trang Store. */
export const hub: { stores: Store[] } = { stores: [] }
