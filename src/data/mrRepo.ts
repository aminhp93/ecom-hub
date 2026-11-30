import { useEffect, useState } from 'react'
import type { Store, Ov } from '../pages/StoreResearch'
import type { FmProd, FmVid, Sourcing } from './mrTypes'

/**
 * Market Research đọc từ Supabase (project ecom-hub, các bảng mr_*) bằng khóa công khai qua REST, chỉ đọc.
 * Dữ liệu nạp vào đối tượng `mr` (sửa tại chỗ) để các trang dùng chung; trang chờ `useMr()` báo sẵn sàng rồi mới vẽ.
 * Giá nhập hiển thị ở cột "Giá nhập ref" lấy từ bảng products (cost_ref_usd), cùng nguồn với trang store.
 */
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const PAGE = 1000
const STORE_OF: Record<string, string> = { WW: 'whiskerwall', AQ: 'aquanest', HB: 'heartbond', GC: 'gracecanvas' }

export interface Listing { product_id: string; legacy_id?: string; title: string; subtitle?: string; short_description?: string; description?: string; features?: string[]; how_to_use?: string[]; specs?: { k: string; v: string }[]; care?: string[]; notices?: string[]; images?: { file: string; path: string; role: string; alt: string; source: string }[]; status: string; source_note?: string }

export const mr = {
  stores: [] as Store[],
  ov: {} as Record<string, Ov>,
  fm: {} as Record<string, FmProd[]>,
  sourcing: {} as Record<string, Sourcing>,
  covers: {} as Record<string, string>,
  listings: {} as Record<string, Listing>,
  fcimg: {} as Record<string, string>,
  topVids: {} as Record<string, FmVid[]>,
  asof: '',
  vnd: 25400,
}

async function fetchTable(t: string, order?: string): Promise<Record<string, any>[]> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local')
  const out: Record<string, any>[] = []
  for (let from = 0; ; from += PAGE) {
    const r = await fetch(`${URL_}/rest/v1/${t}?select=*${order ? `&order=${order}` : ''}`, {
      headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}`, 'Range-Unit': 'items', Range: `${from}-${from + PAGE - 1}` },
    })
    if (!r.ok) throw new Error(`Supabase ${t}: ${r.status}`)
    const rows = (await r.json()) as Record<string, any>[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}
const nz = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))

async function load(): Promise<void> {
  const [stores, top, picks, fmp, vids, src, cov, meta, prods, lst] = await Promise.all([
    fetchTable('mr_stores', 'position.asc'),
    fetchTable('mr_top', 'rank.asc'),
    fetchTable('mr_picks', 'rank.asc'),
    fetchTable('mr_fm_products'),
    fetchTable('mr_fm_videos', 'rank.asc'),
    fetchTable('mr_sourcing'),
    fetchTable('mr_covers'),
    fetchTable('mr_meta'),
    fetchTable('products'),
    fetchTable('product_listings'),
  ])
  const m = Object.fromEntries(meta.map((x) => [x.key, x.value]))
  mr.asof = String(m.fm_asof ?? '')
  mr.vnd = Number(m.vnd_per_usd ?? 25400)

  const row = (x: Record<string, any>) => ({ n: x.name, price: x.price, u28: Number(x.u28), u90: Number(x.u90), g28: Number(x.g28), g90: Number(x.g90), shop: x.shop, id: x.fm_id, ...(x.note ? { note: x.note } : {}) })
  mr.stores.length = 0
  for (const s of stores) {
    const k = s.store_key
    const alt = top.filter((x) => x.store_key === k && x.is_alt)
    mr.stores.push({
      id: k, label: s.label, sub: s.sub, topTitle: s.top_title,
      top: top.filter((x) => x.store_key === k && !x.is_alt).map(row),
      ...(alt.length ? { topAlt: { title: s.top_alt_title, rows: alt.filter((x) => !x.grp).map(row) } } : {}),
      ...(alt.some((x) => x.grp) ? { topAlts: [...new Set(alt.filter((x) => x.grp).map((x) => x.grp as string))].map((g) => ({ title: g, rows: alt.filter((x) => x.grp === g).sort((a, b) => a.rank - b.rank).map(row) })).sort((a, b) => b.rows.reduce((t, r) => t + r.g28, 0) - a.rows.reduce((t, r) => t + r.g28, 0)) } : {}),
      assess: s.assess, unverified: s.unverified, oldFile: s.old_file ?? '',
      ...(s.as_of ? { asOf: s.as_of } : {}), ...(s.full_path ? { fullPath: s.full_path } : {}),
      picks: picks.filter((x) => x.store_key === k).map((x) => ({
        name: x.name, kind: x.kind, price: x.price, u28: nz(x.u28), u90: nz(x.u90), verdict: x.verdict, note: x.note ?? '', ...(x.fm_id ? { id: x.fm_id } : {}),
      })),
    } as Store)
    mr.ov[k] = s.overview as Ov
  }

  // Giá nhập tham chiếu mới nhất từ bảng products
  const cost = new Map(prods.map((p) => [`${STORE_OF[p.store_id]}:${p.legacy_id}`, nz(p.cost_ref_usd)]))
  mr.fm = {}
  const vOf = new Map<string, FmVid[]>()
  for (const v of vids) {
    const key = `${v.store_key}:${v.product_id}`
    const a = vOf.get(key) ?? []
    a.push({ h: v.creator, v: v.video_id, cap: v.caption ?? '', dur: Number(v.duration), plays: Number(v.plays), likes: Number(v.likes), gmv: Number(v.gmv), u: Number(v.orders), ad: !!v.is_ad, pub: v.published })
    vOf.set(key, a)
  }
  const fmKeys = new Set<string>()
  for (const p of fmp) {
    const key = `${p.store_key}:${p.product_id}`
    fmKeys.add(key)
    const o: FmProd = {
      id: p.product_id, ft: p.fm_title ?? null, name: p.name, pid: p.pid ?? null, price: p.price ?? null,
      tg: nz(p.gmv_total), to: nz(p.orders_total), u28: nz(p.u28), u90: nz(p.u90), g28: nz(p.g28), g90: nz(p.g90), o28: nz(p.o28), o90: nz(p.o90),
      rating: nz(p.rating), rev: nz(p.reviews), shop: p.shop ?? null, lv: nz(p.linked_videos), lc: nz(p.linked_creators), vt: nz(p.videos_total),
      cost: cost.get(key) ?? null, sell: null, launch: p.launch ?? null, vids: vOf.get(key) ?? [], note: p.note ?? null,
    }
    ;(mr.fm[p.store_key] ??= []).push(o)
  }

  mr.sourcing = Object.fromEntries(src.map((x) => [x.fm_id, { q: x.query, items: x.items, note: x.note ?? '' }])) as Record<string, Sourcing>
  // Ảnh nặng nằm trong Drive; Supabase chỉ giữ đường dẫn tương đối (kind 'drive'), web phục vụ qua /media/.
  mr.covers = Object.fromEntries(cov.map((x) => [x.key, x.kind === 'tiktok' ? `https://s.500fd.com/tt_product/${x.path}` : x.kind === 'drive' ? `/media/${x.path}` : x.path]))
  mr.listings = Object.fromEntries(lst.flatMap((x) => [[x.product_id, x], [x.legacy_id, x]])) as Record<string, Listing>
  mr.fcimg = {}
  mr.topVids = Object.fromEntries([...vOf].filter(([k]) => /:\d+$/.test(k)))
}

type St = 'loading' | 'ready' | 'error'
let state: St = 'loading'
let err = ''
let p: Promise<void> | null = null
export function loadMr(): Promise<void> {
  p ??= load().then(() => { state = 'ready' }, (e) => { state = 'error'; err = String(e?.message ?? e) })
  return p
}
/** { state, err }: chờ nạp xong dữ liệu Market Research từ Supabase. */
export function useMr(): { state: St; err: string } {
  const [, tick] = useState(0)
  useEffect(() => { if (state === 'loading') void loadMr().then(() => tick((n) => n + 1)) }, [])
  if (state === 'loading') void loadMr()
  return { state, err }
}
