import { useEffect, useMemo, useState } from 'react'
import type { Store, Video } from '../data/types'
import { Modal } from './Modal'
import { Field } from './ui'
import { fetchVideoRefs, matchRefToProduct, sortRefsByFit, type VideoRef } from '../data/videoRefs'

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
    const m = v.id.match(/-(\d+)-\d+$/)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return max + 1
}

/** Mã store (WW/AQ/HB/GC): lấy từ tiền tố id sản phẩm (vd WW-P02), fallback từ id creative. */
function storeCode(store: Store): string {
  const p = (store.products ?? [])[0]?.real_id ?? (store.products ?? [])[0]?.id
  if (p) { const m = p.match(/^([A-Z]{2})-/); if (m) return m[1] }
  const c = [...(store.creative ?? []), ...(store.creativeArchive ?? [])][0]?.id
  if (c) { const m = c.match(/^([A-Z]{2})-\d+-\d+$/); if (m) return m[1] }
  return ''
}

const MATCH_LABEL = { strong: 'Khớp mạnh', good: 'Khớp tốt', none: 'Không khớp' } as const

interface Props {
  store: Store
  onSave: (v: Video) => void
  onClose: () => void
}

/**
 * Form tạo Creative Draft theo quy trình V2 (Amin 07/12/2026), đặt trong page Creative.
 * Bước 1: chọn sản phẩm trước. Bước 2: chọn video reference (dropdown đã lọc theo fit tag của sản phẩm).
 * Bước 3: chọn cách thay thế (3 nhóm) + loại video (social/sales). Lưu thành Draft, chưa gen video.
 */
export function CreateCreativeForm({ store, onSave, onClose }: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1)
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
  const product = products.find((p) => (p.real_id ?? p.id) === productId) ?? null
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
  const ranked = useMemo(() => {
    if (!product) return []
    const fit = product.fit ?? null
    const list = sortRefsByFit(refs, fit)
    if (showAllRefs) return list
    // Mặc định: chỉ hiện ref khớp (mạnh/tốt). Ref cấu trúc và ref không khớp bị ẩn.
    return list.filter((x) => x.match !== 'none')
  }, [refs, product, showAllRefs])
  const untagged = useMemo(() => refs.filter((r) => !r.extra || !(r.extra as Record<string, unknown>).fit), [refs])
  const ref = refs.find((r) => r.id === refId) ?? null
  const refMatch = ref && product ? matchRefToProduct(ref, product.fit ?? null) : null

  const create = () => {
    if (!product || !ref) return
    try {
      const no = nextCreativeNo(store)
      const id = `${store.id}-${no}-01`
      const today = new Date().toISOString().slice(0, 10)
      const title = `${product.name} · ref VR-${ref.ref_no}${ref.creator ? ` (${ref.creator})` : ''}`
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
        ref_label: `VR-${ref.ref_no}${ref.creator ? ` · ${ref.creator}` : ''}${ref.product_name ? ` · ${ref.product_name}` : ''}`,
        ref_path_rel: ref.path_rel ?? undefined,
        replacement_product: { id: product.real_id ?? product.id, name: product.name, price: product.price_sell_usd },
        create_config: { change_product: changeProduct, change_text: changeText, change_character: changeCharacter, process_doc: processDoc },
        kit: {
          tool: 'Muse (muse.ai)',
          config: `V2 · ${processDoc} · đổi: ${[changeProduct && 'sản phẩm', changeText && 'chữ', changeCharacter && 'nhân vật'].filter(Boolean).join(', ') || 'không đổi'} · ${flowMode === 'social' ? 'social (không CTA)' : 'sales (CTA cuối)'} · audio gốc của ref`,
          fields: { product: product.real_id ?? product.id, audio: 'Bật' },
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
    <Modal title="Tạo creative mới (quy trình V2)" onClose={onClose}>
      <p className="note">Bước {step}/3 · {step === 1 ? 'Chọn sản phẩm trước' : step === 2 ? 'Chọn video reference (đã lọc theo sản phẩm)' : 'Chọn cách thay thế + loại video'} · Lưu thành Draft, chưa gen video.</p>

      {step === 1 && (
        <>
          <Field label="Sản phẩm (bắt buộc)">
            <select value={productId} onChange={(e) => { setProductId(e.target.value); setRefId('') }}>
              <option value="">— Chọn sản phẩm —</option>
              {products.map((p) => (
                <option key={p.real_id ?? p.id} value={p.real_id ?? p.id}>
                  {p.real_id ?? p.id} · {p.name} · ${p.price_sell_usd}
                  {p.fit ? ` · dạng: ${(p.fit.form ?? []).join('/')}` : ' · chưa gắn fit tag'}
                </option>
              ))}
            </select>
          </Field>
          {product && (
            <p className="note">
              Đã chọn: <b>{product.name}</b> ({product.real_id ?? product.id}) · ${product.price_sell_usd}
              {product.fit ? <> · fit tag: dạng {(product.fit.form ?? []).join(', ') || '—'} · hành động {(product.fit.cat_action ?? []).join(', ') || '—'}</> : ' · sản phẩm này chưa có fit tag — dropdown ref sẽ hiện tất cả ref.'}
            </p>
          )}
          {products.length === 0 && <p className="note">Store này chưa có sản phẩm.</p>}
          <div className="rowact">
            <button className="btn pri" disabled={!product} onClick={() => setStep(2)}>Tiếp → chọn reference</button>
            <button className="btn" onClick={onClose}>Hủy</button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <Field label={`Video reference cho ${product?.name ?? ''} (đã lọc theo fit tag)`}>
            <select value={refId} onChange={(e) => setRefId(e.target.value)} disabled={refsLoading}>
              <option value="">— Chọn video reference —</option>
              {ranked.map(({ ref: r, match }) => (
                <option key={r.id} value={r.id}>
                  VR-{r.ref_no} · {r.creator ?? r.product_name ?? r.id} · {r.duration_s ? `${r.duration_s}s` : ''} · [{MATCH_LABEL[match]}]
                </option>
              ))}
            </select>
          </Field>
          <label className="note" style={{ display: 'block', margin: '6px 0' }}>
            <input type="checkbox" checked={showAllRefs} onChange={(e) => setShowAllRefs(e.target.checked)} /> Hiện tất cả ref (kể cả ref không khớp / chưa gắn tag)
          </label>
          {refsLoading && <p className="note">Đang tải danh sách reference…</p>}
          {refsError && <p className="note">Không tải được reference: {refsError}</p>}
          {!refsLoading && !refsError && (
            <p className="note">
              {ranked.length} ref phù hợp · {refs.length - ranked.length} ref bị ẩn (không khớp hoặc là ref cấu trúc)
              {untagged.length ? ` · ${untagged.length} ref chưa gắn tag (cần gắn tag trước khi gen)` : ''}
            </p>
          )}
          {ref && (
            <p className="note">
              Đã chọn: <b>VR-{ref.ref_no}</b> · {ref.creator ?? ''} · {ref.product_name ?? ''}
              {refMatch ? ` · ${MATCH_LABEL[refMatch]}` : ''}
              {ref.drive_url ? <> · <a href={ref.drive_url} target="_blank" rel="noreferrer">Xem ref trên Drive</a></> : null}
            </p>
          )}
          <div className="rowact">
            <button className="btn" onClick={() => setStep(1)}>← Quay lại sản phẩm</button>
            <button className="btn pri" disabled={!ref} onClick={() => setStep(3)}>Tiếp → cách thay thế</button>
            <button className="btn" onClick={onClose}>Hủy</button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <Field label="Loại video (flow_mode — ghi lúc tạo Draft)">
            <label className="note" style={{ display: 'block' }}>
              <input type="radio" name="flowmode" checked={flowMode === 'social'} onChange={() => setFlowMode('social')} /> Social — không CTA, đăng được ngay
            </label>
            <label className="note" style={{ display: 'block' }}>
              <input type="radio" name="flowmode" checked={flowMode === 'sales'} onChange={() => setFlowMode('sales')} /> Sales — có CTA ở cuối video
            </label>
          </Field>
          <Field label="Nhóm thay đổi so với ref (mặc định đổi cả 3 nhóm)">
            <label className="note" style={{ display: 'block' }}>
              <input type="checkbox" checked={changeProduct} onChange={(e) => setChangeProduct(e.target.checked)} /> Đổi sản phẩm / artwork thành {product?.name ?? ''}
            </label>
            <label className="note" style={{ display: 'block' }}>
              <input type="checkbox" checked={changeText} onChange={() => setChangeText(e.target.checked)} /> Đổi chữ theo sản phẩm + khách hàng (luôn bật theo V2)
            </label>
            <label className="note" style={{ display: 'block' }}>
              <input type="checkbox" checked={changeCharacter} onChange={(e) => setChangeCharacter(e.target.checked)} /> Đổi nhân vật (cùng vai + hành động)
            </label>
          </Field>
          <p className="note">
            Audio: dùng <b>audio gốc của ref</b> (luật khóa audio) · Quy trình: <b>{processDoc}</b> · Mọi thứ khác giữ nguyên theo ref (cảnh, góc máy, nhịp, cắt, thời lượng, fps).
          </p>
          <p className="note">
            Tóm tắt: <b>{product?.name}</b> ({product?.real_id ?? product?.id}) + ref <b>VR-{ref?.ref_no}</b> · {flowMode === 'social' ? 'social (không CTA)' : 'sales (CTA cuối)'} · mã mới sẽ là <b>{store.id}-{nextCreativeNo(store)}-01</b>
          </p>
          {saveError && <p className="note">Lỗi khi tạo Draft: {saveError}</p>}
          <div className="rowact">
            <button className="btn" onClick={() => setStep(2)}>← Quay lại reference</button>
            <button className="btn pri" onClick={create}>Tạo Draft</button>
            <button className="btn" onClick={onClose}>Hủy</button>
          </div>
        </>
      )}
    </Modal>
  )
}
