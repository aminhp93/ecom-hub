import { useEffect, useMemo, useRef, useState } from 'react'
import type { Store, StoreProduct, Video } from '../data/types'
import { Modal } from './Modal'
import { refLabel, fetchVideoRefs, matchRefToProduct, sortRefsByFit, type FitMatch, type VideoRef } from '../data/videoRefs'
import { drivePreviewUrl } from '../data/savedVideos'

/** Tài liệu quy trình V2 theo từng store (file trên Drive docs/quy-trinh-gen-video/). */
const PROCESS_DOC: Record<string, string> = {
  WW: 'QUY-TRINH-WHISKERWALL-V2.md',
  GC: 'QUY-TRINH-GRACECANVAS-V2.md',
  HB: 'QUY-TRINH-HEARTBOND-V2.md',
  AQ: 'QUY-TRINH-AQUANEST-V2.md',
}

/** Số creative tiếp theo: max số hiện có (kể cả archive) + 1. */
function nextCreativeNo(store: Store): number {
  let max = 0
  for (const v of [...(store.creative ?? []), ...(store.creativeArchive ?? [])]) {
    const m = v.id.match(/-C(\d+)$/) ?? v.id.match(/-(\d+)-\d+$/)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return max + 1
}

/** Mã store (WW/AQ/HB/GC): lấy từ tiền tố id sản phẩm (vd WW-P02), fallback từ id creative. */
function storeCode(store: Store): string {
  const p = (store.products ?? [])[0]?.real_id ?? (store.products ?? [])[0]?.id
  if (p) { const m = p.match(/^([A-Z]{2})-/); if (m) return m[1] }
  const c = [...(store.creative ?? []), ...(store.creativeArchive ?? [])][0]?.id
  if (c) { const m = c.match(/^([A-Z]{2})-(?:C\d+|\d+-\d+)$/); if (m) return m[1] }
  return ''
}

const MATCH_LABEL = { strong: 'Khớp mạnh', good: 'Khớp tốt', none: 'Không khớp' } as const

/** Đường dẫn media trong Working → URL phục vụ bởi Hub (`/media/...`); link http giữ nguyên. */
const mediaUrl = (src: string) => /^https?:/.test(src) ? src : `/media/${src.split('/').map(encodeURIComponent).join('/')}`
const prodSku = (p: StoreProduct) => p.real_id ?? p.id
const prodThumb = (p: StoreProduct): string | undefined => {
  const im = p.images.find((i) => i.role === 'main') ?? p.images[0]
  return im?.path ? mediaUrl(im.path) : undefined
}
const refThumbSrc = (r: VideoRef): string | undefined => r.path_rel ? mediaUrl(r.path_rel) : r.drive_file_id ? drivePreviewUrl(r.drive_file_id) : undefined

/** Video chỉ nạp khi cuộn tới (danh sách ref dài), hiện khung hình giây 0,5 làm thumbnail. */
function LazyThumb({ src }: { src?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!ref.current || !src) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect() } }, { rootMargin: '100px' })
    io.observe(ref.current); return () => io.disconnect()
  }, [src])
  const drive = !!src && src.includes('drive.google.com')
  return (
    <span ref={ref} className="cc-vth">
      {src && !drive ? (on ? <video src={`${src}#t=0.5`} muted playsInline preload="metadata" /> : null) : <span className="note" style={{ fontSize: 10 }}>{drive ? 'Drive' : 'No file'}</span>}
    </span>
  )
}

/** Dropdown dạng danh sách có thumbnail (thay <select>): nút hiện mục đang chọn, bấm mở danh sách, chọn là đóng. */
function ThumbPicker<T>({ items, value, getId, row, onChange, placeholder }: { items: T[]; value: string; getId: (x: T) => string; row: (x: T) => React.ReactNode; onChange: (id: string) => void; placeholder: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', off); return () => document.removeEventListener('mousedown', off)
  }, [])
  const cur = items.find((x) => getId(x) === value)
  return (
    <div className="cc-pick" ref={box}>
      <button type="button" className="cc-pbtn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>
        {cur ? row(cur) : <span className="note">{placeholder}</span>}<span aria-hidden>▾</span>
      </button>
      {open && (
        <ul className="cc-plist" role="listbox">
          {items.map((x) => (
            <li key={getId(x)} role="option" aria-selected={getId(x) === value} onClick={() => { onChange(getId(x)); setOpen(false) }}>{row(x)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

interface Props {
  store: Store
  onSave: (v: Video) => void
  onClose: () => void
}

/**
 * Form tạo Creative Draft theo quy trình V2 (Amin 07/12/2026), đặt trong page Creative.
 * Cả 3 bước hiện cùng lúc trên một màn hình (như form Create creative cũ):
 * 1) chọn sản phẩm (kèm số ref khớp + thumbnail), 2) chọn video reference (đã lọc theo fit tag, kèm thumbnail/preview),
 * 3) chọn cách thay thế + loại video. Lưu thành Draft, chưa gen video.
 */
export function CreateCreativeForm({ store, onSave, onClose }: Props) {
  const [productId, setProductId] = useState('')
  const [refId, setRefId] = useState('')
  const [showAllRefs, setShowAllRefs] = useState(false)
  const [flowMode, setFlowMode] = useState<'social' | 'sales'>('social')
  const [changeProduct, setChangeProduct] = useState(true)
  const [changeText, setChangeText] = useState(true)
  const [changeCharacter, setChangeCharacter] = useState(true)
  const [refs, setRefs] = useState<VideoRef[]>([])
  const [refsLoading, setRefsLoading] = useState(true)
  const [refsError, setRefsError] = useState('')
  const [saveError, setSaveError] = useState('')

  const products = store.products ?? []
  const product = products.find((p) => prodSku(p) === productId) ?? null
  const code = useMemo(() => storeCode(store), [store])
  const processDoc = PROCESS_DOC[code] ?? 'QUY-TRINH-TAM-THOI-V2.md'

  useEffect(() => {
    let alive = true
    fetchVideoRefs()
      .then((all) => { if (alive) setRefs(all.filter((r) => r.store_id === code)) })
      .catch((e) => { if (alive) setRefsError(e instanceof Error ? e.message : String(e)) })
      .finally(() => { if (alive) setRefsLoading(false) })
    return () => { alive = false }
  }, [code])

  // Ref đã lọc + xếp hạng theo fit tag của sản phẩm đã chọn (V2 §4.8).
  // SP chưa gắn fit tag thì hiện tất cả ref (không có gì để lọc).
  const ranked = useMemo(() => {
    if (!product) return []
    const fit = product.fit ?? null
    const list = sortRefsByFit(refs, fit)
    if (!fit || showAllRefs) return list
    // Mặc định: chỉ hiện ref khớp (mạnh/tốt). Ref cấu trúc và ref không khớp bị ẩn.
    return list.filter((x) => x.match !== 'none')
  }, [refs, product, showAllRefs])
  // Số ref khớp (mạnh + tốt) cho từng sản phẩm — hiện ở bước 1 để biết SP nào có ref để chọn.
  const refCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of products) {
      const fit = p.fit ?? null
      if (!fit) { m.set(prodSku(p), -1); continue }
      let n = 0
      for (const r of refs) { if (matchRefToProduct(r, fit) !== 'none') n++ }
      m.set(prodSku(p), n)
    }
    return m
  }, [products, refs])
  const ref = refs.find((r) => r.id === refId) ?? null
  const refPrev = ref ? (ref.path_rel ? mediaUrl(ref.path_rel) : ref.drive_file_id ? drivePreviewUrl(ref.drive_file_id) : undefined) : undefined

  const prodRow = (p: StoreProduct) => {
    const c = refCounts.get(prodSku(p))
    const countText = refsLoading ? '…' : c === -1 ? 'chưa gắn fit tag' : `${c} ref`
    return (
      <span className="cc-prow">
        {prodThumb(p) ? <img referrerPolicy="no-referrer" className="cc-pimg" src={prodThumb(p)} alt="" loading="lazy" /> : <span className="cc-pimg" />}
        <span><b>{prodSku(p)}</b><br />{p.name}<span className="note"> · ${p.price_sell_usd} · {countText}</span></span>
      </span>
    )
  }
  const refRow = (x: { ref: VideoRef; match: FitMatch }) => {
    const r = x.ref
    return (
      <span className="cc-prow">
        <LazyThumb src={refThumbSrc(r)} />
        <span>
          <b>VR-{r.ref_no}</b> · {r.creator ?? r.product_name ?? '—'}{r.duration_s ? <span className="note"> · {r.duration_s}s</span> : null} · [{MATCH_LABEL[x.match]}]
          <br /><span className="note">{r.product_name ?? '—'}</span>
        </span>
      </span>
    )
  }

  const create = () => {
    if (!product || !ref) return
    try {
      const no = nextCreativeNo(store)
      const id = `${store.id}-${no}-01`
      const today = new Date().toISOString().slice(0, 10)
      const title = `${product.name} · ref ${refLabel(ref)}${ref.creator ? ` (${ref.creator})` : ''}`
      const v: Video = {
        id,
        title,
        status: 'Chưa qua cổng',
        gate: 'C',
        draft: true,
        video_type: flowMode,
        audio_source: 'original_ref',
        last_updated: today,
        agent: 'Muse',
        gates: { A: 'Chưa review', C: 'Chưa review', B: 'Chưa review' },
        reference_id: ref.id,
        ref_drive_url: ref.drive_url ?? undefined,
        ref_label: `${refLabel(ref)}${ref.creator ? ` · ${ref.creator}` : ''}${ref.product_name ? ` · ${ref.product_name}` : ''}`,
        ref_path_rel: ref.path_rel ?? undefined,
        replacement_product: { id: prodSku(product), name: product.name, price: product.price_sell_usd },
        create_config: { change_product: changeProduct, change_text: changeText, change_character: changeCharacter, process_doc: processDoc },
        kit: {
          tool: 'Muse (muse.ai)',
          config: `V2 · ${processDoc} · đổi: ${[changeProduct && 'sản phẩm', changeText && 'chữ', changeCharacter && 'nhân vật'].filter(Boolean).join(', ') || 'không đổi'} · ${flowMode === 'social' ? 'social (không CTA)' : 'sales (CTA cuối)'} · audio gốc của ref`,
          fields: { product: prodSku(product), audio: 'Bật' },
          referenceVideo: ref.path_rel ? [ref.path_rel] : [],
          product: (product.images ?? []).map((im) => im.path).filter(Boolean),
        },
      }
      onSave(v)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <Modal title="Tạo creative mới (quy trình V2)" onClose={onClose} wide>
      <section className="cc-step">
        <h3>1 · Sản phẩm</h3>
        {products.length === 0 ? <p className="note">Store này chưa có sản phẩm.</p> : (
          <>
            <ThumbPicker items={products} value={productId} getId={prodSku} row={prodRow} onChange={(id) => { setProductId(id); setRefId('') }} placeholder="— Chọn sản phẩm —" />
            {product && prodThumb(product) && (
              <div className="cc-refcard">
                <img referrerPolicy="no-referrer" loading="lazy" src={prodThumb(product)} alt={product.name} style={{ width: 160, height: 160, objectFit: 'cover', borderRadius: 6 }} />
                <div>
                  <div><b>{prodSku(product)}</b> · {product.name}</div>
                  <div className="note">${product.price_sell_usd}{(() => { const c = refCounts.get(prodSku(product)); return c === undefined || c === -1 ? '' : ` · ${c} ref khớp` })()}</div>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <section className="cc-step">
        <h3>2 · Video reference</h3>
        {refsLoading ? <p className="note">Đang tải danh sách reference…</p> : refsError ? <p className="note">Không tải được reference: {refsError}</p> : (
          <>
            <ThumbPicker items={ranked} value={refId} getId={(x) => x.ref.id} row={refRow} onChange={setRefId} placeholder={`— Chọn video reference (${ranked.length}) —`} />
            <label className="note" style={{ display: 'block', margin: '6px 0' }}>
              <input type="checkbox" checked={showAllRefs} onChange={(e) => setShowAllRefs(e.target.checked)} /> Hiện tất cả ref (kể cả ref không khớp / chưa gắn tag)
            </label>
            {ref && (
              <div className="cc-refcard">
                {refPrev ? (/^https?:/.test(refPrev) && refPrev.includes('drive.google.com') ? <iframe title="Reference" className="cc-refv" src={refPrev} allow="autoplay; encrypted-media" allowFullScreen /> : <video className="cc-refv" src={`${refPrev}#t=0.1`} controls playsInline preload="metadata" />) : <span className="note">Chưa có file</span>}
                <div>
                  <div><b>{refLabel(ref)}</b> · {ref.creator ?? '—'}{ref.duration_s ? ` · ${ref.duration_s}s` : ''}</div>
                  <div className="note">{ref.product_name ?? '—'}</div>
                  <div>{ref.drive_url ? <a href={ref.drive_url} target="_blank" rel="noreferrer">Mở Drive</a> : null}{ref.url ? <> · <a href={ref.url} target="_blank" rel="noreferrer">Link gốc</a></> : null}</div>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <section className="cc-step">
        <h3>3 · Loại video + cách thay thế</h3>
        <label className="note" style={{ display: 'block' }}>
          <input type="radio" name="flowmode" checked={flowMode === 'social'} onChange={() => setFlowMode('social')} /> Social — không CTA, đăng được ngay
        </label>
        <label className="note" style={{ display: 'block' }}>
          <input type="radio" name="flowmode" checked={flowMode === 'sales'} onChange={() => setFlowMode('sales')} /> Sales — có CTA ở cuối video
        </label>
        <label className="note" style={{ display: 'block', marginTop: 6 }}>
          <input type="checkbox" checked={changeProduct} onChange={(e) => setChangeProduct(e.target.checked)} /> Đổi sản phẩm / artwork thành {product?.name ?? ''}
        </label>
        <label className="note" style={{ display: 'block' }}>
          <input type="checkbox" checked={changeText} onChange={(e) => setChangeText(e.target.checked)} /> Đổi chữ theo sản phẩm + khách hàng
        </label>
        <label className="note" style={{ display: 'block' }}>
          <input type="checkbox" checked={changeCharacter} onChange={(e) => setChangeCharacter(e.target.checked)} /> Đổi nhân vật (cùng vai + hành động)
        </label>
      </section>

      {saveError && <p className="note">Lỗi khi tạo Draft: {saveError}</p>}
      <div className="rowact">
        <button className="btn pri" disabled={!product || !ref} onClick={create}>Tạo Draft</button>
        <button className="btn" onClick={onClose}>Hủy</button>
        {!product || !ref ? <span className="note">Cần chọn {!product ? 'sản phẩm' : ''}{!product && !ref ? ' và ' : ''}{!ref ? 'video reference' : ''} mới tạo được Draft.</span> : null}
      </div>
    </Modal>
  )
}
