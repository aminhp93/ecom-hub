import { useState, type ReactNode } from 'react'
import type { CmpItem } from '../data/compareSeed'
import { useSb } from '../data/sb'
import { mr } from '../data/mrRepo'
import { hub } from '../data/hubStores'
import type { StoreProduct } from '../data/types'
import type { FmProd } from '../data/mrTypes'
import { Modal } from '../components/Modal'

/** Tab "Đang chọn vs Đề xuất" (Amin yêu cầu 01/12/2026, KAN-152/S2): SP đang chọn (không tính 9 SP cũ) so với top 15 đề xuất theo điểm có trọng số. Trùng = vừa đang chọn vừa được đề xuất. */
/** ID hiển thị chuẩn: 2 chữ store + số (WW01, AQ01, HE01, FC01). Khoá nội bộ giữ nguyên (ww-a…). */
export const dispId = (id: string): string => {
  const m = /^(ww|aq|he)-([a-z])$/.exec(id)
  if (m) return m[1].toUpperCase() + String(m[2].charCodeAt(0) - 96).padStart(2, '0')
  const f = /^fc-?(\d+)$/i.exec(id)
  return f ? 'FC' + f[1].padStart(2, '0') : id
}
const n = (x: number | null) => (x === null || x === undefined ? 'Chưa kiểm' : x.toLocaleString('en-US'))
const media = (p: string) => (p.startsWith('http') ? p : `/media/${p}`)
function Pic({ src, label, size = 64 }: { src: string; label: string; size?: number }) {
  const [bad, setBad] = useState(false)
  if (!src || bad) return <span className="sr-img sr-img-none" style={{ width: size, height: size }} title={label}>—</span>
  return <a href={src} target="_blank" rel="noreferrer" title={label}><img className="sr-img" style={{ width: size, height: size, objectFit: 'cover' }} src={src} alt={label} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} /></a>
}
const kind = (x: CmpItem) => (x.chosen && x.rank ? 'both' : x.rank ? 'prop' : 'chosen')
const LBL: Record<string, string> = { both: 'Trùng', prop: 'Chỉ đề xuất', chosen: 'Chỉ đang chọn' }

function Row({ x, cols, onOpen }: { x: CmpItem; cols: 'merged' | 'chosen' | 'prop'; onOpen: (x: CmpItem) => void }) {
  const k = kind(x)
  const warn = [...x.risk, ...(x.cost_flag ? [x.cost_flag] : []), ...(x.note ? [x.note] : [])].join('; ')
  return (
    <tr className={`cmp-${k}`}>
      <td><button type="button" className="btn" title="Mở toàn bộ thông tin sản phẩm" aria-label={`Xem chi tiết ${x.name}`} onClick={() => onOpen(x)} style={{ padding: '2px 8px' }}>▸</button></td>
      {cols === 'merged' && <td><span className={`cmp-b cmp-b-${k}`}>{LBL[k]}</span></td>}
      {cols !== 'chosen' && <td>{x.rank ?? '—'}</td>}
      <td><code><b>{x.ex ? dispId(x.ex) : '—'}</b></code></td>
      <td><div style={{ display: 'flex', gap: 4 }}>{x.fm && <Pic src={mr.covers[x.fm] ?? ''} label="Ảnh thị trường (FastMoss)" />}{x.img && <Pic src={media(x.img)} label={x.ex ? `Ảnh trong store (${x.ex})` : 'Ảnh store'} />}</div></td>
      <td className="sr-pn"><b>{x.name}</b>{cols !== 'merged' && k === 'both' && <span className="cmp-b cmp-b-both">Trùng</span>}{x.near && <div className="note">{x.near}</div>}</td>
      <td>{x.price ?? 'Chưa kiểm'}</td>
      <td>{x.u28 === null && x.p28 ? <i title="Suy luận: số của SP tương đương trên FastMoss">≈{x.p28}<div className="note">tương đương</div></i> : <b>{n(x.u28)}</b>}</td>
      <td>{x.u90 === null && x.p90 ? <i title="Suy luận: số của SP tương đương trên FastMoss">≈{x.p90}<div className="note">tương đương</div></i> : n(x.u90)}</td>
      <td>{x.trend === null ? (x.ptr ? <i title="Suy luận: tính từ SP tương đương (đơn 28d×90 / đơn 90d×28)">{/^\d/.test(x.ptr) ? '≈' : ''}{x.ptr}</i> : 'Chưa kiểm') : x.trend.toFixed(2)}</td>
      <td>{x.gm === null ? 'Chưa kiểm' : `${x.gm}%`}</td>
      <td>{x.shop ?? '—'}{x.nshop && x.nshop > 1 ? ` (${x.nshop} SP)` : ''}</td>
      <td>{x.score === null ? 'Chưa xếp' : <b>{x.score}</b>}</td>
      <td className="note">{warn}</td>
    </tr>
  )
}
const Head = ({ merged, prop }: { merged?: boolean; prop?: boolean }) => (
  <thead><tr><th aria-label="Chi tiết"></th>{merged && <th>Trạng thái</th>}{(merged || prop) && <th>Hạng đề xuất</th>}<th>ID</th><th>Ảnh (thị trường · store)</th><th>Sản phẩm</th><th>Giá bán / khung $</th><th>Đơn 28d</th><th>Đơn 90d</th><th>Đà 28/90</th><th>Biên thô</th><th>Shop</th><th>Điểm</th><th>Rủi ro / ghi chú</th></tr></thead>
)

type RenderDetail = (p: StoreProduct, x: FmProd | undefined, close: () => void) => ReactNode
const hubProduct = (sid: string, ex: string | null): StoreProduct | undefined => {
  if (!ex) return undefined
  const st = hub.stores.find((h) => h.id === sid || h.name.toLowerCase().replace(/\s/g, '') === sid)
  return st?.products?.find((p) => p.id === ex)
}
const Line = ({ k, v }: { k: string; v: ReactNode }) => (v === null || v === undefined || v === '' ? null : <tr><th style={{ width: 170, textAlign: 'left', verticalAlign: 'top' }}>{k}</th><td>{v}</td></tr>)
/** SP chỉ đề xuất (chưa có trong store): hiện mọi thông tin có từ FastMoss/phân tích, thông tin nào chưa có thì bỏ trống. */
function ProposedDetail({ x, onClose }: { x: CmpItem; onClose: () => void }) {
  const cover = x.fm ? mr.covers[x.fm] : ''
  return (
    <Modal title={x.name} onClose={onClose} wide>
      <div className="stack">
        {cover ? <a href={cover} target="_blank" rel="noreferrer"><img loading="lazy" className="sr-img" style={{ width: 200, height: 200, objectFit: 'cover' }} src={cover} alt={x.name} referrerPolicy="no-referrer" /></a> : null}
        <table className="sr-table"><tbody>
          <Line k="Trạng thái" v="Ứng viên đề xuất, chưa có trong store" />
          <Line k="Hạng đề xuất / điểm" v={x.rank ? `#${x.rank}${x.score !== null ? ` · ${x.score} điểm` : ''}` : null} />
          <Line k="Giá thị trường $" v={x.price} />
          <Line k="Biên thô" v={x.gm !== null ? `${x.gm}%` : null} />
          <Line k="Đơn 28d / 90d" v={x.u28 !== null ? `${x.u28.toLocaleString('en-US')} / ${x.u90 !== null ? x.u90.toLocaleString('en-US') : '—'}` : null} />
          <Line k="Đà 28/90" v={x.trend !== null ? x.trend.toFixed(2) : null} />
          <Line k="Đơn / 1000 view" v={x.o1k} />
          <Line k="View video mẫu" v={x.plays !== null ? x.plays.toLocaleString('en-US') : null} />
          <Line k="Shop" v={x.shop ? `${x.shop}${x.nshop && x.nshop > 1 ? ` (${x.nshop} SP trong pool)` : ''}` : null} />
          <Line k="Rủi ro" v={x.risk.length ? x.risk.join('; ') : null} />
          <Line k="Cảnh báo giá nhập" v={x.cost_flag} />
          <Line k="Ghi chú" v={x.note} />
          <Line k="FastMoss" v={x.fm ? <a href={`https://www.fastmoss.com/e-commerce/detail/${x.fm}`} target="_blank" rel="noreferrer"><code>{x.fm}</code></a> : null} />
        </tbody></table>
        <div className="rowact"><button className="btn" onClick={onClose}>Đóng</button></div>
      </div>
    </Modal>
  )
}

export function StoreCompare({ sid, renderDetail }: { sid: string; renderDetail?: RenderDetail }) {
  const [mode, setMode] = useState<'merged' | 'side'>('merged')
  const [open, setOpen] = useState<CmpItem | null>(null)
  const sc = useSb<{ data: CmpItem }>(`store_compare?store_id=eq.${sid}&order=rank.asc`)
  const all = sc.data.map((r) => r.data)
  if (sc.loading) return <p className="note">Đang tải…</p>
  if (!all.length) return <p className="note">Chưa có dữ liệu so sánh cho store này.</p>
  const chosen = all.filter((x) => x.chosen).sort((a, b) => (b.u28 ?? -1) - (a.u28 ?? -1))
  const prop = all.filter((x) => x.rank).sort((a, b) => (a.rank as number) - (b.rank as number))
  const both = all.filter((x) => kind(x) === 'both').length
  const merged = [...prop.filter((x) => kind(x) === 'both'), ...prop.filter((x) => kind(x) === 'prop'), ...chosen.filter((x) => kind(x) === 'chosen')]
  return (
    <div className="stack">
      <div>
        <h3>Đang chọn ({chosen.length}) vs Đề xuất top {prop.length} · trùng {both}</h3>
        <p className="note">Đang chọn = toàn bộ SP đang trong store (gồm SP cũ, đồng bộ với Shopify). Đề xuất = xếp theo điểm 7 chỉ số có trọng số (Suy luận của Claude; số FastMoss 27–30/11 là Fact). Chi tiết công thức: KAN-152/output/LY-DO-CHON-15-SP.md. Chưa kiểm = không có dữ liệu, không đoán. Ảnh: ô trái = ảnh bìa thị trường (FastMoss), ô phải = ảnh đang dùng trong store (chỉ SP đang chọn); bấm để phóng to.</p>
        <div className="tabs" role="group" aria-label="Kiểu hiển thị">
          <button type="button" className={`tab${mode === 'merged' ? ' active' : ''}`} aria-selected={mode === 'merged'} onClick={() => setMode('merged')}>Gộp một bảng</button>
          <button type="button" className={`tab${mode === 'side' ? ' active' : ''}`} aria-selected={mode === 'side'} onClick={() => setMode('side')}>Hai bảng</button>
        </div>
      </div>
      {mode === 'merged' ? (
        <div className="sr-tw"><table className="sr-table cmp-t"><Head merged /><tbody>{merged.map((x, i) => <Row key={i} x={x} cols="merged" onOpen={setOpen} />)}</tbody></table></div>
      ) : (
        <>
          <h4>Đang chọn ({chosen.length})</h4>
          <div className="sr-tw"><table className="sr-table cmp-t"><Head /><tbody>{chosen.map((x, i) => <Row key={i} x={x} cols="chosen" onOpen={setOpen} />)}</tbody></table></div>
          <h4>Đề xuất top {prop.length}</h4>
          <div className="sr-tw"><table className="sr-table cmp-t"><Head prop /><tbody>{prop.map((x, i) => <Row key={i} x={x} cols="prop" onOpen={setOpen} />)}</tbody></table></div>
        </>
      )}
      {open && (() => {
        const p = hubProduct(sid, open.ex)
        const close = () => setOpen(null)
        if (p && renderDetail) return renderDetail(p, (mr.fm[sid] ?? []).find((f) => f.id === p.id), close)
        return <ProposedDetail x={open} onClose={close} />
      })()}
      <p className="note">Màu hàng: xanh lá = trùng (vừa chọn vừa đề xuất); vàng = chỉ đề xuất (ứng viên mới); xanh dương = chỉ đang chọn (không vào top 15 theo điểm).</p>
    </div>
  )
}
