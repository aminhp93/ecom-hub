import type { Store, Post, ChannelKey, RefAnalysis } from './types'
import type { StoreRepo } from './repo'
import { buildStores, type SupabaseRows } from './supabaseMap'

/**
 * Đọc Store từ Supabase (project ecom-hub) bằng khóa công khai, qua REST (không thêm thư viện).
 * Biến môi trường (.env.local): VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY.
 * Bài social (bảng social_posts) được ghi NGƯỢC lên Supabase mỗi khi lưu (trạng thái, link, ngày, Zernio id, caption…); trigger trong DB ghi nhật ký vào social_post_events.
 * Phần còn lại của Store vẫn chỉ lưu ở trình duyệt này (localStorage, ghi đè theo seedRev như localRepo).
 * Quay lại nguồn cũ: đổi một dòng ở data/index.ts về localRepo.
 */
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const EDITS = 'store-hub:sb-edits:v1'
import { registerDrive, viaDrive, driveIdOf } from './driveMap'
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

// Bản sửa tay của store lưu ở bảng Supabase `store_edits` (trước đây localStorage). Bản còn trong trình duyệt được đẩy lên một lần rồi xóa.
type Edits = Record<string, Store>
async function readEdits(): Promise<Edits> {
  const rows = await fetchTable('store_edits')
  const out: Edits = Object.fromEntries(rows.map((r) => [r.store_id as string, r.data as Store]))
  try {
    const raw = localStorage.getItem(EDITS)
    if (raw) {
      const local = JSON.parse(raw) as Edits
      const up = Object.entries(local).filter(([id]) => !out[id])
      if (up.length) { await rest('POST', 'store_edits?on_conflict=store_id', up.map(([store_id, data]) => ({ store_id, data })), 'resolution=merge-duplicates,return=minimal'); for (const [id, d] of up) out[id] = d }
      localStorage.removeItem(EDITS)
    }
  } catch { /* không đẩy được: giữ bản trong trình duyệt */ }
  return out
}
let prevIds = new Set<string>()
async function writeEdits(e: Edits): Promise<void> {
  const rows = Object.entries(e).map(([store_id, data]) => ({ store_id, data, updated_at: new Date().toISOString() }))
  if (rows.length) await rest('POST', 'store_edits?on_conflict=store_id', rows, 'resolution=merge-duplicates,return=minimal')
  for (const id of prevIds) if (!(id in e)) await rest('DELETE', `store_edits?store_id=eq.${encodeURIComponent(id)}`)
  prevIds = new Set(Object.keys(e))
}

const CODES: Record<string, string> = {}
let cache: Store[] | null = null
let loading: Promise<Store[]> | null = null
async function all(): Promise<Store[]> {
  if (cache) return cache
  loading ??= (async () => {
    const got = await Promise.all(TABLES.map((t) => fetchTable(t)))
    const rows = Object.fromEntries(TABLES.map((t, i) => [t, got[i]])) as unknown as SupabaseRows
    rows.product_sources = await fetchTable('product_sources').catch(() => [])
    // Registry đường dẫn → Drive (web không đọc /media/ local)
    const extraFiles = await Promise.all([fetchTable('creative_files').catch(() => []), fetchTable('video_refs').catch(() => [])])
    for (const r of [...rows.media_assets, ...extraFiles[0], ...extraFiles[1]] as any[]) registerDrive(r.path_rel, r.drive_file_id)
    for (const c of rows.creatives as any[]) for (const v of (c.extra?.versions ?? []) as any[]) registerDrive(v.path_rel ?? v.media, v.drive_file_id)
    for (const r of rows.stores as any[]) CODES[r.legacy_id ?? r.id] = r.code
    const edits = await readEdits()
    prevIds = new Set(Object.keys(edits))
    // Bản sửa trong trình duyệt chỉ dùng khi seedRev trên Supabase chưa mới hơn (giống localRepo)
    const stores = buildStores(rows).map((s) => {
      const e = edits[s.id]
      // Bài social và creative luôn lấy từ Supabase (nguồn thật), không dùng bản cũ trong store_edits (đã gây lệch ID khi đổi số).
      // Định vị / theme / hồ sơ đạo diễn cũng luôn lấy từ Supabase: store_edits là ảnh chụp Store cũ, không có các trường này
      // (ghi bằng API vào stores.extra), để Store Info không hiện "Chưa cập nhật" dù DB đã có.
      return e && (s.seedRev ?? 0) <= (e.seedRev ?? 0) ? { ...e, positioning: s.positioning, creative_theme: s.creative_theme, director_profile: s.director_profile, social: s.social, creative: s.creative, creativeArchive: s.creativeArchive, products: s.products } : s
    })
    const have = new Set(stores.map((s) => s.id))
    for (const e of Object.values(edits)) if (!have.has(e.id)) stores.push(e)
    // Web không đọc file local: đổi mọi đường dẫn đã có id Drive thành link Drive ngay ở tầng dữ liệu
    const swap = (x: unknown): unknown => {
      if (typeof x === 'string') { const u = !/^https?:/.test(x) && driveIdOf(x) ? viaDrive(x) : ''; return u || x }
      if (Array.isArray(x)) return x.map(swap)
      if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([k, v]) => [k, swap(v)]))
      return x
    }
    const driven = stores.map((st) => swap(st) as Store)
    cache = driven
    return driven
  })().finally(() => { loading = null })
  return loading
}

const hdr = () => ({ apikey: KEY_!, Authorization: `Bearer ${KEY_!}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' })
async function rest(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, prefer?: string): Promise<void> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY')
  const r = await fetch(`${URL_}/rest/v1/${path}`, { method, headers: prefer ? { ...hdr(), Prefer: prefer } : hdr(), body: body === undefined ? undefined : JSON.stringify(body) })
  if (!r.ok) throw new Error(`Supabase ${method} ${path}: ${r.status} ${await r.text()}`)
}
// id creative hiển thị (whiskerwall-80-01) → id trong DB (WW-80-01)
const dbCreative = (ui: string | undefined, storeId: string): string | null => {
  const code = CODES[storeId]
  const m = ui?.match(new RegExp('^' + storeId + '-(\\d+-\\d+)$'))
  return m && code ? `${code}-${m[1]}` : ui && /^[A-Z]{2}-(?:C\d+|\d+-\d+)$/.test(ui) ? ui : null
}
const dayOf = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null)
function postRow(p: Post): Record<string, unknown> {
  const row: Record<string, unknown> = {
    title: p.title, format: p.format, status: p.status, url: p.url || null, caption: p.caption ?? null, hashtags: p.hashtags ?? null,
    yt_title: p.ytTitle ?? null, zernio_id: p.zernioId ?? null, note: p.note ?? null,
  }
  if (p.status === 'Đã đăng') row.posted_at = dayOf(p.date)
  if (p.status === 'Đã lên lịch') row.scheduled_at = dayOf(p.date)
  return row
}
const same = (a: Post, b: Post) => JSON.stringify([a.title, a.format, a.status, a.url, a.caption, a.hashtags, a.ytTitle, a.zernioId, a.note, a.date]) === JSON.stringify([b.title, b.format, b.status, b.url, b.caption, b.hashtags, b.ytTitle, b.zernioId, b.note, b.date])
/** So bài social của bản mới với bản đang có, ghi phần khác về Supabase (sửa / thêm / xóa). */
async function persistSocial(prev: Store | undefined, next: Store, storeDb: string): Promise<void> {
  if (!prev) return
  for (const k of ['FB', 'IG', 'TT', 'YT'] as ChannelKey[]) {
    const before = new Map((prev.social?.[k]?.posts ?? []).map((p) => [p.dbId ?? p.id, p]))
    const now = next.social?.[k]?.posts ?? []
    const seen = new Set<string>()
    for (const p of now) {
      const key = p.dbId ?? p.id
      seen.add(key)
      const old = before.get(key)
      if (old && p.dbId) { if (!same(old, p)) await rest('PATCH', `social_posts?id=eq.${encodeURIComponent(p.dbId)}`, postRow(p)) }
      else if (!old) {
        const cid = dbCreative(p.creative, next.id)
        const id = p.dbId ?? (cid ? `${cid}-${k}` : `${storeDb}-P-${Date.now().toString(36)}-${k}`)
        const row = { ...postRow(p), id, store_id: storeDb, platform: k, creative_id: cid }
        await rest('POST', 'social_posts', row)
        p.dbId = id
      }
    }
    for (const [key, old] of before) if (!seen.has(key) && old.dbId) await rest('DELETE', `social_posts?id=eq.${encodeURIComponent(old.dbId)}`)
  }
}
/** Đọc 1 dòng creatives hiện tại (để merge extra khi ghi duyệt, không ghi đè trắng các key khác). */
async function fetchCreativeRow(dbId: string): Promise<Record<string, any> | null> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local')
  const r = await fetch(`${URL_}/rest/v1/creatives?id=eq.${encodeURIComponent(dbId)}&select=id,draft,extra`, {
    headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}` },
  })
  if (!r.ok) throw new Error(`Supabase creatives: ${r.status}`)
  const rows = (await r.json()) as Record<string, any>[]
  return rows[0] ?? null
}
/**
 * Ghi bền việc DUYỆT creative về bảng creatives — nguồn thật mà all() luôn lấy để ghi đè phần creative trong store_edits.
 * Creative nào vừa có approved_by/approved_at mới (hoặc vừa bỏ draft) thì PATCH draft=false + merge approved_* vào extra HIỆN TẠI của dòng đó.
 * Ghi lỗi (mạng/RLS) thì ném ra: update() dừng lại, không lưu store_edits — UI báo lỗi và creative giữ nguyên Draft, không âm thầm coi như đã duyệt.
 */
async function persistCreativeApproval(prev: Store | undefined, next: Store, storeId: string): Promise<void> {
  if (!prev) return
  const before = new Map([...(prev.creative ?? []), ...(prev.creativeArchive ?? [])].map((v) => [v.id, v]))
  for (const v of [...(next.creative ?? []), ...(next.creativeArchive ?? [])]) {
    if (!v.approved_by) continue
    const old = before.get(v.id)
    const changed = !old || old.approved_by !== v.approved_by || old.approved_at !== v.approved_at || (!!old.draft && !v.draft)
    if (!changed) continue
    const dbId = dbCreative(v.id, storeId)
    if (!dbId) throw new Error(`Không map được id creative ${v.id} sang id trong Supabase để ghi duyệt`)
    const row = await fetchCreativeRow(dbId)
    if (!row) throw new Error(`Không tìm thấy creative ${dbId} trong Supabase để ghi duyệt`)
    const extra = { ...((row.extra as Record<string, unknown> | null) ?? {}), approved_by: v.approved_by, ...(v.approved_at ? { approved_at: v.approved_at } : {}) }
    await rest('PATCH', `creatives?id=eq.${encodeURIComponent(dbId)}`, { draft: false, extra })
  }
}
/** Ghi bền prompt thực tế đã dùng (Amin 10/12/2026): merge real_prompt/by/at vào extra HIỆN TẠI. Lỗi thì ném ra để UI báo. */
async function persistUsedPrompt(prev: Store | undefined, next: Store, storeId: string): Promise<void> {
  if (!prev) return
  const before = new Map([...(prev.creative ?? []), ...(prev.creativeArchive ?? [])].map((v) => [v.id, v]))
  for (const v of next.creative ?? []) {
    if (v.real_prompt === before.get(v.id)?.real_prompt) continue
    const dbId = dbCreative(v.id, storeId)
    if (!dbId) throw new Error(`Không map được id creative ${v.id} sang id trong Supabase để lưu prompt`)
    const row = await fetchCreativeRow(dbId)
    if (!row) throw new Error(`Không tìm thấy creative ${dbId} trong Supabase để lưu prompt`)
    const extra = { ...((row.extra as Record<string, unknown> | null) ?? {}) } as Record<string, unknown>
    if (v.real_prompt && v.real_prompt.trim()) { extra.real_prompt = v.real_prompt; extra.real_prompt_by = v.real_prompt_by ?? 'Amin'; extra.real_prompt_at = v.real_prompt_at ?? new Date().toISOString().slice(0, 10) }
    else { delete extra.real_prompt; delete extra.real_prompt_by; delete extra.real_prompt_at }
    await rest('PATCH', `creatives?id=eq.${encodeURIComponent(dbId)}`, { extra })
  }
}
/** Ghi bền việc chọn version Final (Amin 07/12/2026): merge final_version/final_by/final_at vào extra HIỆN TẠI của dòng creatives. Lỗi thì ném ra, UI báo và không coi là đã chọn. */
async function persistFinalVersion(prev: Store | undefined, next: Store, storeId: string): Promise<void> {
  if (!prev) return
  const before = new Map([...(prev.creative ?? []), ...(prev.creativeArchive ?? [])].map((v) => [v.id, v]))
  for (const v of next.creative ?? []) {
    if (v.final_version === undefined || v.final_version === before.get(v.id)?.final_version) continue
    const dbId = dbCreative(v.id, storeId)
    if (!dbId) throw new Error(`Không map được id creative ${v.id} sang id trong Supabase để ghi Final`)
    const row = await fetchCreativeRow(dbId)
    if (!row) throw new Error(`Không tìm thấy creative ${dbId} trong Supabase để ghi Final`)
    const extra = { ...((row.extra as Record<string, unknown> | null) ?? {}), final_version: v.final_version, final_by: v.final_by ?? 'Amin', final_at: v.final_at ?? new Date().toISOString().slice(0, 10) }
    await rest('PATCH', `creatives?id=eq.${encodeURIComponent(dbId)}`, { extra })
  }
}
/**
 * Ghi bền việc XÓA creative (Amin 07/12/2026). Trước đây xóa chỉ sửa store_edits, nhưng all() luôn lấy creative từ bảng creatives
 * nên creative bị xóa hiện lại sau khi tải trang. Giờ creative có trong bản cũ mà không còn trong bản mới → PATCH is_active=false
 * (ẩn khỏi web, KHÔNG xóa dòng, khôi phục được bằng is_active=true). Ghi lỗi thì ném ra để UI báo, không coi như đã xóa.
 */
async function persistCreativeRemoval(prev: Store | undefined, next: Store, storeId: string): Promise<void> {
  if (!prev) return
  const keep = new Set([...(next.creative ?? []), ...(next.creativeArchive ?? [])].map((v) => v.id))
  for (const v of [...(prev.creative ?? []), ...(prev.creativeArchive ?? [])]) {
    if (keep.has(v.id)) continue
    const dbId = dbCreative(v.id, storeId)
    if (!dbId) throw new Error(`Không map được id creative ${v.id} sang id trong Supabase để xóa`)
    await rest('PATCH', `creatives?id=eq.${encodeURIComponent(dbId)}`, { is_active: false })
  }
}
const STORE_CODE: Record<string, string> = { whiskerwall: 'WW', aquanest: 'AQ', heartbond: 'HB', gracecanvas: 'GC' }

/** Payload tạo Draft "Đang chờ gen" từ UI Tạo creative (không gen video thật). */
export interface NewCreativeDraft {
  titleText: string
  videoType: 'sales_video' | 'social_structure'
  productId?: string | null
  replacement?: { id?: string; name?: string; price?: number; reason?: string } | null
  ref: { id: string; videoId: string | null; refNo: number; label: string; driveUrl: string | null; driveFileId?: string | null; pathRel: string | null; creator: string | null; durationS?: number | null }
  analysis?: RefAnalysis | null
  approvedCriteria?: Record<string, string>
  criteriaSource?: string
  /** Quy trình tạm thời 07/12/2026: ba nhóm được thay (mặc định bật hết), trường khóa, đường dẫn tài liệu quy trình. */
  replacements?: { product: boolean; text: boolean; character: boolean }
  lockedFields?: string[]
  processDocPath?: string
}

/** Đọc lại max(creative_no) + max(position) của store ngay trước khi chèn (quy tắc A–Z: không dùng số ghi sẵn trong brief). */
async function nextCreativeNumbers(storeDb: string): Promise<{ creativeNo: number; position: number }> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local')
  const r = await fetch(`${URL_}/rest/v1/creatives?select=creative_no,position&store_id=eq.${encodeURIComponent(storeDb)}`, {
    headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}` },
  })
  if (!r.ok) throw new Error(`Supabase creatives: ${r.status}`)
  const rows = (await r.json()) as Array<{ creative_no: number | null; position: number | null }>
  return {
    creativeNo: rows.reduce((m, x) => Math.max(m, x.creative_no ?? 0), 0) + 1,
    position: rows.reduce((m, x) => Math.max(m, x.position ?? 0), 0) + 1,
  }
}

/**
 * Tạo Draft creative mới từ UI (Andrew 07/12/2026): chèn TRỰC TIẾP 1 dòng vào bảng creatives qua REST.
 * Không đi qua store_edits — all() luôn lấy creative từ Supabase nên bản chỉ nằm trong store_edits sẽ mất khi tải lại.
 * Tiêu đề bắt đầu bằng ID dạng UI viết thường (vd gracecanvas-35-01 · …); extra ghi ref + tiêu chí đã duyệt + gen_status='awaiting_gen'.
 * Trả về Store mới nhất (đã có creative mới) để UI hiện ngay trong list với trạng thái "Đang chờ gen".
 * Lỗi ghi (mạng/RLS — vd 42501 nếu khóa publishable chưa có quyền INSERT creatives) thì ném ra để UI báo rõ, không tạo draft nửa vời.
 * Không ghi video_ref_uses ở đây — liên kết ref ↔ creative do agent backfill sau (trang Video reference đã fallback qua extra.ref_video_id).
 */
export async function createCreativeDraft(storeId: string, d: NewCreativeDraft): Promise<Store> {
  const code = STORE_CODE[storeId] ?? CODES[storeId]
  if (!code) throw new Error(`Không map được store ${storeId} sang mã Supabase`)
  const { creativeNo, position } = await nextCreativeNumbers(code)
  // Chuẩn ID mới (KAN-179): AquaNest, HeartBond, GraceCanvas dùng <MÃ>-C<n>; store khác giữ dạng cũ tới khi được chuẩn hóa
  const STD = true // mọi store (AQ, HB, GC, WW) dùng <MÃ>-C<n> sau KAN-179
  const uiId = STD ? `${code}-C${creativeNo}` : `${storeId}-${creativeNo}-01`
  const dbId = STD ? `${code}-C${creativeNo}` : `${code}-${creativeNo}-01`
  const today = new Date().toISOString().slice(0, 10)
  const titleText = d.titleText.trim() || `Từ ref VR-${d.ref.refNo}`
  const extra: Record<string, unknown> = {
    video_type: d.videoType,
    direction: 'control',
    role: 'control',
    approval_flow: 'draft_until_amin_approves',
    approval_status: 'draft',
    gen_status: 'awaiting_gen',
    ref_video_id: d.ref.videoId,
    reference_id: d.ref.id,
    ref_no: d.ref.refNo,
    ref_label: d.ref.label,
    ref_drive_url: d.ref.driveUrl,
    ref_path_rel: d.ref.pathRel,
    ref_creator: d.ref.creator,
    ref_analysis: d.analysis ?? null,
    approved_criteria: d.approvedCriteria ?? {},
    criteria_source: d.criteriaSource ?? 'quy-trinh-tam-thoi-2026-12-07',
    criteria_approved_at: today,
    replacement_product: d.replacement ?? null,
    replacements_selected: d.replacements ?? null,
    locked_fields: d.lockedFields ?? [],
    process_doc_path: d.processDocPath ?? null,
    forms: ['no_cta'],
    versions: [{ v: 0, version_type: 'reference', reference_id: d.ref.id, ref_no: d.ref.refNo, analysis: d.analysis ?? undefined, drive_url: d.ref.driveUrl, path_rel: d.ref.pathRel, drive_file_id: d.ref.driveFileId ?? undefined, duration_s: d.ref.durationS ?? undefined }],
  }
  await rest('POST', 'creatives', {
    id: dbId, store_id: code, creative_no: creativeNo, position,
    title: `${uiId} · ${titleText}`,
    draft: true, is_active: true, status: 'Chưa đăng', status_enum: 'unposted', gate: 'C',
    product_id: d.productId ?? null, last_updated: today, extra,
  })
  cache = null
  const fresh = (await all()).find((s) => s.id === storeId)
  if (!fresh) throw new Error(`Đã tạo ${dbId} nhưng không đọc lại được store ${storeId} — thử tải lại trang`)
  return structuredClone(fresh)
}

const save = (next: Store[]): void => {
  cache = next
  void writeEdits(Object.fromEntries(next.map((s) => [s.id, s]))).catch((e) => console.error('store_edits:', e))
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
  async update(store) {
    const cur = await all()
    const prev = cur.find((s) => s.id === store.id)
    const storeDb = CODES[store.id] ?? store.id
    const next = structuredClone(store)
    await persistSocial(prev, next, storeDb)
    await persistCreativeApproval(prev, next, store.id)
    await persistFinalVersion(prev, next, store.id)
    await persistUsedPrompt(prev, next, store.id)
    await persistCreativeRemoval(prev, next, store.id)
    save(cur.map((s) => (s.id === store.id ? next : s)))
    return structuredClone(next)
  },
  async remove(id) { save((await all()).filter((s) => s.id !== id)) },
  async reset() { await rest('DELETE', 'store_edits?store_id=not.is.null'); prevIds = new Set(); cache = null },
}
