import { useEffect, useState } from 'react'
import type { StoreProduct } from '../data/types'
import { Pill } from './ui'

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

interface Ref {
  id: number
  source_type: string
  source_name: string
  source_url: string | null
  source_item_id: string | null
  title: string | null
  price_min_usd: number | null
  price_max_usd: number | null
  image_url: string | null
  rating: number | null
  reviews: number | null
  units_sold: number | null
  match_level: string | null
  match_note: string | null
  checked_at: string | null
  raw: Record<string, unknown> | null
}
interface Src { id: number; platform: string; cost_usd: number | null; url: string | null; seller: string | null; price_note: string | null; status: string | null; is_primary: boolean | null; verified_at: string | null }

const usd = (n: number | null | undefined) => (n == null ? '—' : `$${Number(n).toFixed(2)}`)
const range = (a: number | null, b: number | null) => (a == null ? '—' : b == null || Number(a) === Number(b) ? usd(a) : `${usd(a)}–${usd(b)}`)
const TYPE: Record<string, string> = { competitor_site: 'Website đối thủ', competitor_tiktok: 'TikTok Shop đối thủ', supplier: 'Nhà cung cấp', marketplace: 'Marketplace', other: 'Khác' }

async function get<T>(path: string): Promise<T[]> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY')
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}` } })
  if (!r.ok) throw new Error(`Supabase ${path.split('?')[0]}: ${r.status}`)
  return (await r.json()) as T[]
}

export const PLATFORM: Record<string, string> = { aliexpress: 'AliExpress', cjdropshipping: 'CJ Dropshipping', amazon: 'Amazon' }
export interface LowCost { usd: number; platform: string; all: { platform: string; usd: number }[]; ship?: { usd: number; platform: string; all: { platform: string; usd: number }[] } }
/** Giá gốc mỗi sản phẩm = giá nhập thấp nhất (product_sources.cost_usd) qua AliExpress, CJ, Amazon; kèm nguồn đó. Key = products.id (vd AQ-P01). */
export function useLowestCosts(): Record<string, LowCost> | null {
  const [m, setM] = useState<Record<string, LowCost> | null>(null)
  useEffect(() => {
    let live = true
    get<{ product_id: string; platform: string; cost_usd: number | null; ship_usd: number | null }>('product_sources?select=product_id,platform,cost_usd,ship_usd&cost_usd=not.is.null')
      .then((rows) => {
        const out: Record<string, LowCost> = {}
        for (const r of rows) {
          const usd = Number(r.cost_usd)
          const o = (out[r.product_id] ??= { usd, platform: r.platform, all: [] })
          o.all.push({ platform: r.platform, usd })
          if (usd < o.usd) { o.usd = usd; o.platform = r.platform }
          if (r.ship_usd != null) {
            const t = usd + Number(r.ship_usd)
            const sh = (o.ship ??= { usd: t, platform: r.platform, all: [] })
            sh.all.push({ platform: r.platform, usd: t })
            if (t < sh.usd) { sh.usd = t; sh.platform = r.platform }
          }
        }
        if (live) setM(out)
      }).catch(() => live && setM({}))
    return () => { live = false }
  }, [])
  return m
}

export interface CatalogRow {
  id: string; store_id: string; name: string; is_selected: boolean; product_id: string | null; fm_pid: string | null; shop: string | null
  price_text: string | null; price_min_usd: number | null; price_max_usd: number | null
  u28: number | null; u90: number | null; g28: number | null; g90: number | null; rating: number | null; reviews: number | null
  price_aliexpress_usd: number | null; price_cj_usd: number | null; price_amazon_usd: number | null
  competitor_url: string | null; competitor_price_text: string | null; competitor_price_usd: number | null; competitor_price_at: string | null; extra: { price_basis?: Record<string, string>; competitor_pick?: string } | null
  origins: string[]; verdict: string | null; note: string | null; url: string | null; image_url: string | null
}
export const ORIGIN: Record<string, string> = { chot: 'Đã chốt', top_nganh: 'Top ngành', top_chon: 'Top chọn', pick: 'Picks', cu: 'SP cũ', competitor_site: 'Web đối thủ', competitor_tiktok: 'TikTok đối thủ' }
/** Mọi sản phẩm của một store (catalog_products): đã chốt, top ngành, picks, đối thủ. null = đang tải. */
export function useCatalog(): CatalogRow[] | null {
  const [rows, setRows] = useState<CatalogRow[] | null>(null)
  useEffect(() => {
    let live = true
    get<CatalogRow>('v_catalog_products?select=*&order=is_selected.desc,u28.desc.nullslast,id').then((r) => live && setRows(r)).catch(() => live && setRows([]))
    return () => { live = false }
  }, [])
  return rows
}

/** Giá nguồn + giá vốn từ view JSON `api_product_v1` (KAN-178): listing theo provider, landed_cost, price_type, match_level, verified. */
export interface ApiListing { listing_id: number; url: string | null; seller: string | null; item_price: number | null; shipping: number | null; landed_cost: number | null; price_type: string; match_level: string | null; observed_at: string | null; verified: boolean; is_primary: boolean | null }
export interface ApiProduct {
  id: string
  sources: Record<'aliexpress' | 'cj' | 'amazon', { best: { listing_id: number; landed_cost: number } | null; listings: ApiListing[] }>
  cost: { landed_cost: number; provider: string; approved_by: string | null; approved_at: string | null } | null
  issues: string[]
}
export function useApiProducts(): Record<string, ApiProduct> | null {
  const [m, setM] = useState<Record<string, ApiProduct> | null>(null)
  useEffect(() => {
    let live = true
    get<ApiProduct>('api_product_v1?select=id,sources:doc->sources,cost:doc->store_pricing->cost,issues:doc->verification->open_issues')
      .then((r) => live && setM(Object.fromEntries(r.map((x) => [x.id, x])))).catch(() => live && setM({}))
    return () => { live = false }
  }, [])
  return m
}

export interface RefLink { type: string; title: string | null; url: string }
/** Link đối thủ đang dùng để tham chiếu cho từng SP (product_refs: web đối thủ, TikTok/FastMoss đối thủ), gom theo product_id. */
export function useRefLinks(): Record<string, RefLink[]> | null {
  const [m, setM] = useState<Record<string, RefLink[]> | null>(null)
  useEffect(() => {
    let live = true
    get<{ product_id: string; source_type: string; title: string | null; source_url: string | null }>('product_refs?select=product_id,source_type,title,source_url&source_url=not.is.null&order=source_type,source_url')
      .then((r) => {
        if (!live) return
        const o: Record<string, RefLink[]> = {}
        for (const x of r) { const a = (o[x.product_id] ??= []); if (x.source_url && !a.some((y) => y.url === x.source_url)) a.push({ type: x.source_type, title: x.title, url: x.source_url }) }
        setM(o)
      }).catch(() => live && setM({}))
    return () => { live = false }
  }, [])
  return m
}

/** Tab "So sánh" trong chi tiết sản phẩm: giá/nguồn của chính sản phẩm này ở các store và nguồn khác (bảng product_refs, product_sources). */
export function ProductCompare({ p }: { p: StoreProduct }) {
  const pid = p.real_id
  const [refs, setRefs] = useState<Ref[] | null>(null)
  const [srcs, setSrcs] = useState<Src[]>([])
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!pid) return
    let live = true
    Promise.all([
      get<Ref>(`product_refs?product_id=eq.${encodeURIComponent(pid)}&select=*&order=source_type,match_level,price_min_usd`),
      get<Src>(`product_sources?product_id=eq.${encodeURIComponent(pid)}&select=*&order=is_primary.desc`).catch(() => [] as Src[]),
    ]).then(([r, s]) => { if (live) { setRefs(r); setSrcs(s) } }).catch((e) => live && setErr(String(e.message ?? e)))
    return () => { live = false }
  }, [pid])
  const ref = (p.reference ?? {}) as Record<string, unknown>
  const diff = (r: Ref) => (r.price_min_usd == null || !p.price_sell_usd ? '—' : `${(((Number(r.price_min_usd) - p.price_sell_usd) / p.price_sell_usd) * 100).toFixed(0)}%`)
  return (
    <div className="sprod-detail">
      <h3>Sản phẩm của mình ({pid ?? p.code})</h3>
      <p>
        Giá bán <b>{usd(p.price_sell_usd)}</b>
        {p.compare_at_usd ? <> (gạch {usd(p.compare_at_usd)})</> : null} · giá nhập tham chiếu <b>{usd(p.cost_ref_usd)}</b> · biên {usd(p.margin.usd)} ({p.margin.pct.toFixed(1)}%)
      </p>
      <h3>Nguồn nhập (nhà cung cấp)</h3>
      {srcs.length ? (
        <table className="tbl">
          <thead><tr><th>Nền tảng</th><th>Link</th><th>Giá nhập</th><th>Người bán</th><th>Ghi chú giá</th><th>Trạng thái</th></tr></thead>
          <tbody>{srcs.map((s) => (
            <tr key={s.id}>
              <td>{PLATFORM[s.platform] ?? s.platform}{s.is_primary ? ' (chính)' : ''}</td>
              <td>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">Mở link</a> : '—'}</td>
              <td><b>{usd(s.cost_usd)}</b></td>
              <td>{s.seller ?? '—'}</td>
              <td className="note">{s.price_note ?? '—'}</td>
              <td>{s.status ?? '—'}{s.verified_at ? ` · đọc ${s.verified_at.slice(0, 10)}` : ''}</td>
            </tr>
          ))}</tbody>
        </table>
      ) : <span className="note">Chưa có</span>}
      {(ref.fm_url || ref.fm_title) ? (
        <p className="note">FastMoss (ứng viên đã chọn): {ref.fm_url ? <a href={String(ref.fm_url)} target="_blank" rel="noreferrer">{String(ref.fm_title ?? ref.fm_url)}</a> : String(ref.fm_title)}{ref.fm_price ? ` · giá ${String(ref.fm_price)}` : ''}</p>
      ) : null}
      <h3>Giá và thông tin cùng sản phẩm ở nơi khác</h3>
      {err && <p className="note">Không đọc được: {err}</p>}
      {!pid && <p className="note">Sản phẩm chưa có ID Supabase.</p>}
      {pid && refs === null && !err && <p className="note">Đang tải…</p>}
      {refs && refs.length === 0 && <p className="note">Chưa có dòng đối chiếu nào cho sản phẩm này (bảng product_refs).</p>}
      {refs && refs.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl">
            <thead><tr><th>Nguồn</th><th>Ảnh</th><th>Sản phẩm của họ</th><th>Giá bán của họ</th><th>So với giá mình</th><th>Giá nhập của họ</th><th>Rating</th><th>Đơn (28 ngày)</th><th>Mức khớp</th><th>Ngày đọc</th></tr></thead>
            <tbody>{refs.map((r) => (
              <tr key={r.id}>
                <td><b>{r.source_name}</b><div className="note">{TYPE[r.source_type] ?? r.source_type}</div></td>
                <td>{r.image_url ? <img loading="lazy" className="sprod-thumb" style={{ width: 56, height: 56 }} src={r.image_url} alt="" referrerPolicy="no-referrer" /> : '—'}</td>
                <td>{r.source_url ? <a href={r.source_url} target="_blank" rel="noreferrer">{r.title ?? r.source_url}</a> : r.title}<div className="note">{r.source_item_id ?? ''}</div></td>
                <td>{range(r.price_min_usd, r.price_max_usd)}</td>
                <td>{diff(r)}</td>
                <td className="note" title="Chưa có nguồn công khai cho giá nhập của đối thủ">Chưa có</td>
                <td>{r.rating != null ? `${r.rating}★${r.reviews != null ? ` (${r.reviews})` : ''}` : '—'}</td>
                <td>{r.units_sold ?? '—'}</td>
                <td>{r.match_level ? <Pill tone={r.match_level === 'Cùng SP' ? 'ok' : r.match_level === 'Gần đúng' ? 'warn' : 'idle'}>{r.match_level}</Pill> : '—'}<div className="note">{r.match_note ?? ''}</div></td>
                <td>{r.checked_at ?? '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p className="note">Giá của đối thủ là giá niêm yết công khai, chưa trừ mã giảm. Mức khớp là suy luận theo tên và nhóm sản phẩm. Giá nhập của đối thủ không công khai nên chưa có.</p>
    </div>
  )
}
