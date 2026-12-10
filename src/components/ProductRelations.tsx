import { useEffect, useState } from 'react'
import { Modal } from './Modal'

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/**
 * Quan hệ sản phẩm – creative – video ref (KAN-165 → KAN-178).
 * Số đếm và danh sách do các view JSON `api_product_v1` / `api_creative_v1` / `api_video_ref_v1` tính (một nguồn); bấm ô đếm chuyển sang tab Creative
 * đã lọc theo Product ID (cùng bảng Creative, không có modal riêng).
 */
export interface ProductRel { creatives: number; refs: number; usedRefs: number; unusedRefs: number }
export type RelMap = Record<string, ProductRel>

/** KAN-178: số đếm lấy từ view JSON `api_product_v1` (doc.relations.counts). */
interface VRow { product_id: string; counts: { creatives: number; references: number; references_unused: number } }

/** null = đang tải; {} = lỗi đọc. Key = products.id (vd AQ-P01). */
export function useProductRelations(): RelMap | null {
  const [m, setM] = useState<RelMap | null>(null)
  useEffect(() => {
    let live = true
    if (!URL_ || !KEY_) { setM({}); return }
    fetch(`${URL_}/rest/v1/api_product_v1?select=product_id:id,counts:doc->relations->counts&limit=1000`, { headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}` } })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<VRow[]> })
      .then((rows) => live && setM(Object.fromEntries(rows.map((x) => [x.product_id, { creatives: x.counts.creatives, refs: x.counts.references, usedRefs: x.counts.references - x.counts.references_unused, unusedRefs: x.counts.references_unused }]))))
      .catch(() => live && setM({}))
    return () => { live = false }
  }, [])
  return m
}

const EMPTY: ProductRel = { creatives: 0, refs: 0, usedRefs: 0, unusedRefs: 0 }
export const relOf = (m: RelMap | null, pid: string | null | undefined): ProductRel | null =>
  m === null ? null : (pid ? m[pid] ?? EMPTY : EMPTY)

/** Ô đếm trong bảng sản phẩm: "3 creative · 5 ref (2 chưa dùng)"; bấm mở popup creative + ref. */
export function RelationCell({ rel, onOpen }: { rel: ProductRel | null; onOpen: () => void }) {
  if (rel === null) return <span className="note">…</span>
  if (!rel.creatives && !rel.refs) return <span className="note">0 · 0</span>
  return (
    <button type="button" className="btn" style={{ padding: '2px 8px', whiteSpace: 'nowrap' }} onClick={onOpen}
      title="Xem creative và video reference của sản phẩm này">
      {rel.creatives} creative · {rel.refs} ref{rel.unusedRefs ? ` (${rel.unusedRefs} chưa dùng)` : ''}
    </button>
  )
}

// ---- Popup (Amin 10/12/2026): UI giống tab Creative nhưng chỉ của sản phẩm đang chọn + list video reference đã dùng ----
import { CreativeBoard, Thumb, creativeThumbList, creativeDriveFallback } from './CreativeBoard'
import { RefDetailLoader } from './RefDetailLoader'
import { openCreativePopup, uiCreativeId } from '../creativeNav'
import type { Store } from '../data/types'
interface PR { id: string; ref_no: number | null; drive_file_id: string | null; path_rel: string | null }
interface PU { ref_id: string; creative_id: string }
const sb = async <T,>(path: string): Promise<T[]> => {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: KEY_ ?? '', Authorization: `Bearer ${KEY_ ?? ''}` } })
  if (!r.ok) throw new Error(`${r.status}`)
  return (await r.json()) as T[]
}
import { refLabel } from '../data/videoRefs'

export function RelationPopup({ pid, name, store, onChange, onClose }: { pid: string; name: string; store: Store; onChange: (s: Store) => void | Promise<void>; onClose: () => void }) {
  const [d, setD] = useState<{ refs: PR[]; uses: PU[] } | null | 'err'>(null)
  const [refOpen, setRefOpen] = useState<string | null>(null)
  const [tab, setTab] = useState<'cre' | 'ref'>('cre')
  useEffect(() => {
    let live = true
    ;(async () => {
      // KAN-178: đọc 3 view JSON v1 (api_product_v1 → api_creative_v1 → api_video_ref_v1)
      const prod = await sb<{ creatives: Array<{ id: string }> }>(`api_product_v1?select=creatives:doc->relations->creatives&id=eq.${encodeURIComponent(pid)}`)
      const cids = (prod[0]?.creatives ?? []).map((c) => `"${c.id}"`).join(',')
      const cre = cids ? await sb<{ id: string; flags: { active: boolean }; refs: Array<{ id: string }> }>(`api_creative_v1?select=id,flags:doc->flags,refs:doc->relations->references&id=in.(${cids})`) : []
      const refIds = [...new Set(cre.filter((c) => c.flags.active).flatMap((c) => c.refs.map((r) => r.id)))].map((x) => `"${x}"`).join(',')
      const vr = refIds ? await sb<{ id: string; aliases: { ref_no: number | null }; file: { drive_file_id: string | null; path_rel: string | null }; creatives: Array<{ id: string }> }>(`api_video_ref_v1?select=id,aliases:doc->aliases,file:doc->file,creatives:doc->relations->creatives&id=in.(${refIds})`) : []
      const refs: PR[] = vr.map((r) => ({ id: r.id, ref_no: r.aliases.ref_no, drive_file_id: r.file.drive_file_id, path_rel: r.file.path_rel })).sort((a, b) => (a.ref_no ?? 0) - (b.ref_no ?? 0))
      // đếm trên TẤT CẢ creative đã dùng từng ref (kể cả sản phẩm/store khác)
      const uses: PU[] = vr.flatMap((r) => r.creatives.map((c) => ({ ref_id: r.id, creative_id: c.id })))
      if (live) setD({ refs, uses })
    })().catch(() => live && setD('err'))
    return () => { live = false }
  }, [pid])
  return (
    <Modal title={`${pid}. ${name} — creative & video reference đã dùng`} onClose={onClose} wide>
      <div className="stack">
        <div className="tabs" role="tablist">
          <button className="tab" role="tab" aria-selected={tab === 'cre'} onClick={() => setTab('cre')}>Creative</button>
          <button className="tab" role="tab" aria-selected={tab === 'ref'} onClick={() => setTab('ref')}>Video reference đã dùng{d && d !== 'err' ? ` (${d.refs.length})` : ''}</button>
        </div>
        <div style={{ display: tab === 'cre' ? 'block' : 'none' }}><CreativeBoard store={store} onChange={onChange} fixedProduct={pid} /></div>
        {tab === 'ref' && <div>
        {d === null ? <p className="note">Đang tải…</p> : d === 'err' ? <p className="note">Không đọc được dữ liệu.</p> : d.refs.length ? (
          <div className="sr-tw"><table className="sr-table">
            <thead><tr><th>Video reference</th><th>Creative đã dùng</th></tr></thead>
            <tbody>{d.refs.map((r) => { const ids = d.uses.filter((u) => u.ref_id === r.id).map((u) => u.creative_id); const src = r.path_rel ?? (r.drive_file_id ? `https://drive.google.com/file/d/${r.drive_file_id}/preview` : ''); return (
              <tr key={r.id}>
                <td><div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>{src ? <Thumb list={[src]} /> : <span className="note">Chưa có</span>}<button type="button" className="link" style={{ padding: 0, font: 'inherit', fontWeight: 700 }} title="Xem chi tiết video reference" onClick={() => setRefOpen(r.id)}>{refLabel(r)}</button></div></td>
                <td><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}><b>{ids.length}</b>{ids.map((cid) => { const uid = uiCreativeId(cid); const cv = store.creative.find((x) => x.id === uid); const tl = cv ? creativeThumbList(cv) : []; return (
                  <div key={cid} style={{ textAlign: 'center' }}>{tl.length ? <Thumb list={tl} fallback={cv ? creativeDriveFallback(cv) : undefined} /> : <span className="note">Chưa có</span>}<div><button type="button" className="link" style={{ padding: 0, font: 'inherit', fontSize: 11 }} title="Xem chi tiết creative" onClick={() => openCreativePopup(uid)}>{cid}</button></div></div>) })}</div></td>
              </tr>
            ) })}</tbody>
          </table></div>
        ) : <p className="note">Chưa có video reference nào được creative của sản phẩm này dùng.</p>}
        </div>}
        {refOpen && <RefDetailLoader refId={refOpen} store={store} onClose={() => setRefOpen(null)} />}
        <div className="rowact"><button className="btn" onClick={onClose}>Đóng</button></div>
      </div>
    </Modal>
  )
}
