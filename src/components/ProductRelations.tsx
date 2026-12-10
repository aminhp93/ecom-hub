import { useEffect, useState } from 'react'
import { Modal } from './Modal'

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/**
 * Quan hệ sản phẩm – creative – video ref (KAN-165, Andrew 10/12/2026).
 * View v_product_creative_ref chưa được tạo trên Supabase (kiểm 10/12: 404 PGRST205)
 * nên đọc trực tiếp 3 bảng creatives + video_refs + video_ref_uses (chỉ đọc) và
 * tính quan hệ phía client. Không ghi DB; quan hệ ứng viên chờ Amin duyệt không hiện ở đây.
 */
export interface RelCreative { id: string; title: string | null; status: string | null; draft: boolean | null; refIds: string[] }
export interface RelRef {
  id: string; ref_no: number | null; creator: string | null; platform: string | null
  url: string | null; views: number | null
  /** true = video_refs.product_id trỏ thẳng SP này; false = chỉ liên quan qua creative đã dùng ref */
  attached: boolean
  usedBy: string[]
}
export interface ProductRel { creatives: RelCreative[]; refs: RelRef[]; usedRefs: number; unusedRefs: number }
export type RelMap = Record<string, ProductRel>

interface CRow { id: string; title: string | null; product_id: string | null; status: string | null; draft: boolean | null; is_active: boolean | null }
interface VRow { id: string; ref_no: number | null; product_id: string | null; creator: string | null; platform: string | null; url: string | null; views: number | null; used_creative_id: string | null }
interface URow { ref_id: string; creative_id: string }

async function get<T>(path: string): Promise<T[]> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY')
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}` } })
  if (!r.ok) throw new Error(`Supabase ${path.split('?')[0]}: ${r.status}`)
  return (await r.json()) as T[]
}
/** PostgREST trả tối đa 1000 dòng/lần — video_refs đã >2.300 dòng nên phải phân trang. */
async function getAll<T>(path: string): Promise<T[]> {
  const out: T[] = []
  for (let off = 0; ; off += 1000) {
    const page = await get<T>(`${path}&limit=1000&offset=${off}`)
    out.push(...page)
    if (page.length < 1000) return out
  }
}

export function buildRelations(creatives: CRow[], refs: VRow[], uses: URow[]): RelMap {
  const usesByCreative = new Map<string, string[]>()
  const usesByRef = new Map<string, string[]>()
  for (const u of uses) {
    const a = usesByCreative.get(u.creative_id) ?? []; a.push(u.ref_id); usesByCreative.set(u.creative_id, a)
    const b = usesByRef.get(u.ref_id) ?? []; b.push(u.creative_id); usesByRef.set(u.ref_id, b)
  }
  const refById = new Map(refs.map((r) => [r.id, r]))
  const usedByOf = (r: VRow): string[] => {
    const u = usesByRef.get(r.id) ?? []
    return r.used_creative_id && !u.includes(r.used_creative_id) ? [...u, r.used_creative_id] : u
  }
  const map: RelMap = {}
  const of = (pid: string): ProductRel => (map[pid] ??= { creatives: [], refs: [], usedRefs: 0, unusedRefs: 0 })
  const seen = new Map<string, Set<string>>()
  const addRef = (pid: string, r: VRow, attached: boolean) => {
    const s = seen.get(pid) ?? new Set<string>(); seen.set(pid, s)
    if (s.has(r.id)) {
      if (attached) { const ex = of(pid).refs.find((x) => x.id === r.id); if (ex) ex.attached = true }
      return
    }
    s.add(r.id)
    of(pid).refs.push({ id: r.id, ref_no: r.ref_no, creator: r.creator, platform: r.platform, url: r.url, views: r.views, attached, usedBy: usedByOf(r) })
  }
  for (const r of refs) if (r.product_id) addRef(r.product_id, r, true)
  for (const c of creatives) {
    if (!c.product_id || c.is_active === false) continue
    const refIds = usesByCreative.get(c.id) ?? []
    of(c.product_id).creatives.push({ id: c.id, title: c.title, status: c.status, draft: c.draft, refIds })
    for (const rid of refIds) { const r = refById.get(rid); if (r) addRef(c.product_id, r, false) }
  }
  for (const rel of Object.values(map)) {
    rel.creatives.sort((a, b) => a.id.localeCompare(b.id))
    rel.refs.sort((a, b) => (a.ref_no ?? 0) - (b.ref_no ?? 0))
    rel.usedRefs = rel.refs.filter((r) => r.usedBy.length > 0).length
    rel.unusedRefs = rel.refs.length - rel.usedRefs
  }
  return map
}

/** null = đang tải; {} = lỗi đọc (ô hiện "—"). Key = products.id (vd AQ-P01). */
export function useProductRelations(): RelMap | null {
  const [m, setM] = useState<RelMap | null>(null)
  useEffect(() => {
    let live = true
    Promise.all([
      getAll<CRow>('creatives?select=id,title,product_id,status,draft,is_active&order=id'),
      getAll<VRow>('video_refs?select=id,ref_no,product_id,creator,platform,url,views,used_creative_id&order=ref_no'),
      getAll<URow>('video_ref_uses?select=ref_id,creative_id&order=id'),
    ]).then(([c, v, u]) => live && setM(buildRelations(c, v, u))).catch(() => live && setM({}))
    return () => { live = false }
  }, [])
  return m
}

const EMPTY: ProductRel = { creatives: [], refs: [], usedRefs: 0, unusedRefs: 0 }
export const relOf = (m: RelMap | null, pid: string | null | undefined): ProductRel | null =>
  m === null ? null : (pid ? m[pid] ?? EMPTY : EMPTY)

/** Ô đếm trong bảng sản phẩm: "3 creative · 5 ref (2 chưa dùng)", bấm mở chi tiết. */
export function RelationCell({ rel, onOpen }: { rel: ProductRel | null; onOpen: () => void }) {
  if (rel === null) return <span className="note">…</span>
  if (!rel.creatives.length && !rel.refs.length) return <span className="note">0 · 0</span>
  return (
    <button type="button" className="btn" style={{ padding: '2px 8px', whiteSpace: 'nowrap' }} onClick={onOpen}
      title="Xem creative và video ref của sản phẩm này">
      {rel.creatives.length} creative · {rel.refs.length} ref{rel.unusedRefs ? ` (${rel.unusedRefs} chưa dùng)` : ''}
    </button>
  )
}

const refLabel = (r: RelRef) => (r.ref_no != null ? `VR-${r.ref_no}` : r.id)

/** Popup chi tiết quan hệ của một SP: creative nào dùng ref nào, ref nào chưa dùng. */
export function RelationDetail({ pid, name, rel, onClose }: { pid: string; name: string; rel: ProductRel | null; onClose: () => void }) {
  const r = rel ?? EMPTY
  const byId = new Map(r.refs.map((x) => [x.id, x]))
  return (
    <Modal title={`${pid}. ${name} — creative & video ref`} onClose={onClose} wide>
      <div className="stack">
        <p className="note" style={{ margin: 0 }}>
          {rel === null ? 'Đang tải quan hệ…' : <><b>{r.creatives.length}</b> creative đã làm · <b>{r.refs.length}</b> video ref liên quan ({r.usedRefs} đã dùng, {r.unusedRefs} chưa dùng). Nguồn: creatives.product_id, video_refs.product_id, video_ref_uses.</>}
        </p>
        <h4 style={{ margin: '4px 0' }}>Creative ({r.creatives.length})</h4>
        {r.creatives.length ? (
          <div className="sr-tw"><table className="sr-table">
            <thead><tr><th>ID</th><th>Tiêu đề</th><th>Trạng thái</th><th>Ref đã dùng</th></tr></thead>
            <tbody>{r.creatives.map((c) => (
              <tr key={c.id}>
                <td><code><b>{c.id}</b></code></td>
                <td style={{ whiteSpace: 'normal', minWidth: 260 }}>{c.title ?? '—'}</td>
                <td>{c.draft ? 'Draft' : c.status ?? '—'}</td>
                <td>{c.refIds.length ? c.refIds.map((id) => { const x = byId.get(id); return x ? refLabel(x) : id }).join(', ') : <span className="note">Chưa ghi ref</span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <p className="note">Chưa có creative nào gắn sản phẩm này.</p>}
        <h4 style={{ margin: '4px 0' }}>Video ref ({r.refs.length})</h4>
        {r.refs.length ? (
          <div className="sr-tw"><table className="sr-table">
            <thead><tr><th>Ref</th><th>Creator</th><th>Nền tảng</th><th>Views</th><th>Gắn SP</th><th>Đã dùng?</th><th>Link</th></tr></thead>
            <tbody>{r.refs.map((x) => (
              <tr key={x.id}>
                <td><code><b>{refLabel(x)}</b></code></td>
                <td>{x.creator ?? '—'}</td>
                <td>{x.platform ?? '—'}</td>
                <td>{x.views == null ? '—' : Number(x.views).toLocaleString('vi-VN')}</td>
                <td>{x.attached ? 'Trực tiếp' : <span className="note">Qua creative</span>}</td>
                <td>{x.usedBy.length ? <span className="pill ok">Đã dùng: {x.usedBy.join(', ')}</span> : <span className="pill idle">Chưa dùng</span>}</td>
                <td>{x.url ? <a href={x.url} target="_blank" rel="noreferrer">Mở ↗</a> : '—'}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <p className="note">Chưa có video ref nào gắn sản phẩm này.</p>}
        <div className="rowact"><button className="btn" onClick={onClose}>Đóng</button></div>
      </div>
    </Modal>
  )
}
