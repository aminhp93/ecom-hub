/** Bảng gộp video reference (Supabase `video_refs`, KAN-157). Web chỉ đọc; ghi dữ liệu làm qua connector Supabase. */
export type RefSource = 'fastmoss' | 'ad_doi_thu' | 'fb_reel_doi_thu' | 'public_link'

export interface VideoRef {
  /** KAN-178: thời điểm quan sát số liệu (null = chưa rõ) */
  metrics_observed_at?: string | null
  ref_no: number
  id: string
  source_type: RefSource
  store_id: string | null
  product_id: string | null
  product_name: string | null
  platform: string | null
  url: string | null
  video_id: string | null
  creator: string | null
  caption: string | null
  duration_s: number | null
  published_at: string | null
  is_ad: boolean | null
  views: number | null
  likes: number | null
  comments: number | null
  shares: number | null
  saves: number | null
  orders: number | null
  gmv_usd: number | null
  sales_28d: number | null
  sales_90d: number | null
  gmv_28d: number | null
  gmv_90d: number | null
  ad_days_running: number | null
  metrics_note: string | null
  drive_url: string | null
  drive_file_id: string | null
  path_rel: string | null
  rights_status: string | null
  status: string
  potential_score: number | null
  old_ref: string | null
  note: string | null
  extra: Record<string, unknown> | null
}

export const SOURCE_LABEL: Record<RefSource, string> = {
  fastmoss: 'FastMoss',
  ad_doi_thu: 'Ad đối thủ',
  fb_reel_doi_thu: 'FB Reel đối thủ',
  public_link: 'Link public',
}

/** Fit tag của một ref (video_refs.extra.fit). Trả về null khi ref chưa gắn tag. */
export interface RefFit { form: string[]; cat_action: string[]; space: string[]; fit_products?: string[]; note?: string }
export function refFit(r: VideoRef): RefFit | null {
  const f = (r.extra as Record<string, unknown> | null)?.fit as RefFit | undefined
  if (!f || !Array.isArray(f.form)) return null
  return f
}

/** Độ khớp của một ref với một sản phẩm (V2 §4.8): 'strong' = cùng dạng, 'good' = cùng hành động dù khác dạng, 'none' = khác cả hai. Ref cấu trúc (form gồm 'structure') không khớp sản phẩm nào. */
export type FitMatch = 'strong' | 'good' | 'none'
export function matchRefToProduct(r: VideoRef, productFit: RefFit | null | undefined): FitMatch {
  const f = refFit(r)
  if (!f || !productFit) return 'none'
  if (f.form.includes('structure')) return 'none'
  const pf = productFit.form ?? []
  const pa = productFit.cat_action ?? []
  if (f.form.some((x) => pf.includes(x))) return 'strong'
  if ((f.cat_action ?? []).some((x) => pa.includes(x))) return 'good'
  return 'none'
}

/** Xếp hạng ref theo độ khớp với sản phẩm: khớp mạnh trước, khớp tốt sau, không khớp cuối. Ref chưa gắn tag nằm cuối cùng. */
export function sortRefsByFit(refs: VideoRef[], productFit: RefFit | null | undefined): { ref: VideoRef; match: FitMatch }[] {
  const rank: Record<FitMatch, number> = { strong: 0, good: 1, none: 2 }
  return refs
    .map((ref) => ({ ref, match: matchRefToProduct(ref, productFit) }))
    .sort((a, b) => rank[a.match] - rank[b.match] || (a.ref.ref_no ?? 0) - (b.ref.ref_no ?? 0))
}
export const STORE_LABEL: Record<string, string> = { WW: 'WhiskerWall', AQ: 'AquaNest', HB: 'HeartBond', GC: 'GraceCanvas' }
export const STATUSES = ['đề xuất', 'đã lưu Drive', 'đã chọn', 'đã gen', 'loại'] as const

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const PAGE = 1000

export async function fetchVideoRefs(): Promise<VideoRef[]> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local')
  const out: VideoRef[] = []
  for (let from = 0; ; from += PAGE) {
    const r = await fetch(`${URL_}/rest/v1/video_refs?select=*&order=ref_no.asc`, {
      headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}`, 'Range-Unit': 'items', Range: `${from}-${from + PAGE - 1}` },
    })
    if (!r.ok) throw new Error(`Supabase video_refs: ${r.status}`)
    const rows = (await r.json()) as VideoRef[]
    out.push(...rows)
    if (rows.length < PAGE) break
  }
  return overlayMetrics(out)
}

/** KAN-178: số liệu lấy từ bản chụp mới nhất (video_ref_metric_snapshots); cột phẳng cũ chỉ là dự phòng. */
async function overlayMetrics(refs: VideoRef[]): Promise<VideoRef[]> {
  try {
    const snaps: Array<Partial<VideoRef> & { ref_id: string; observed_at: string | null; id: number }> = []
    for (let from = 0; ; from += PAGE) {
      const r = await fetch(`${URL_}/rest/v1/video_ref_metric_snapshots?select=*&order=ref_id.asc,id.asc`, { headers: { apikey: KEY_!, Authorization: `Bearer ${KEY_!}`, 'Range-Unit': 'items', Range: `${from}-${from + PAGE - 1}` } })
      if (!r.ok) return refs
      const rows = (await r.json()) as typeof snaps
      snaps.push(...rows)
      if (rows.length < PAGE) break
    }
    const latest = new Map<string, (typeof snaps)[number]>()
    for (const s of snaps) { const c = latest.get(s.ref_id); if (!c || (s.observed_at ?? '') > (c.observed_at ?? '') || ((s.observed_at ?? '') === (c.observed_at ?? '') && s.id > c.id)) latest.set(s.ref_id, s) }
    return refs.map((x) => { const s = latest.get(x.id); return s ? { ...x, views: s.views ?? null, likes: s.likes ?? null, comments: s.comments ?? null, shares: s.shares ?? null, saves: s.saves ?? null, orders: s.orders ?? null, gmv_usd: s.gmv_usd ?? null, sales_28d: s.sales_28d ?? null, sales_90d: s.sales_90d ?? null, gmv_28d: s.gmv_28d ?? null, gmv_90d: s.gmv_90d ?? null, ad_days_running: s.ad_days_running ?? null, metrics_observed_at: s.observed_at ?? null } : x })
  } catch { return refs }
}

/** Liên kết ref ↔ creative (bảng video_ref_uses, KAN-157): nguồn chuẩn cho cột "Creative đã dùng". */
export interface RefUse { ref_id: string; creative_id: string; confidence: string; evidence_type: string; creatives: { store_id: string } | null }
export async function fetchRefUses(): Promise<RefUse[]> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local')
  const out: RefUse[] = []
  for (let from = 0; ; from += PAGE) {
    const r = await fetch(`${URL_}/rest/v1/video_ref_uses?select=ref_id,creative_id,confidence,evidence_type,creatives(store_id)&order=id.asc`, {
      headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}`, 'Range-Unit': 'items', Range: `${from}-${from + PAGE - 1}` },
    })
    if (!r.ok) throw new Error(`Supabase video_ref_uses: ${r.status}`)
    const rows = (await r.json()) as RefUse[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

/** Nhãn hiển thị của 1 video reference: ID chuẩn (AQ-VR12) nếu có, không thì VR-<ref_no> (KAN-179). */
export const refLabel = (r: { id: string; ref_no: number | null }): string => (/^[A-Z]{2}-VR\d+$/.test(r.id) ? r.id : `VR-${r.ref_no}`)
