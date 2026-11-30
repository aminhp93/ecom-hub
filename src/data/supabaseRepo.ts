import type { Store } from './types'
import type { StoreRepo } from './repo'
import { buildStores, type SupabaseRows } from './supabaseMap'

/**
 * Đọc Store từ Supabase (project ecom-hub) bằng khóa công khai, qua REST (không thêm thư viện).
 * Biến môi trường (.env.local): VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY.
 * Web CHỈ ĐỌC Supabase. create/update/remove chỉ lưu ở trình duyệt này (localStorage, ghi đè theo seedRev như localRepo), không ghi lên Supabase.
 * Quay lại nguồn cũ: đổi một dòng ở data/index.ts về localRepo.
 */
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const EDITS = 'store-hub:sb-edits:v1'
const TABLES = ['stores', 'store_info', 'products', 'media_assets', 'creatives', 'creative_reviews', 'social_channels', 'social_posts'] as const
const PAGE = 1000

async function fetchTable(t: string): Promise<Record<string, any>[]> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local')
  const out: Record<string, any>[] = []
  for (let from = 0; ; from += PAGE) {
    const r = await fetch(`${URL_}/rest/v1/${t}?select=*`, {
      headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}`, 'Range-Unit': 'items', Range: `${from}-${from + PAGE - 1}` },
    })
    if (!r.ok) throw new Error(`Supabase ${t}: ${r.status}`)
    const rows = (await r.json()) as Record<string, any>[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

function readEdits(): Record<string, Store> {
  try { return JSON.parse(localStorage.getItem(EDITS) ?? '{}') } catch { return {} }
}
function writeEdits(e: Record<string, Store>): void {
  try { localStorage.setItem(EDITS, JSON.stringify(e)) } catch { /* không lưu được: giữ trong phiên */ }
}

let cache: Store[] | null = null
let loading: Promise<Store[]> | null = null
async function all(): Promise<Store[]> {
  if (cache) return cache
  loading ??= (async () => {
    const got = await Promise.all(TABLES.map((t) => fetchTable(t)))
    const rows = Object.fromEntries(TABLES.map((t, i) => [t, got[i]])) as unknown as SupabaseRows
    const edits = readEdits()
    // Bản sửa trong trình duyệt chỉ dùng khi seedRev trên Supabase chưa mới hơn (giống localRepo)
    const stores = buildStores(rows).map((s) => {
      const e = edits[s.id]
      return e && (s.seedRev ?? 0) <= (e.seedRev ?? 0) ? e : s
    })
    const have = new Set(stores.map((s) => s.id))
    for (const e of Object.values(edits)) if (!have.has(e.id)) stores.push(e)
    cache = stores
    return stores
  })().finally(() => { loading = null })
  return loading
}
const save = (next: Store[]): void => {
  cache = next
  writeEdits(Object.fromEntries(next.map((s) => [s.id, s])))
}

export const supabaseRepo: StoreRepo = {
  async list() { return structuredClone(await all()) },
  async get(id) { const s = (await all()).find((x) => x.id === id); return s ? structuredClone(s) : undefined },
  async create(store) {
    const cur = await all()
    let id = store.id
    const taken = new Set(cur.map((s) => s.id))
    for (let i = 2; taken.has(id); i++) id = `${store.id}-${i}`
    const created = { ...store, id }
    save([...cur, created])
    return structuredClone(created)
  },
  async update(store) { save((await all()).map((s) => (s.id === store.id ? store : s))); return structuredClone(store) },
  async remove(id) { save((await all()).filter((s) => s.id !== id)) },
  async reset() { try { localStorage.removeItem(EDITS) } catch { /* bỏ qua */ } cache = null },
}
