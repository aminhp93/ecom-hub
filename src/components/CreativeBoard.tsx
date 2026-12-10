import { Fragment, useEffect, useRef, useState } from 'react'
import type { CreativeVersion, Store, Video, VideoInput } from '../data/types'
import { uid } from '../data/template'
import { createPortal } from 'react-dom'
import { Modal } from './Modal'
import { Field, Media, Pill, DriveLink } from './ui'
import { Clamp } from './CreativeVersions'
import { drivePreviewUrl, driveFileUrl, driveDownloadUrl } from '../data/savedVideos'
import type { GenKit, GateState, VideoFlow } from '../data/types'
import { FlowGates } from './VideoFlowTab'
import { groupCreatives, parseVid } from '../data/creativeGroups'
import { requestOpenPost } from '../socialNav'
import { CREATIVE_NAV, CREATIVE_POPUP, takePendingCreative, takePendingProduct } from '../creativeNav'
import { RefDetailLoader } from './RefDetailLoader'
import { refLabel } from '../data/videoRefs'
import type { CreativeGroup } from '../data/creativeGroups'
import { UsedPrompt, UsedInputs, usePrompts, joinPrompts } from './UsedAssets'
import { ReviewCell } from './CreativeReviews'
import { ConclusionCell, FlowAgentCell, GateCell, flowLabel } from './CreativeEval'
import { CreativeVideoRef } from './CreativeVideoRef'
import { CreateCreativeModal } from './CreateCreative'
import { ChecklistTable } from './ChecklistTable'
import { flowTextFix } from '../data/checklistView'

// Đối chiếu bài social với creative: post.creative, tiền tố tiêu đề "<ID> · ", tiền tố id bài, tên file media. Chỉ đọc, không ghi.
const SOC_CH = [['FB', 'FB'], ['IG', 'IG'], ['YT', 'YT'], ['TT', 'TikTok']] as const
type SocState = { state: 'posted' | 'scheduled' | 'created'; url?: string; postId: string }
export function socialOf(store: Store, v: Video): Partial<Record<'FB' | 'IG' | 'TT' | 'YT', SocState>> {
  const ids = new Set(store.creative.map((c) => c.id))
  const base = (x: string) => String(x).split('/').pop() ?? String(x)
  const mediaOf = (c: Video) => (Array.isArray(c.media) ? c.media : c.media ? [c.media] : []).map(base)
  // Khớp bài theo tên file video chỉ khi file đó thuộc DUY NHẤT creative này và creative không phải draft:
  // draft thường mượn file video gốc/ref của creative khác, nếu khớp theo file thì bài ĐÃ ĐĂNG của creative kia hiện nhầm sang draft.
  const sharedBy = new Map<string, number>()
  for (const c of store.creative) if (!(c.draft ?? !c.media)) for (const m of new Set(mediaOf(c))) sharedBy.set(m, (sharedBy.get(m) ?? 0) + 1)
  const mine = new Set((v.draft ?? !v.media) ? [] : mediaOf(v).filter((m) => sharedBy.get(m) === 1))
  const out: Partial<Record<'FB' | 'IG' | 'TT' | 'YT', SocState>> = {}
  for (const [k] of SOC_CH) {
    for (const p of store.social?.[k]?.posts ?? []) {
      const head = (p.title ?? '').split(' · ')[0].trim()
      const hit = p.creative === v.id || (v.archive ?? []).some((a) => a.id === p.creative) || (!ids.has(p.creative ?? '') && (head === v.id || (p.id.startsWith(v.id + '-') && !store.creative.some((c) => c.id !== v.id && c.id.length > v.id.length && p.id.startsWith(c.id + '-'))) || ((Array.isArray(p.media) ? (p.media as string[]) : p.media ? [p.media] : []).some((m) => mine.has(base(m))))))
      if (!hit) continue
      const st: SocState['state'] = p.status === 'Đã đăng' ? 'posted' : p.status === 'Đã lên lịch' ? 'scheduled' : 'created'
      const rank = { posted: 3, scheduled: 2, created: 1 } as const
      if (!out[k] || rank[st] > rank[out[k]!.state]) out[k] = { state: st, url: p.url || undefined, postId: p.id }
    }
  }
  return out
}

/** Lịch sử phiên bản của một Creative ID: các version khác (và archive lồng sẵn) chỉ để tham chiếu; bản đang hiện nằm trên thẻ. */
function VersionHistory({ store, g, open = false }: { store: Store; g?: CreativeGroup; open?: boolean }) {
  if (!g) return null
  const items = [...g.history.flatMap((h) => [h, ...(h.archive ?? [])]), ...(g.active.archive ?? [])]
  if (!items.length) return null
  return (
    <details className="arch vh" open={open}>
      <summary>Lịch sử phiên bản: {items.length} bản ({items.map((a) => `v${a.id.split('-').pop()}`).join(', ')}) · đang hiện {g.label || g.active.id}</summary>
      {items.map((a) => (
        <div key={a.id} className="arch-it">
          <b>{a.id}</b> <span className="note">{a.agent ? `${a.agent} · ` : ''}{a.last_updated ?? '—'} · {a.verdict?.label ?? a.status}</span>
          <div className="note">{a.hook}</div>
          {a.media ? mediaList(a.media).map((m) => <Media key={m} src={m} />) : <span className="note">Chưa có video</span>}
          {a.media ? <div className="note">{mediaList(a.media).map((m) => <a key={m} href={/^https?:/.test(m) ? m : `/media/${m.split('/').map(encodeURIComponent).join('/')}`} target="_blank" rel="noreferrer">Mở {m.split('/').pop()}</a>)}</div> : null}
          <SocialCell store={store} v={a} />
          <details className="vh-as"><summary>Prompt &amp; input của {a.id}</summary><UsedPrompt store={store} v={a} /><UsedInputs store={store} v={a} /></details>
        </div>
      ))}
    </details>
  )
}

/** Ảnh/preview nhỏ nhất cho cột Video: khung hình giây 0,5 (preload metadata, không tải cả file); rê chuột để xem thử (tắt tiếng). Bấm để mở trình phát có nút dừng/tua/tải về. */
export function Thumb({ list, fallback }: { list: string[]; fallback?: string }) {
  const [bad, setBad] = useState(false)
  const [open, setOpen] = useState(false)
  // File local (/media/…) không có trên máy này → dùng bản Drive nếu có (KAN-178)
  const [useFb, setUseFb] = useState(false)
  const [thBad, setThBad] = useState(false)
  const src = useFb && fallback ? fallback : list[0]
  const setBadOrFb = () => { if (fallback && !useFb) setUseFb(true); else setBad(true) }
  if (!src || bad) return <span className="note">Chưa có</span>
  const url = /^https?:/.test(src) ? src : `/media/${src.split('/').map(encodeURIComponent).join('/')}`
  const isImg = /(\.(png|jpe?g|gif|webp)$|googleusercontent\.com\/d\/)/i.test(src)
  const drivePreview = /drive\.google\.com\/file\/d\/[^/]+\/preview/.test(src)
  const driveId0 = src.match(/drive\.google\.com\/file\/d\/([^/]+)/)?.[1]
  const openPlayer = () => setOpen(true)
  return (
    <>
      <span className="th-wrap" title={`${src.split('/').pop()} — bấm để xem với nút dừng / tải về`} role="button" tabIndex={0} style={{ cursor: 'pointer' }}
        onClick={openPlayer} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPlayer() } }}>
        {isImg ? <img referrerPolicy="no-referrer" className="th" src={url} alt="" loading="lazy" onError={() => setBadOrFb()} />
          : drivePreview ? (driveId0 && !thBad ? <img className="th" src={`https://lh3.googleusercontent.com/d/${driveId0}=w240`} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setThBad(true)} />
              : <span className="th" style={{ background: '#1d1d1f', display: 'grid', placeItems: 'center', color: '#bbb', fontSize: 9, lineHeight: 1.2, textAlign: 'center' }} aria-label="Video dọc 9:16 trên Drive">9:16<br />Drive</span>)
          : <video className="th" src={`${url}#t=0.5`} muted playsInline preload="metadata" onError={() => setBadOrFb()}
              onMouseEnter={(e) => { void e.currentTarget.play().catch(() => {}) }} onMouseLeave={(e) => { e.currentTarget.pause(); e.currentTarget.currentTime = 0.5 }} />}
        <i className="th-play" aria-hidden="true">▶</i>
        {list.length > 1 ? <i className="th-n">{list.length}</i> : null}
      </span>
      {open ? <ThumbPlayer src={src} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/** Trình phát mở rộng khi bấm vào Thumb: video có đủ nút play/tạm dừng/tua/âm lượng/toàn màn hình + nút Tải về. Ảnh thì hiện ảnh lớn + Tải về. Drive preview thì dùng player của Drive + Tải về qua link export. */
function ThumbPlayer({ src, onClose }: { src: string; onClose: () => void }) {
  const url = /^https?:/.test(src) ? src : `/media/${src.split('/').map(encodeURIComponent).join('/')}`
  const name = src.split('/').pop() ?? 'video'
  const isImg = /(\.(png|jpe?g|gif|webp)$|googleusercontent\.com\/d\/)/i.test(src)
  const driveId = src.match(/drive\.google\.com\/file\/d\/([^/]+)/)?.[1]
  const external = driveId != null || /^https?:/.test(src)
  const downloadHref = driveId ? driveDownloadUrl(driveId) : /^https?:/.test(src) ? url : `${url}?download=1`
  return (
    // Render ra document.body để không bị popup chi tiết creative (.cz-pop) hay ô bảng che phía sau (Amin 10/12/2026)
    createPortal(<div className="th-pop"><Modal title={name} onClose={onClose}>
      {isImg ? <img referrerPolicy="no-referrer" loading="lazy" className="fin-pv" src={url} alt={name} />
        : driveId ? <iframe title={name} src={drivePreviewUrl(driveId)} style={{ display: 'block', margin: '0 auto', height: 'min(72vh, 640px)', aspectRatio: '9 / 16', maxWidth: '100%', border: 0, background: '#111' }} allow="autoplay; encrypted-media" allowFullScreen />
        : <video className="fin-pv" src={url} controls autoPlay playsInline preload="metadata" />}
      <div className="rowact">
        {external
          ? <a className="btn pri" href={downloadHref} target="_blank" rel="noreferrer">Tải về</a>
          : <a className="btn pri" href={downloadHref} download>Tải về</a>}
        {driveId ? <a className="btn" href={driveFileUrl(driveId)} target="_blank" rel="noreferrer">Mở trên Drive</a> : null}
        <button className="btn" onClick={onClose}>Đóng</button>
      </div>
      <p className="note">{driveId ? 'Video trên Drive: trình phát của Drive đã có nút dừng/tua; nút Tải về mở link tải trực tiếp của Drive.' : 'Video phát bằng trình phát của trình duyệt: dừng, tua, âm lượng, toàn màn hình.'}</p>
    </Modal></div>, document.body)
  )
}
/** Ô Reference: preview xem ngay ở trên (cùng pattern Thumb của cột Video), dưới là nhãn ref + link mở Drive. Ưu tiên ref_path_rel ('/media/…'); không có thì fallback iframe Drive preview suy từ ref_drive_url. */
function RefCell({ v, bare }: { v: Video; bare?: boolean }) {
  const path = v.ref_path_rel
  const driveId = !path ? v.ref_drive_url?.match(/drive\.google\.com\/file\/d\/([^/]+)/)?.[1] : undefined
  if (!path && !driveId && !v.ref_drive_url) return <span className="note">No reference</span>
  return (
    <>
      {path ? <Thumb list={[path]} /> : driveId ? <Thumb list={[`https://drive.google.com/file/d/${driveId}/preview`]} /> : null}
      {!bare && v.ref_label ? <div className="note">{v.ref_label}</div> : null}
      {!bare && v.ref_drive_url ? <div><a href={v.ref_drive_url} target="_blank" rel="noreferrer">View reference</a></div> : null}
    </>
  )
}
/** Số trong ID creative: AQ-C101 → 101; ID cũ AQ-101-01 → 101 */
const idNum = (id: string): number => Number(id.match(/-C(\d+)$/)?.[1] ?? id.match(/-(\d+)-\d+$/)?.[1] ?? 0)
/** Nhãn ngắn cho status_enum (KAN-178); văn bản gốc nằm ở statusNote (tooltip) */
const STATUS_LABEL: Record<string, { t: string; tone?: 'ok' | 'warn' }> = {
  draft: { t: 'Draft', tone: 'warn' }, generated: { t: 'Đã gen' }, in_review: { t: 'Chờ duyệt', tone: 'warn' }, verified_pass: { t: 'Verify đạt', tone: 'ok' },
  verified_conditional: { t: 'Đạt có điều kiện', tone: 'ok' }, failed: { t: 'Không đạt', tone: 'warn' }, approved: { t: 'Approved', tone: 'ok' }, published: { t: 'Đã đăng', tone: 'ok' }, archived: { t: 'Lưu trữ' },
}
type Ex = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
/** Type chỉ có 2 loại (Amin 10/12/2026): Sales = có CTA (nút/chữ/lời kêu gọi) · Social = không CTA. Ưu tiên video_type đã lưu; thiếu thì suy từ nội dung CTA (derived=true). */
function typeOf(v: Video): { t: 'sales' | 'social'; derived: boolean } {
  if (v.kind === 'sales_cta') return { t: 'sales', derived: false }
  if (v.kind === 'social') return { t: 'social', derived: false }
  const vt = v.video_type
  if (vt === 'sales' || vt === 'sales_video') return { t: 'sales', derived: false }
  if (vt === 'social' || vt === 'social_structure') return { t: 'social', derived: false }
  const e = v as unknown as Ex
  const kw = String(e.text_lines?.cta_keyword ?? '')
  const hasCta = !!(e.text_lines?.cta_bottom || e.interest_cta_text || (kw && !/no in-video/i.test(kw)))
  return { t: hasCta ? 'sales' : 'social', derived: true }
}
/** Variant = thay đổi của creative này so với video reference (gom từ các trường hiện có). */
function variantOf(v: Video): { text: string; none: boolean } {
  const e = v as unknown as Ex
  if (v.variantNote?.trim()) return { text: v.variantNote.trim(), none: /^no change$/i.test(v.variantNote.trim()) }
  const vc = typeof e.variant_change === 'string' ? e.variant_change.trim() : ''
  if (vc) return { text: vc, none: /^no change$/i.test(vc) }
  if (e.variation && typeof e.variation === 'object') {
    const body = Object.entries(e.variation).slice(0, 3).map(([k, x]) => `${k}: ${String(x)}`).join(' · ')
    return { text: e.variation_vs ? `${body} (so với ${e.variation_vs})` : body, none: false }
  }
  if (e.changed_field) return { text: `Đổi ${e.changed_field}${e.change_reason ? ` — ${String(e.change_reason)}` : ''}`, none: false }
  if (e.change) return { text: `Đổi: ${String(e.change).replace(/_/g, ' ')}`, none: false }
  return { text: 'Chưa ghi thay đổi so với ref', none: true }
}

function SocialCell({ store, v }: { store: Store; v: Video }) {
  const m = socialOf(store, v)
  return (
    <div className="soc-cell">
      {SOC_CH.map(([k, label]) => { const x = m[k]; return x ? (
        <span key={k} className={`soc-chip ${x.state === 'scheduled' ? 'created' : x.state}`} title={`${x.state === 'posted' ? 'Đã đăng' : x.state === 'scheduled' ? 'Đã lên lịch' : 'Đã tạo post (chưa đăng)'} · ${x.postId} · bấm để mở bài ở tab Social`}>
          <button type="button" className="link" style={{ padding: 0, font: 'inherit' }} onClick={() => requestOpenPost(k, x.postId)}>{label}</button>
          {x.state === 'posted' ? ' ✓' : x.state === 'scheduled' ? ' ⏰' : ''}
          {x.url ? <> <a href={x.url} target="_blank" rel="noreferrer" title="Mở bài đã đăng">↗</a></> : null}
        </span>
      ) : <span key={k} className="soc-chip none" title="Chưa tạo post">{label} –</span> })}
    </div>
  )
}

interface Props {
  store: Store
  onChange: (s: Store) => void | Promise<void>
  /** Dùng trong popup của bảng Sản phẩm: chỉ hiện creative của đúng Product ID này, ẩn bộ lọc sản phẩm (KAN-178) */
  fixedProduct?: string
}

interface CreativeLink { id: string; product_id: string | null; product_name: string; refs: Array<{ id: string; ref_no: number | null; creator: string | null }> }
const SB_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SB_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const SB_CODE: Record<string, string> = { whiskerwall: 'WW', aquanest: 'AQ', heartbond: 'HB', gracecanvas: 'GC' }
/** Product ID + tên + nguồn ref của từng creative: lấy từ view server-side v_creative_with_product (KAN-178), không join ở client. */
function useCreativeLinks(storeId: string): Map<string, CreativeLink> | null {
  const [m, setM] = useState<Map<string, CreativeLink> | null>(null)
  useEffect(() => {
    let live = true
    const code = SB_CODE[storeId]
    if (!SB_URL || !SB_KEY || !code) { setM(new Map()); return }
    fetch(`${SB_URL}/rest/v1/v_creative_with_product?select=id,product_id,product_name,refs&store_id=eq.${code}&limit=1000`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<CreativeLink[]> })
      .then((rows) => live && setM(new Map(rows.flatMap((x) => [[x.id, x] as const, [x.id.startsWith(`${code}-`) ? `${storeId}-${x.id.slice(code.length + 1)}` : x.id, x] as const]))))
      .catch(() => live && setM(new Map()))
    return () => { live = false }
  }, [storeId])
  return m
}

export function CreativeBoard({ store, onChange, fixedProduct }: Props) {
  const [editing, setEditing] = useState<Video | 'new' | null>(null)
  const [popup, setPopup] = useState<Video | null>(null)
  const [refOpen, setRefOpen] = useState<string | null>(null)
  useEffect(() => {
    const h = (e: Event) => { const id = (e as CustomEvent<string>).detail; const hit = store.creative.find((x) => x.id === id); if (hit) setPopup(hit) }
    window.addEventListener(CREATIVE_POPUP, h)
    return () => window.removeEventListener(CREATIVE_POPUP, h)
  }, [store])
  const [creating, setCreating] = useState(false)
  const [view, setViewState] = useState<'card' | 'list'>(() => { try { return localStorage.getItem('creativeView') === 'card' ? 'card' : 'list' } catch { return 'list' } })
  const setView = (v: 'card' | 'list') => { setViewState(v); try { localStorage.setItem('creativeView', v) } catch { /* bỏ qua */ } }

  // Mở popup khi được trỏ từ trang Video reference (KAN-157)
  const [initProd] = useState<string>(() => fixedProduct ?? takePendingProduct() ?? '')
  const [prod, setProd] = useState<string>(initProd) // '' = tất cả · 'none' = No product · AQ-P01…
  const links = useCreativeLinks(store.id)
  useEffect(() => {
    if (fixedProduct) return
    const goP = () => { const p = takePendingProduct(); if (p) { setProd(p); setFilterRaw('all'); setPage(1) } }
    window.addEventListener(CREATIVE_NAV, goP)
    return () => window.removeEventListener(CREATIVE_NAV, goP)
  }, [])
  useEffect(() => {
    const go = () => { const id = takePendingCreative(); if (!id) return; const hit = store.creative.find((x) => x.id === id); if (hit) setPopup(hit) }
    go()
    window.addEventListener(CREATIVE_NAV, go)
    return () => window.removeEventListener(CREATIVE_NAV, go)
  }, [store])

  const upsert = (v: Video) => {
    const exists = store.creative.some((x) => x.id === v.id)
    return onChange({ ...store, creative: exists ? store.creative.map((x) => (x.id === v.id ? v : x)) : [...store.creative, v] })
    setEditing(null)
  }
  // Duyệt chính thức (Amin 06/12/2026): Draft → Chính thức; ghi người duyệt + ngày duyệt, đi qua đúng đường upsert/onChange.
  // Việc ghi bền draft=false + approved_* về bảng creatives do supabaseRepo.update() lo (persistCreativeApproval);
  // nếu ghi lỗi (mạng/RLS) thì báo rõ cho người dùng — creative vẫn giữ trạng thái Draft, không coi như đã duyệt.
  const approve = (v: Video) => {
    void Promise.resolve(upsert({ ...v, draft: false, approved_by: 'Amin', approved_at: new Date().toISOString().slice(0, 10) })).catch((e) => {
      console.error('Duyệt creative:', e)
      alert(`Chưa ghi được việc duyệt "${v.id}" lên Supabase — creative vẫn ở trạng thái Draft, chưa phải bản chính thức.\n${e instanceof Error ? e.message : String(e)}`)
    })
  }
  // Chọn version làm Final / "creative OK" (Amin 07/12/2026): ghi final_version vào creatives.extra (supabaseRepo.persistFinalVersion); lỗi thì báo rõ, không coi là đã chọn.
  const pickFinal = (v: Video, e: CreativeVersion) => {
    if (!window.confirm(`Chọn version ${e.v} làm video Final của ${v.id}?`)) return
    void Promise.resolve(upsert({ ...v, final_version: e.v, final_by: 'Amin', final_at: new Date().toISOString().slice(0, 10) })).catch((err) => {
      console.error('Chọn Final:', err)
      alert(`Chưa ghi được Final cho "${v.id}" lên Supabase.\n${err instanceof Error ? err.message : String(err)}`)
    })
  }
  // Lưu prompt thực tế (Amin 10/12/2026): ghi creatives.extra.real_prompt; lỗi thì báo rõ.
  const savePrompt = async (v: Video, text: string) => {
    try { await upsert({ ...v, real_prompt: text || undefined, real_prompt_by: text ? 'Amin' : undefined, real_prompt_at: text ? new Date().toISOString().slice(0, 10) : undefined }) }
    catch (err) { console.error('Lưu prompt:', err); alert(`Chưa lưu được prompt cho "${v.id}" lên Supabase.\n${err instanceof Error ? err.message : String(err)}`); throw err }
  }
  const [filter, setFilterRaw] = useState<'all' | 'draft' | 'nodraft'>(initProd ? 'all' : 'nodraft')
  const [page, setPage] = useState(1)
  const PAGE = 10
  const [sort, setSortRaw] = useState<{ key: 'id' | 'type' | 'updated'; dir: 'asc' | 'desc' }>({ key: 'updated', dir: 'desc' })
  const toggleSort = (key: 'id' | 'type' | 'updated') => { setSortRaw((o) => o.key === key ? { key, dir: o.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'updated' ? 'desc' : 'asc' }); setPage(1) }
  const setFilter = (f: 'all' | 'draft' | 'nodraft') => { setFilterRaw(f); setPage(1) }
  // Nhóm theo Creative ID: grid chỉ hiện version đang hiện (active) của mỗi ID; version khác nằm trong "Lịch sử phiên bản" của thẻ
  const groups = groupCreatives(store.creative).map((g) => {
    // Bản cũ đã ngưng hiện (is_active = false) cùng Creative ID thì đưa vào Lịch sử phiên bản của nhóm
    const old = (store.creativeArchive ?? []).filter((a) => parseVid(a.id)?.key === g.key && !g.history.some((h) => h.id === a.id))
    return old.length ? { ...g, history: [...g.history, ...old].sort((a, b) => (parseVid(a.id)?.ver ?? 0) - (parseVid(b.id)?.ver ?? 0)), total: g.total + old.length } : g
  })
  const gOf = new Map(groups.map((g) => [g.active.id, g]))
  const actives = groups.map((g) => g.active)
  const isDraft = (v: Video) => v.draft ?? !v.media
  // Draft (chưa có video) lên đầu, giữ nguyên thứ tự còn lại
  const prodOf = (v: Video) => links?.get(v.id)?.product_id ?? null
  const prodOptions = [...new Set((links ? [...links.values()] : []).map((l) => l.product_id).filter(Boolean) as string[])].sort()
  const byProd = (v: Video) => (!prod ? true : prod === 'none' ? !prodOf(v) : prodOf(v) === prod)
  // Số trên nút Chính thức/Draft đếm theo bộ lọc sản phẩm đang áp dụng (không phải cả store)
  const scoped = actives.filter(byProd)
  const drafts = scoped.filter(isDraft).length
  const allShown = [...actives.filter(byProd).filter((v) => (filter === 'nodraft' ? !isDraft(v) : filter === 'draft' ? isDraft(v) : true))].sort((a, b) => {
    const byUpd = (b.last_updated ?? '').localeCompare(a.last_updated ?? '') || (idNum(b.id) - idNum(a.id)) || b.id.localeCompare(a.id)
    if (sort.key === 'updated') return sort.dir === 'desc' ? byUpd : -byUpd
    const c = sort.key === 'id' ? a.id.localeCompare(b.id, undefined, { numeric: true }) : (a.video_type ?? '').localeCompare(b.video_type ?? '')
    return (sort.dir === 'asc' ? c : -c) || byUpd
  })
  const pages = Math.max(1, Math.ceil(allShown.length / PAGE))
  const cur = Math.min(page, pages)
  const shown = allShown.slice((cur - 1) * PAGE, cur * PAGE)
  const pager = allShown.length > PAGE ? (
    <div className="bar" style={{ justifyContent: 'center', margin: '10px 0' }}>
      <button className="btn" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>‹ Trước</button>
      <span className="note">Trang {cur}/{pages} · {(cur - 1) * PAGE + 1}–{Math.min(cur * PAGE, allShown.length)} / {allShown.length}</span>
      <button className="btn" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>Sau ›</button>
    </div>
  ) : null
  // Xóa creative (Amin 07/12/2026): xóa mọi version cùng Creative ID (nếu không, version cũ sẽ lộ ra thay chỗ). Ghi bền ở supabaseRepo.persistCreativeRemoval (is_active=false); lỗi thì báo rõ.
  const remove = (id: string) => {
    const key = parseVid(id)?.key
    const gone = (x: Video) => x.id === id || (!!key && parseVid(x.id)?.key === key)
    void Promise.resolve(onChange({ ...store, creative: store.creative.filter((x) => !gone(x)), creativeArchive: (store.creativeArchive ?? []).filter((x) => !gone(x)) })).catch((e) => {
      console.error('Xóa creative:', e)
      alert(`Chưa xóa được "${id}" trên Supabase — creative vẫn còn.\n${e instanceof Error ? e.message : String(e)}`)
    })
  }

  return (
    <>
      <div className="bar">
        <h2>{fixedProduct ? `Creative · ${fixedProduct}` : 'Creative'}</h2>
        <span className="sp" />
        {!fixedProduct && <select aria-label="Lọc theo Product ID" value={prod} onChange={(e) => { setProd(e.target.value); setPage(1) }} style={{ maxWidth: 190 }}>
          <option value="">Mọi sản phẩm</option>
          <option value="none">No product</option>
          {prodOptions.map((p) => <option key={p} value={p}>{p}{links?.get([...links.values()].find((l) => l.product_id === p)?.id ?? '')?.product_name ? ` · ${[...links.values()].find((l) => l.product_id === p)?.product_name.slice(0, 28)}` : ''}</option>)}
        </select>}
        {([['nodraft', `Chính thức ${scoped.length - drafts}`], ['draft', `Draft ${drafts}`]] as const).map(([k, l]) => (
          <button key={k} className={filter === k ? 'btn pri' : 'btn'} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
        ))}
        <button className={view === 'card' ? 'btn pri' : 'btn'} aria-pressed={view === 'card'} aria-label="Xem dạng thẻ" title="Dạng thẻ" onClick={() => setView('card')}>▦</button>
        <button className={view === 'list' ? 'btn pri' : 'btn'} aria-pressed={view === 'list'} aria-label="Xem dạng danh sách" title="Dạng danh sách" onClick={() => setView('list')}>☰</button>
        <button className="btn pri" onClick={() => setCreating(true)}>+ Tạo creative (V2)</button>
      </div>
      {store.creative.length === 0 ? (
        <div className="card"><p>Store này chưa có video. Thêm video hoặc angle đầu tiên để bắt đầu.</p></div>
      ) : (
        <>
          {view === 'list' ? (
                <div className="vlist-wrap">
                  <table className="vlist vl-fit">
                    {fixedProduct ? <colgroup><col style={{ width: '22%' }} /><col style={{ width: '14%' }} /><col style={{ width: '30%' }} /><col style={{ width: '17%' }} /><col style={{ width: '17%' }} /></colgroup> : <colgroup><col style={{ width: '11%' }} />{!fixedProduct && <col style={{ width: '13%' }} />}<col style={{ width: '7%' }} /><col style={{ width: '8%' }} /><col style={{ width: '13%' }} /><col style={{ width: '15%' }} /><col style={{ width: '13%' }} /><col style={{ width: '9%' }} />{!fixedProduct && <col style={{ width: '11%' }} />}</colgroup>}
                    {fixedProduct ? <thead><tr><th>ID</th><th>Video</th><th>Reference</th><th title="Chưa có dữ liệu — sẽ lấy từ social khi kết nối">Views</th><th title="Chưa có dữ liệu — sẽ lấy từ social khi kết nối">Actions</th></tr></thead> : <thead><tr>
                      <th aria-sort={sort.key === 'id' ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" className="link" style={{ padding: 0, font: 'inherit', fontWeight: 'inherit' }} onClick={() => toggleSort('id')} title="Bấm để sắp xếp">ID{sort.key === 'id' ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ' ↕'}</button></th>{!fixedProduct && <th>Product</th>}<th aria-sort={sort.key === 'type' ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" className="link" style={{ padding: 0, font: 'inherit', fontWeight: 'inherit' }} onClick={() => toggleSort('type')} title="Bấm để sắp xếp">Type{sort.key === 'type' ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ' ↕'}</button></th><th>Video</th><th>Reference</th><th>Variant</th><th>Social</th><th aria-sort={sort.key === 'updated' ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" className="link" style={{ padding: 0, font: 'inherit', fontWeight: 'inherit' }} onClick={() => toggleSort('updated')} title="Bấm để sắp xếp">Updated{sort.key === 'updated' ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ' ↕'}</button></th>{!fixedProduct && <th>Approve</th>}
                    </tr></thead>}
                    <tbody>
                      {shown.map((v) => {
                        return (
                          <Fragment key={v.id}>
                            <CompactRow onRef={setRefOpen} store={store} v={v} link={links?.get(v.id)} hideProduct={!!fixedProduct} hideApprove={!!fixedProduct} g={gOf.get(v.id)} onPopup={() => setPopup(v)} onApprove={() => approve(v)} />
                          </Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
          ) : (
            <>
          {([['Đang làm / chưa qua cổng', shown.filter((v) => v.status !== 'Đã qua cổng')], ['Đã qua cổng', shown.filter((v) => v.status === 'Đã qua cổng')]] as const).map(([label, list]) => (
            <section key={label}>
              <h3 className="grp">{label} <Pill tone={label === 'Đã qua cổng' ? 'ok' : 'warn'}>{list.length}</Pill></h3>
              {list.length === 0 ? <p className="note">Chưa có.</p> : (
                <div className="vgrid">
                  {list.map((v) => (
                    <div className="vid" key={v.id}>
                      {(finalSrc(v) ?? v.media) ? <div className="vmedia">{(finalSrc(v) ? [finalSrc(v)!] : mediaList(v.media!)).map((m) => <Media key={m} src={m} />)}</div> : <div className="thumb">Chưa có video</div>}
                      <div className="vbody">
                        <div className="bar">
                          <b>{v.id}</b>
                          <Pill tone={v.status === 'Đã qua cổng' ? 'ok' : 'warn'}>{v.status}</Pill>
                          <Pill>Cổng {v.gate}</Pill>
                          {isDraft(v) && <Pill tone="warn">Draft</Pill>}
                          {v.gen_status === 'awaiting_gen' && <Pill tone="warn">Đang chờ gen</Pill>}
                        </div>
                        <FlowGates v={v} />
                        <ConclusionCell store={store} v={v} />
                        {v.flowNote && <p className="note full"><b>Flow / quyền:</b> {flowTextFix(v.flowNote)}</p>}
                        <div>{v.title}</div>
                        {v.last_updated && <div className="note full"><b>last_updated:</b> {v.last_updated}</div>}
                        {v.format && <div className="note full"><b>Format:</b> {v.format}</div>}
                        {v.cost && <CostLine v={v} full />}
                        {v.hook && <div className="note full"><b>Hook:</b> {v.hook}</div>}
                        {v.step && <p className="note full"><b>Bước hiện tại:</b> {v.step}</p>}
                        {v.note && <p className="note pre full">{v.note}</p>}
                        {v.kit && <Kit kit={v.kit} id={v.id} />}
                        <VersionHistory store={store} g={gOf.get(v.id)} />
                        <div className="rowact">
                          <button className="link" onClick={() => setEditing(v)}>Sửa</button>
                          <button className="link bad" onClick={() => remove(v.id)}>Xóa</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
            </>
          )}
          {pager}
        </>
      )}
      {refOpen && <RefDetailLoader refId={refOpen} store={store} onClose={() => setRefOpen(null)} />}
      {popup && <div className="cz-pop"><Modal title={`${popup.id} · chi tiết`} onClose={() => setPopup(null)}><DetailBody store={store} v={store.creative.find((x) => x.id === popup.id) ?? popup} g={gOf.get(popup.id)} onPickFinal={(e) => pickFinal(store.creative.find((x) => x.id === popup.id) ?? popup, e)} onSavePrompt={(t) => savePrompt(store.creative.find((x) => x.id === popup.id) ?? popup, t)} onEdit={() => { setEditing(popup); setPopup(null) }} onRemove={() => { if (window.confirm(`Xóa ${popup.id}?`)) { remove(popup.id); setPopup(null) } }} /></Modal></div>}
      {editing && <VideoForm video={editing === 'new' ? undefined : editing} onSave={upsert} onDelete={(id) => { remove(id); setEditing(null) }} onClose={() => setEditing(null)} />}
      {creating && <CreateCreativeModal store={store} onClose={() => setCreating(false)} onCreated={async (fresh) => { setCreating(false); await onChange(fresh) }} />}
    </>
  )
}

const mediaList = (m: string | string[]) => (Array.isArray(m) ? m : [m])
const TOOLS = ['Higgsfield Marketing Studio', 'Higgsfield Genjutsu', 'Muse (muse.ai)', 'Google Flow', 'Khác']
const MODES = ['', 'UGC Selfie Testimonial', 'Camera POV', 'Mess to Fresh', 'Unboxing', 'Khác']
const HOOKS = ['', 'Spicy', 'Product Crash', 'Epic Fail', 'Không hook']
const SETTINGS = ['', 'Bedroom', 'Nature', 'Roofing', 'Living room', 'Office', 'Khác']
const FLOWS = ['', 'A', 'B', '1', '2a', '2b', '3']
const GATE_STATES = ['Chưa review', 'Đạt', 'Không đạt', 'Không áp dụng']
const lines = (t: string) => t.split('\n').map((x) => x.trim()).filter(Boolean)

function VideoForm({ video, onSave, onDelete, onClose }: { video?: Video; onSave: (v: Video) => void; onDelete: (id: string) => void; onClose: () => void }) {
  const k = video?.kit
  const f = k?.fields ?? {}
  const [id, setId] = useState(video?.id ?? `V-${uid().slice(0, 4).toUpperCase()}`)
  const [title, setTitle] = useState(video?.title ?? '')
  const [tool, setTool] = useState(k?.tool ?? TOOLS[0])
  const [mode, setMode] = useState(f.mode ?? '')
  const [hook, setHook] = useState(f.hook ?? '')
  const [setting, setSetting] = useState(f.setting ?? '')
  const [product, setProduct] = useState(f.product ?? '')
  const [avatar, setAvatar] = useState(f.avatar ?? '')
  const [duration, setDuration] = useState(f.duration ?? '12 s')
  const [resolution, setResolution] = useState(f.resolution ?? '480p')
  const [aspect, setAspect] = useState(f.aspect ?? '9:16')
  const [audio, setAudio] = useState(f.audio ?? 'Bật')
  const [prompt, setPrompt] = useState(k?.prompt ?? '')
  const [refVideo, setRefVideo] = useState((k?.referenceVideo ?? []).join('\n'))
  const [refImg, setRefImg] = useState((k?.product ?? []).join('\n'))
  const [media, setMedia] = useState(Array.isArray(video?.media) ? video.media.join('\n') : (video?.media ?? ''))
  const [flow, setFlow] = useState<VideoFlow | ''>(video?.flow ?? '')
  const [agent, setAgent] = useState(video?.agent ?? '')
  const [gA, setGA] = useState<GateState>(video?.gates?.A ?? 'Chưa review')
  const [gC, setGC] = useState<GateState>(video?.gates?.C ?? 'Chưa review')
  const [gB, setGB] = useState<GateState>(video?.gates?.B ?? 'Chưa review')
  const [costTokens, setCostTokens] = useState(video?.cost?.tokens ?? '')
  const [costLeft, setCostLeft] = useState(video?.cost?.tokensLeft ?? '')
  const [costA, setCostA] = useState(video?.cost?.attempts?.anchor ?? 0)
  const [costC1, setCostC1] = useState(video?.cost?.attempts?.clip1 ?? 0)
  const [costC2, setCostC2] = useState(video?.cost?.attempts?.clip2 ?? 0)
  const [costNote, setCostNote] = useState(video?.cost?.note ?? '')

  const save = () => {
    if (!id.trim()) return
    const fields = { mode, hook, setting, product, avatar, duration, resolution, aspect, audio }
    const config = [mode && `Mode ${mode}`, hook && `Hook ${hook}`, setting && `Setting ${setting}`, product && `Product ${product}`, avatar && `Avatar ${avatar}`, resolution, duration, aspect, `Audio ${audio.toLowerCase()}`].filter(Boolean).join(' · ')
    const kit = { ...video?.kit, tool, config, fields, prompt, referenceVideo: lines(refVideo), product: lines(refImg) }
    const nA = Number(costA) || 0, nC1 = Number(costC1) || 0, nC2 = Number(costC2) || 0
    const cost = costTokens.trim() ? { tokens: costTokens.trim(), tokensLeft: costLeft.trim() || undefined, attempts: { anchor: nA, clip1: nC1, clip2: nC2, total: nA + nC1 + nC2 }, note: costNote.trim() || undefined } : undefined
    onSave({ gate: 'C', status: 'Chưa qua cổng', ...video, last_updated: new Date().toISOString().slice(0, 10), id: id.trim(), title: title.trim() || id.trim(), media: media.trim() ? (media.includes('\n') ? lines(media) : media.trim()) : undefined, kit, flow: flow || undefined, agent: agent.trim() || undefined, gates: { A: gA, C: gC, B: gB }, cost })
  }
  const sel = (v: string, set: (x: string) => void, opts: string[]) => (
    <select value={v} onChange={(e) => set(e.target.value)}>{opts.map((o) => <option key={o} value={o}>{o || '—'}</option>)}</select>
  )

  return (
    <Modal title={video ? 'Sửa creative' : 'Tạo creative (prompt)'} onClose={onClose}>
      <p className="note">Không có video thì lưu thành Draft (xóa được bất cứ lúc nào). Gen xong thì dán đường dẫn video vào ô cuối.</p>
      <div className="grid2">
        <Field label="Mã"><input id="v-id" value={id} disabled={!!video} onChange={(e) => setId(e.target.value)} /></Field>
        <Field label="Công cụ">{sel(tool, setTool, TOOLS)}</Field>
        <Field label="Flow (KAN-102)">{sel(flow, (x) => setFlow(x as VideoFlow | ''), FLOWS)}</Field>
        <Field label="Agent gen">{sel(agent, setAgent, ['', 'Muse', 'Flow'])}</Field>
      </div>
      <div className="grid2">
        <Field label="Cổng A · prompt">{sel(gA, (x) => setGA(x as GateState), GATE_STATES)}</Field>
        <Field label="Cổng C · ảnh neo">{sel(gC, (x) => setGC(x as GateState), GATE_STATES)}</Field>
        <Field label="Cổng B · video">{sel(gB, (x) => setGB(x as GateState), GATE_STATES)}</Field>
      </div>
      <Field label="Tên / angle"><input id="v-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <div className="grid2">
        <Field label="Mode">{sel(mode, setMode, MODES)}</Field>
        <Field label="Hook preset">{sel(hook, setHook, HOOKS)}</Field>
        <Field label="Setting preset">{sel(setting, setSetting, SETTINGS)}</Field>
        <Field label="Product"><input value={product} placeholder="vd 11d85c81" onChange={(e) => setProduct(e.target.value)} /></Field>
        <Field label="Avatar / nhân vật"><input value={avatar} placeholder="Trống nếu không dùng" onChange={(e) => setAvatar(e.target.value)} /></Field>
        <Field label="Thời lượng"><input value={duration} onChange={(e) => setDuration(e.target.value)} /></Field>
        <Field label="Độ phân giải">{sel(resolution, setResolution, ['480p', '720p', '1080p'])}</Field>
        <Field label="Tỉ lệ">{sel(aspect, setAspect, ['9:16', '16:9', '1:1', 'auto'])}</Field>
        <Field label="Audio">{sel(audio, setAudio, ['Bật', 'Tắt'])}</Field>
      </div>
      <Field label="Prompt"><textarea rows={10} value={prompt} onChange={(e) => setPrompt(e.target.value)} /></Field>
      <Field label="Video ref (đường dẫn, mỗi dòng 1 file)"><textarea rows={2} value={refVideo} onChange={(e) => setRefVideo(e.target.value)} /></Field>
      <Field label="Ảnh ref / sản phẩm (đường dẫn, mỗi dòng 1 file)"><textarea rows={2} value={refImg} onChange={(e) => setRefImg(e.target.value)} /></Field>
      <Field label="Video đã gen (đường dẫn; để trống = Draft)"><input value={media} onChange={(e) => setMedia(e.target.value)} /></Field>
      <p className="note">Chi phí gen — nhập tay từ báo cáo gen (để trống token thì không lưu chi phí; tổng lượt tự cộng).</p>
      <div className="grid2">
        <Field label="Token đã dùng (vd 11M)"><input value={costTokens} onChange={(e) => setCostTokens(e.target.value)} /></Field>
        <Field label="Token còn lại (vd 718M)"><input value={costLeft} onChange={(e) => setCostLeft(e.target.value)} /></Field>
        <Field label="Lượt thử · ảnh neo"><input type="number" min={0} value={costA} onChange={(e) => setCostA(Number(e.target.value) || 0)} /></Field>
        <Field label="Lượt thử · clip 1"><input type="number" min={0} value={costC1} onChange={(e) => setCostC1(Number(e.target.value) || 0)} /></Field>
        <Field label="Lượt thử · clip 2"><input type="number" min={0} value={costC2} onChange={(e) => setCostC2(Number(e.target.value) || 0)} /></Field>
        <Field label="Ghi chú chi phí"><input value={costNote} onChange={(e) => setCostNote(e.target.value)} /></Field>
      </div>
      <div className="rowact">
        <button className="btn pri" onClick={save}>{media.trim() ? 'Lưu' : 'Lưu Draft'}</button>
        <button className="btn" onClick={onClose}>Hủy</button>
        {video && <button className="link bad" onClick={() => { if (window.confirm(`Xóa ${video.id}?`)) onDelete(video.id) }}>Xóa</button>}
      </div>
    </Modal>
  )
}


function RefActions({ id, kit }: { id: string; kit?: GenKit }) {
  const [msg, setMsg] = useState('')
  const paths = [...(kit?.referenceVideo ?? []), ...(kit?.character ?? []), ...(kit?.product ?? [])].filter((f) => !/^https?:/.test(f))
  if (!paths.length) return null
  const openFolder = async () => {
    try {
      const r = await fetch('/open-refs', { method: 'POST', body: JSON.stringify({ name: id, paths }) })
      const j = await r.json()
      setMsg(r.ok ? `Đã mở thư mục: ${j.dest}` : (j.error ?? 'Lỗi'))
    } catch { setMsg('Chỉ chạy khi Store Hub dev đang bật') }
  }
  const downloadAll = () => paths.forEach((f, i) => setTimeout(() => {
    const a = document.createElement('a')
    a.href = `/media/${f.split('/').map(encodeURIComponent).join('/')}?download=1`
    a.download = ''
    document.body.appendChild(a); a.click(); a.remove()
  }, i * 400))
  return (
    <div className="kitslot">
      <b>Ref để upload ({paths.length} file)</b>
      <div className="rowact">
        <button className="btn pri" onClick={openFolder}>Mở thư mục ref (Finder)</button>
        <button className="btn" onClick={downloadAll}>Tải tất cả</button>
      </div>
      {msg && <p className="note">{msg}</p>}
    </div>
  )
}

export function Kit({ kit, id }: { kit: GenKit; id?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(kit.prompt ?? ''); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { window.prompt('Copy prompt:', kit.prompt) }
  }
  const Slot = ({ label, files }: { label: string; files?: string[] }) => (
    <div className="kitslot">
      <b>{label}</b>
      {files && files.length ? <div className="kitrow">{files.map((f) => <div key={f}><Media src={f} /><p className="note">{f.split('/').pop()}</p><a href={/^https?:/.test(f) ? f : `/media/${f.split('/').map(encodeURIComponent).join('/')}`} target="_blank" rel="noreferrer">Mở file</a> · {!/^https?:/.test(f) && <><a href={`/media/${f.split('/').map(encodeURIComponent).join('/')}?download=1`} download>Tải về</a> · </>}<DriveLink src={f} /></div>)}</div> : <p className="note">Không có</p>}
    </div>
  )
  return (
    <div className="kit">
      {(kit.tool || kit.config) && <div className="kitslot"><b>Nguồn tạo & config</b>{kit.tool && <p className="full"><b>Công cụ:</b> {kit.tool}</p>}{kit.config && <p className="note pre full">{kit.config}</p>}</div>}
      <Slot label="1. Reference video" files={kit.referenceVideo} />
      <Slot label="2. Character" files={kit.character} />
      <Slot label="3. Product" files={kit.product} />
      {id && <RefActions id={id} kit={kit} />}
      {kit.extra?.map((x) => <div className="kitslot" key={x.label}><b>{x.label}</b><p className="note pre full">{x.text}</p></div>)}
      <div className="kitslot">
        <b>4. Prompt</b>
        {kit.prompt ? <><p className="note pre full">{kit.prompt}</p><button className="btn pri" onClick={copy}>{copied ? 'Đã copy ✓' : 'Copy prompt'}</button></> : <p className="note">Không có</p>}
      </div>
    </div>
  )
}

// Cột Input (Flow 3): liệt kê asset đầu vào thực sự đã dùng, có thumbnail và xem trước; thiếu file/bằng chứng thì ghi rõ.
const mediaUrl = (p: string, start?: number, end?: number) => `/media/${p.split('/').map(encodeURIComponent).join('/')}${start !== undefined ? `#t=${start}${end !== undefined ? `,${end}` : ''}` : ''}`
function InputList({ v }: { v: Video }) {
  const [open, setOpen] = useState<VideoInput | null>(null)
  const xs = v.inputs ?? []
  return (
    <div className="fin-list" aria-label={`Input của ${v.id}`}>
      <p className="note fin-h">{xs.length} input đã dùng{v.inputsSource ? <> · nguồn: <span className="mono">{v.inputsSource.split('/').pop()}</span></> : null}</p>
      {xs.map((x) => (
        <div key={x.id} className="fin">
          {x.thumb ? (
            <button className="fin-th" onClick={() => setOpen(x)} aria-label={`Xem ${x.name}`} title={x.preview === 'audio' ? 'Nghe' : 'Xem'}><img referrerPolicy="no-referrer" src={mediaUrl(x.thumb)} alt="" loading="lazy" /><span aria-hidden="true">{x.preview === 'video' ? '▶' : ''}</span></button>
          ) : x.preview === 'audio' && x.path ? (
            <button className="fin-th fin-au" onClick={() => setOpen(x)} aria-label={`Nghe ${x.name}`}>♪</button>
          ) : <div className="fin-th fin-none" role="img" aria-label="Chưa có bằng chứng">Chưa có bằng chứng</div>}
          <div className="fin-b">
            <div><b>{x.id}</b> <span className="pill idle">{x.type}</span></div>
            <div className="fin-n">{x.name}</div>
            <div className="note">Vai trò: {x.role} · {x.at}</div>
            <div className="note">Nguồn: {/^https?:/.test(x.source) ? <a href={x.source} target="_blank" rel="noreferrer">{x.source}</a> : x.source}</div>
            {x.path ? <div className="note">File: <span className="mono">{x.path.split('/').slice(-3).join('/')}</span></div> : <div className="note"><b>Chưa có bằng chứng</b> (không có file đã lưu)</div>}
            <div className="note">Quyền: {x.rights}</div>
            <div className="note">Xác minh: {x.verify}</div>
            {x.note ? <div className="note">Ghi chú: {x.note}</div> : null}
            {x.path ? <div className="note"><button className="link" onClick={() => setOpen(x)}>{x.preview === 'audio' ? 'Nghe' : 'Xem'}</button> · <a href={mediaUrl(x.path, x.start, x.end)} target="_blank" rel="noreferrer">Mở file</a></div> : null}
          </div>
        </div>
      ))}
      {open && (
        <Modal title={`${open.id} · ${open.name}`} onClose={() => setOpen(null)}>
          {open.preview === 'video' && <video className="fin-pv" src={mediaUrl(open.path, open.start, open.end)} controls playsInline preload="metadata" />}
          {open.preview === 'image' && <img referrerPolicy="no-referrer" loading="lazy" className="fin-pv" src={mediaUrl(open.path)} alt={open.name} />}
          {open.preview === 'audio' && <audio className="fin-au-pl" src={mediaUrl(open.path)} controls preload="metadata" />}
          <p className="note">{open.role} · {open.at}{open.start !== undefined ? ` · clip nguồn ${open.start}–${open.end} s` : ''}</p>
          <p className="note">Quyền: {open.rights}</p>
          <div className="actions"><button className="btn" onClick={() => setOpen(null)}>Đóng</button></div>
        </Modal>
      )}
    </div>
  )
}

// Ô Prompt: đầu ô là loại flow dạng "số · tên" (lấy từ dữ liệu flow đang có), dưới là prompt đã dùng.
function PromptCell({ store, v, compact }: { store: Store; v: Video; compact?: boolean }) {
  const f = flowLabel(v)
  return (
    <div className="pc">
      <div className="pc-flow">{f ? <span className={`fa-t fa-k${f.k}`} title={[v.flowName, v.flowDesc].filter(Boolean).join('\n')}>{f.t}</span> : <span className="note">Flow: —</span>}</div>
      <UsedPrompt store={store} v={v} compact={compact} />
    </div>
  )
}

// Chi phí gen: token + lượt thử (neo / clip 1 / clip 2). Chỉ hiển thị dữ liệu đã nhập, không tự tính.
function costText(c: NonNullable<Video['cost']>) {
  const a = c.attempts
  const tries = a ? ` · ${a.total ?? (a.anchor ?? 0) + (a.clip1 ?? 0) + (a.clip2 ?? 0)} lượt (neo ${a.anchor ?? 0}, clip 1: ${a.clip1 ?? 0}, clip 2: ${a.clip2 ?? 0})` : ''
  return `${c.tokens ?? '—'}${c.tokensLeft ? ` · còn ${c.tokensLeft}` : ''}${tries}${c.note ? ` · ${c.note}` : ''}`
}
function CostLine({ v, full }: { v: Video; full?: boolean }) {
  const c = v.cost
  if (!c) return null
  return <div className={full ? 'note full cost-line' : 'note cost-line'}>Chi phí: {costText(c)}</div>
}

// Hàng gọn: mỗi ô tối đa 1–2 dòng, chỉ tóm tắt; mở hàng để xem đủ.
function CompactRow({ onRef, store, v, g, link, hideProduct, hideApprove, onPopup, onApprove }: { store: Store; v: Video; g?: CreativeGroup; link?: CreativeLink; onRef?: (id: string) => void; hideProduct?: boolean; hideApprove?: boolean; onPopup: () => void; onApprove: () => void }) {
  // Có version Final (Amin chọn) thì cột Video hiện đúng bản đó, không phải v.media cũ.
  const finSrc = finalSrc(v)
  const shownMedia = finSrc ? [finSrc] : v.media ? mediaList(v.media) : []
  const nMedia = shownMedia.length
  const nOld = (g?.history.length ?? 0) + (v.archive?.length ?? 0)
  const draft = v.draft ?? !v.media
  return (
    <tr className="vl-cz" id={`row-${v.id}`}>
      <td className="vl-id"><button type="button" className="vl-tg" onClick={onPopup} aria-label={`Mở popup chi tiết ${v.id}`} title="Mở popup chi tiết"><span aria-hidden="true">⤢</span></button><b role="button" tabIndex={0} style={{ cursor: 'zoom-in' }} onClick={onPopup} onKeyDown={(e) => { if (e.key === 'Enter') onPopup() }}>{v.id}</b></td>
      {!hideProduct && <td className="vl-prod">{link === undefined ? <span className="note">…</span> : link.product_id ? <><b>{link.product_id}</b><div className="note cz-clamp">{link.product_name}</div></> : <span className="note">No product</span>}</td>}
      {!hideProduct && <td className="vl-type">{(() => { const ty = typeOf(v); const tip = ty.derived ? 'Suy từ nội dung CTA (chưa lưu video_type)' : ''; return ty.t === 'sales' ? <span title={tip}><Pill tone="ty-sales">Sales{ty.derived ? '*' : ''}</Pill></span> : <span title={tip}><Pill tone="ty-social">Social{ty.derived ? '*' : ''}</Pill></span> })()}</td>}
      <td className="vl-media">{nMedia ? <Thumb key={shownMedia[0]} list={shownMedia} fallback={creativeDriveFallback(v)} /> : <span className="note">Chưa có</span>}</td>
      <td className="vl-ref"><RefCell v={v} bare />{link?.refs.length ? <div className="note" style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{link.refs.map((r) => <button key={r.id} type="button" className="link" style={{ padding: 0, font: 'inherit' }} title={`Xem chi tiết video reference ${refLabel({ id: r.id, ref_no: r.ref_no })}${r.creator ? ' · ' + r.creator : ''}`} onClick={() => onRef?.(r.id)}>{refLabel({ id: r.id, ref_no: r.ref_no })}</button>)}</div> : null}</td>
      {!hideProduct && <td className="vl-var">{(() => { const vr = variantOf(v); return <div className={vr.none ? 'cz-clamp note' : 'cz-clamp'} title={vr.text}>{vr.text}</div> })()}</td>}
      {!hideProduct && <td className="vl-soc"><SocialCell store={store} v={v} /></td>}
      {!hideProduct && <td className="vl-upd" style={{ whiteSpace: 'nowrap' }}>{v.last_updated ?? <span className="note">—</span>}</td>}
      {!hideApprove && <td className="vl-appr">{draft ? <button type="button" className="btn" onClick={onApprove}>Approve</button> : <Pill tone="ok">Approved</Pill>}</td>}
      {hideProduct && <><td className="vl-m note" title="Chưa có dữ liệu — sẽ lấy từ social khi kết nối">—</td><td className="vl-m note" title="Chưa có dữ liệu — sẽ lấy từ social khi kết nối">—</td></>}
    </tr>
  )
}

/** Nhãn dạng video: gồm cả 2 tên cũ (sales/social) và 2 tên mới (sales_video/social_structure, Andrew 06/12/2026). */
function videoTypeLabel(t?: string): string {
  if (t === 'sales_video' || t === 'sales') return 'Sales video'
  if (t === 'social_structure' || t === 'social') return 'Social structure'
  return t ?? '—'
}

/** Nội dung thay đổi chính của 1 version, 1 dòng: lấy từ change_set[0].to, fallback câu đầu của change_reason. */
function mainChange(e: CreativeVersion): string {
  const to = (e.change_set?.[0]?.to ?? '').trim()
  if (to) return to.length > 140 ? `${to.slice(0, 137)}…` : to
  const r = (e.change_reason ?? '').split(/(?<=[.!?])\s/)[0].trim()
  if (r) return r.length > 140 ? `${r.slice(0, 137)}…` : r
  return e.version_type === 'reference' ? 'Video gốc của đối thủ — chỉ đối chiếu' : '—'
}

const isRefVersion = (e: CreativeVersion) => e.v === 0 || e.version_type === 'reference' || e.form === 'reference'
// Trường của change_set → tiêu chí phân tích (dùng khi version chưa có analysis riêng, vd WhiskerWall 120-01)
const CS_FIELD: Record<string, keyof NonNullable<CreativeVersion['analysis']>> = { hook: 'hook', duration: 'duration_s', end_text: 'cta', presenter: 'people' }

/**
 * Bù dữ liệu thiếu của version khi hiển thị (không ghi DB): (1) version chưa có file thì lấy từ danh sách media của creative,
 * khớp theo đuôi output_id (v1, v1-cta), không khớp được thì theo thứ tự; (2) version chưa có analysis thì suy từ change_set của chính nó
 * và của version cha (cùng footage). Chỉ dùng trường có thật trong dữ liệu, không bịa; nhạc/cảnh/hình ảnh chưa ghi thì vẫn để "—".
 */
function enrichVersions(v: Video): CreativeVersion[] {
  const vs = (v.versions ?? []).slice().sort((a, b) => a.v - b.v)
  const media = v.media ? mediaList(v.media) : []
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  let gi = -1
  return vs.map((e) => {
    if (isRefVersion(e)) return e
    gi++
    let out = e
    if (!versionPreviewSrc(e) && media.length) {
      const tail = norm((e.output_id ?? '').split(':').pop() ?? '')
      const hit = (tail ? media.find((m) => norm((m.split('/').pop() ?? '').replace(/\.[a-z0-9]+$/i, '')).endsWith(tail)) : undefined) ?? media[gi]
      if (hit) out = { ...out, path_rel: hit }
    }
    const parent = e.parent ? vs.find((x) => x.output_id === e.parent) : undefined
    const ana: Record<string, string> = {}
    for (const x of [e, parent]) for (const c of x?.change_set ?? []) {
      const k = CS_FIELD[c.field ?? '']
      if (k && c.to && !(k in ana)) ana[k] = k === 'duration_s' ? (c.to.match(/^[\d.,]+/)?.[0] ?? c.to) : c.to
    }
    if (Object.keys(ana).length) out = { ...out, analysis: { ...ana, ...(e.analysis ?? {}) } as CreativeVersion['analysis'] }
    return out
  })
}

/** Nguồn video của version Final (nếu Amin đã chọn và version có file); không có thì undefined để UI dùng v.media. */
/** Bản Drive của video output (version mới nhất không phải ref) — dùng khi file local không có. */
export function creativeDriveFallback(v: Video): string | undefined {
  const e = [...enrichVersions(v)].reverse().find((x) => x.drive_file_id && x.form !== 'reference' && x.v !== 0)
  return e?.drive_file_id ? drivePreviewUrl(e.drive_file_id) : undefined
}
/** Danh sách nguồn preview của creative (bản Final nếu có, không thì media) — dùng cho thumbnail ở nơi khác. */
export function creativeThumbList(v: Video): string[] {
  const f = finalSrc(v)
  return f ? [f] : v.media ? mediaList(v.media) : []
}
function finalSrc(v: Video): string | undefined {
  if (v.final_version === undefined) return undefined
  const e = enrichVersions(v).find((x) => x.v === v.final_version)
  return e ? versionPreviewSrc(e) : undefined
}

/** Nguồn preview của 1 version: ưu tiên path_rel (/media/), rồi Drive preview từ drive_file_id. */
function versionPreviewSrc(e: CreativeVersion): string | undefined {
  if (e.path_rel) return e.path_rel
  if (e.drive_file_id) return drivePreviewUrl(e.drive_file_id)
  if (e.drive_url) return e.drive_url
  return undefined
}

function VerifyPill({ e }: { e: CreativeVersion }) {
  const s = e.verify_status
  if (!s) return <span className="note">—</span>
  const tone = s === 'PASS' ? 'ok' : /chưa/i.test(s) ? 'warn' : 'idle'
  return <><Pill tone={tone}>{s}</Pill>{e.verify_note ? <div className="note">{e.verify_note}</div> : null}</>
}

/** Trình phát trực tiếp trong bảng version: bấm vào video để phát/dừng (có thanh điều khiển), nút Phóng to (toàn màn hình) và Tải về. Không mở popup. */
function InlinePlayer({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const drive = /drive\.google\.com\/file\/d\/[^/]+\/preview/.test(src)
  const url = /^https?:/.test(src) ? src : `/media/${src.split('/').map(encodeURIComponent).join('/')}`
  const name = src.split('/').pop()?.split('?')[0] || 'video.mp4'
  if (drive) return (
    <div className="ip">
      <iframe className="ip-v" src={url} allow="autoplay; encrypted-media" allowFullScreen title={name} />
      <div className="ip-b"><a className="btn" href={url.replace('/preview', '/view')} target="_blank" rel="noreferrer">Mở Drive</a></div>
    </div>
  )
  return (
    <div className="ip">
      <video ref={ref} className="ip-v" src={`${url}#t=0.1`} controls playsInline preload="metadata"
        onClick={(e) => { const el = e.currentTarget; const r = el.getBoundingClientRect(); if (e.clientY - r.top < r.height - 40) { e.preventDefault(); if (el.paused) void el.play().catch(() => {}); else el.pause() } }} />
      <div className="ip-b">
        <button type="button" className="btn" title="Phóng to (toàn màn hình)" onClick={() => { void ref.current?.requestFullscreen?.() }}>⛶ Phóng to</button>
        <a className="btn" href={url} download={name} title="Tải video về máy">⬇ Tải</a>
      </div>
    </div>
  )
}

/** Lấy giá trị tiêu chí phân tích; chấp nhận cả khóa cũ tiếng Việt (chu, canh, nhac…) lẫn khóa mới. */
const ANA_COLS: Array<{ label: string; keys: string[] }> = [
  { label: 'Nhạc', keys: ['music', 'nhac'] },
  { label: 'Chữ', keys: ['text_lines', 'chu'] },
  { label: 'Cảnh', keys: ['scene', 'canh'] },
  { label: 'Hình ảnh', keys: ['imagery', 'hinh_anh'] },
  { label: 'Thời lượng', keys: ['duration_s', 'thoi_luong'] },
  { label: 'Cấu trúc / nhịp', keys: ['structure_beats', 'cau_truc'] },
  { label: 'Hook', keys: ['hook'] },
  { label: 'CTA', keys: ['cta'] },
  { label: 'Nhân vật', keys: ['people', 'nhan_vat'] },
  { label: 'Tone', keys: ['tone_mood', 'tone'] },
]
function anaVal(e: CreativeVersion, keys: string[]): string | null {
  const a = e.analysis as unknown as Record<string, unknown> | undefined
  for (const k of keys) { const x = a?.[k]; if (x != null && x !== '') return k === 'duration_s' ? `${x}s` : String(x) }
  return null
}

/**
 * Danh sách video của creative dạng bảng (Andrew 07/12/2026): cột đầu là video preview, mỗi tiêu chí nội dung
 * (nhạc, chữ, cảnh, hình ảnh…) là một cột. Video gốc (ref) ở dòng đầu, chỉ đối chiếu; các bản mình tạo đánh số V1, V2, V3…
 * theo thứ tự (không dùng v_cta/shift).
 */
function VersionList({ versions, finalV, onPick }: { versions: CreativeVersion[]; finalV?: number; onPick?: (e: CreativeVersion) => void }) {
  let n = 0
  return (
    <div className="cv-wrap">
      <table className="cv-tbl vt">
        <thead><tr>
          <th>Video</th><th>Version</th><th>Thay đổi</th>
          {ANA_COLS.map((c) => <th key={c.label}>{c.label}</th>)}
          <th>Verify</th><th>Final</th>
        </tr></thead>
        <tbody>
          {versions.map((e, i) => {
            const isRef = e.v === 0 || e.version_type === 'reference' || e.form === 'reference'
            const label = isRef ? 'Video gốc' : `V${++n}`
            const src = versionPreviewSrc(e)
            return (
              <tr key={`${e.v}-${i}`}>
                <td className="vt-v">{src ? <InlinePlayer src={src} /> : <span className="note">Chưa có file</span>}</td>
                <td>
                  <b>{label}</b>
                  {e.form && !isRef ? <div><Pill tone={e.form === 'interest_cta' ? 'warn' : 'idle'}>{e.form}</Pill></div> : null}
                  {e.spec ? <div className="note">{e.spec}</div> : null}
                  <div>{e.drive_url ? <a href={e.drive_url} target="_blank" rel="noreferrer">Mở Drive</a> : null}{isRef && e.ad_library_url ? <> · <a href={e.ad_library_url} target="_blank" rel="noreferrer">Ad Library</a></> : null}</div>
                </td>
                <td>{isRef ? <span className="note">Chỉ đối chiếu, không đăng</span> : <Clamp t={mainChange(e)} n={140} />}</td>
                {ANA_COLS.map((c) => { const t = anaVal(e, c.keys); return <td key={c.label}>{t ? <Clamp t={t} n={110} /> : <span className="note">—</span>}</td> })}
                <td>{isRef ? <span className="note">—</span> : <VerifyPill e={e} />}</td>
                <td>{isRef ? <span className="note">—</span> : e.v === finalV ? <Pill tone="ok">Final ✓</Pill> : onPick ? <button type="button" className="btn" title="Chọn version này làm video Final của creative" onClick={() => onPick(e)}>Chọn làm creative OK</button> : null}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Yêu cầu của creative, ngắn gọn: dạng video, SP thay thế, chữ, quy tắc bắt buộc (lấy từ extra). */
function CreativeReqs({ v }: { v: Video }) {
  const rp = v.replacement_product
  const rpText = typeof rp === 'string' ? rp : rp ? `${rp.name ?? rp.id ?? ''}${rp.id ? ` (${rp.id})` : ''}${rp.price != null ? ` · $${rp.price}` : ''}` : null
  const tl = v.text_lines
  const rules = (v.mandatory_removals ?? []).join('; ')
  if (!v.video_type && !rpText && !tl && !rules) return null
  return (
    <dl className="ref-criteria" style={{ marginTop: 8 }}>
      {v.video_type ? <div><dt>Dạng video</dt><dd>{videoTypeLabel(v.video_type as string)}</dd></div> : null}
      {rpText ? <div><dt>SP thay thế</dt><dd>{rpText}</dd></div> : null}
      {tl?.hook ? <div><dt>Chữ · hook</dt><dd>{tl.hook}</dd></div> : null}
      {tl?.mid ? <div><dt>Chữ · giữa</dt><dd>{tl.mid}</dd></div> : null}
      {tl?.cta_interest ? <div><dt>Chữ · CTA</dt><dd>{tl.cta_interest}</dd></div> : null}
      {rules ? <div><dt>Quy tắc</dt><dd>{rules}</dd></div> : null}
    </dl>
  )
}

// Prompt thực tế đã lưu cho creative (Amin 10/12/2026): lưu vào creatives.extra.real_prompt; chưa lưu thì hiện prompt đọc từ file trong thư mục input và cho nhập/lưu.
function PromptSave({ store, v, onSave }: { store: Store; v: Video; onSave: (text: string) => Promise<void> | void }) {
  const files = usePrompts(store, v)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const saved = v.real_prompt?.trim()
  // Chưa có real_prompt thì lấy luôn prompt đang có trong database (cột prompt / kit.prompt); không có nữa mới đọc file input.
  const dbPrompt = (v.kit?.prompt ?? (v as unknown as { prompt?: string }).prompt ?? '').trim()
  const start = () => { setText(saved ?? (dbPrompt || (files?.items.length ? joinPrompts(files.items).text : ''))); setEditing(true) }
  const save = async () => { setBusy(true); try { await onSave(text.trim()); setEditing(false) } finally { setBusy(false) } }
  const copy = async () => { try { await navigator.clipboard.writeText(saved ?? '') ; setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { window.prompt('Copy prompt:', saved ?? '') } }
  if (editing) {
    return (
      <div className="ps">
        <textarea className="ps-ta" value={text} rows={14} onChange={(e) => setText(e.target.value)} placeholder="Dán prompt thực tế đã dùng để gen video này" />
        <div className="rowact"><button className="btn pri" disabled={busy} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu prompt'}</button><button className="btn" disabled={busy} onClick={() => setEditing(false)}>Hủy</button>{saved ? <button className="btn" disabled={busy} onClick={() => { if (window.confirm('Xóa prompt đã lưu?')) void (async () => { setBusy(true); try { await onSave(''); setEditing(false) } finally { setBusy(false) } })() }}>Xóa prompt</button> : null}</div>
      </div>
    )
  }
  if (saved) {
    return (
      <div className="ps">
        <pre className="ps-pre">{saved}</pre>
        <div className="note">Đã lưu{v.real_prompt_by ? ` bởi ${v.real_prompt_by}` : ''}{v.real_prompt_at ? ` · ${v.real_prompt_at}` : ''}</div>
        <div className="rowact"><button className="btn" onClick={() => void copy()}>{copied ? 'Đã copy ✓' : 'Copy prompt'}</button><button className="btn" onClick={start}>Sửa</button></div>
      </div>
    )
  }
  if (dbPrompt) {
    return (
      <div className="ps">
        <pre className="ps-pre">{dbPrompt}</pre>
        <div className="note">Lấy từ database (chưa xác nhận là prompt thực tế đã gen). Đúng thì bấm Xác nhận & lưu.</div>
        <div className="rowact"><button className="btn pri" disabled={busy} onClick={() => void (async () => { setBusy(true); try { await onSave(dbPrompt) } finally { setBusy(false) } })()}>{busy ? 'Đang lưu…' : 'Xác nhận & lưu'}</button><button className="btn" onClick={start}>Sửa</button></div>
      </div>
    )
  }
  return (
    <div className="ps">
      <div className="note ps-missing">Chưa có prompt. Cần bổ sung{files?.items.length ? ' (có file prompt trong thư mục input, bấm để nạp rồi lưu)' : ''}.</div>
      <div className="rowact"><button className="btn pri" onClick={start}>{files?.items.length ? 'Nạp từ file & lưu' : 'Nhập & lưu prompt'}</button></div>
    </div>
  )
}

// Chi tiết đầy đủ hiện trong popup (bấm ID / icon ⤢).
function DetailBody({ store, v, g, onEdit, onRemove, onPickFinal, onSavePrompt }: { store: Store; v: Video; g?: CreativeGroup; onEdit: () => void; onRemove: () => void; onPickFinal: (e: CreativeVersion) => void; onSavePrompt: (text: string) => Promise<void> | void }) {
  const versions = enrichVersions(v)
  const videoCount = versions.length ? versions.length : (v.media ? mediaList(v.media).length : 0)
  const fin = v.final_version !== undefined ? versions.find((e) => e.v === v.final_version) : undefined
  const finSrc = fin ? versionPreviewSrc(fin) : undefined
  return (
        <div className="vl-dgrid">
          {fin ? <section className="wide"><h4>Video Final <Pill tone="ok">Final ✓</Pill></h4>
            {finSrc ? <InlinePlayer src={finSrc} /> : <span className="note">Version Final chưa có file</span>}
            <div className="note">Version {fin.v} · Amin chọn{v.final_at ? ` ngày ${v.final_at}` : ''}</div>
          </section> : null}
          <section className="wide"><h4>Danh sách video ({videoCount})</h4>
            {versions.length ? <VersionList versions={versions} finalV={v.final_version} onPick={onPickFinal} /> : <div className="vl-media">{v.media ? mediaList(v.media).map((m) => <Media key={m} src={m} />) : <span className="note">Chưa có</span>}</div>}
          </section>
          <section className="wide cd-info"><h4>Thông tin</h4>
            <dl className="cd-dl">
              <div><dt>Type</dt><dd>{(() => { const ty = typeOf(v); return ty.t === 'sales' ? <Pill tone="ty-sales">Sales{ty.derived ? '*' : ''}</Pill> : <Pill tone="ty-social">Social{ty.derived ? '*' : ''}</Pill> })()}</dd></div>
              <div><dt>Approval</dt><dd>{(v.draft ?? !v.media) ? <Pill tone="warn">Draft</Pill> : <Pill tone="ok">Approved</Pill>}{v.approved_by ? <span className="note"> {v.approved_by}{v.approved_at ? ` · ${v.approved_at}` : ''}</span> : null}</dd></div>
              <div><dt>Angle</dt><dd>{v.angle || '—'}</dd></div>
              <div><dt>Hook</dt><dd>{v.hook || '—'}</dd></div>
              <div><dt>Variant</dt><dd>{v.variant_change || 'No change'}</dd></div>
              <div><dt>Cập nhật</dt><dd>{v.last_updated ?? '—'}</dd></div>
            </dl>
          </section>
          {g && (g.history.length || v.archive?.length) ? <section className="wide"><h4>Lịch sử phiên bản</h4><VersionHistory store={store} g={g} open /></section> : null}
          <section className="wide"><h4>Video reference</h4><CreativeVideoRef v={v} /></section>
          <section className="wide"><h4>Prompt</h4><PromptSave store={store} v={v} onSave={onSavePrompt} /></section>
          <section className="wide"><h4>Social</h4><SocialCell store={store} v={v} /></section>
          <section className="vl-dact"><button className="link" onClick={onEdit}>Sửa</button><button className="link bad" onClick={onRemove}>Xóa</button></section>
        </div>
  )
}
