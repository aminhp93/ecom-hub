import type { MarketProduct } from './marketTypes'
import { sbGet } from './sb'

/** Sản phẩm Market Research: nguồn là bảng Supabase `market_products` (không còn seed/localStorage). */
export interface MarketRepo {
  list(): Promise<MarketProduct[]>
  /** Cập nhật một dòng (khóa theo STT `n`). */
  update(item: MarketProduct): Promise<MarketProduct>
  /** Nạp lại từ Supabase (bỏ chỉnh sửa chưa lưu). */
  reset(): Promise<MarketProduct[]>
}

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
type Row = { n: number; name: string; description: string | null; name_url: string | null; image: string | null; facebook: string | null; website: string | null; review: string | null; next_step: string | null; note: string | null }
const fromRow = (r: Row): MarketProduct => ({ n: r.n, name: r.name, desc: r.description ?? '', nameUrl: r.name_url ?? '', image: r.image ?? '', facebook: r.facebook ?? '', website: r.website ?? '', review: r.review ?? '', next: r.next_step ?? '', note: r.note ?? '' })
const toRow = (p: MarketProduct) => ({ name: p.name, description: p.desc, name_url: p.nameUrl, image: p.image, facebook: p.facebook, website: p.website, review: p.review, next_step: p.next, note: p.note, updated_at: new Date().toISOString() })
const list = async () => (await sbGet<Row>('market_products?select=*&order=n.asc')).map(fromRow)

export const supabaseMarketRepo: MarketRepo = {
  list,
  async update(item) {
    const r = await fetch(`${URL_}/rest/v1/market_products?n=eq.${item.n}`, { method: 'PATCH', headers: { apikey: KEY_!, Authorization: `Bearer ${KEY_!}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(toRow(item)) })
    if (!r.ok) throw new Error(`Supabase market_products: ${r.status}`)
    return structuredClone(item)
  },
  reset: list,
}
export const marketRepo: MarketRepo = supabaseMarketRepo
