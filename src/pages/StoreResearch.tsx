import { Fragment, useState } from 'react'
import { useStores } from '../useStores'
import { ResearchTab } from '../components/ResearchTab'
import { mr, useMr } from '../data/mrRepo'
import type { FmProd as FmProdT } from '../data/mrTypes'
import type { Store as HubStore, StoreProduct } from '../data/types'
import type { Listing } from '../data/mrRepo'
import { ProductCompare, useLowestCosts, useCatalog, PLATFORM, ORIGIN, type CatalogRow } from '../components/ProductCompare'
import { useProductRelations, relOf, RelationCell, RelationDetail, type RelMap } from '../components/ProductRelations'
import { Modal } from '../components/Modal'
import { hub } from '../data/hubStores'
import { dispId } from './StoreCompare'

/**
 * Tab theo store của Market Research (KAN-135/P1, Amin 28/11/2026): mỗi store = tổng quan thị trường + đánh giá + SP đang chọn.
 * Số liệu: FastMoss MCP đọc trực tiếp 2026-11-27, US, đơn/GMV 28 ngày (≈30) và 90 ngày. Nguồn đầy đủ:
 * 0-setup/task-hub/KAN-135/output/verify/fastmoss-top15-sach-<store>.md. Thông tin phụ (shop, id, GMV, chưa xác minh) nằm sau "Xem thêm".
 */
export type StoreId = 'whiskerwall' | 'aquanest' | 'heartbond' | 'gracecanvas'
export interface Row { n: string; price: string; u28: number; u90: number; g28: number; g90: number; shop: string; id: string; note?: string }
export interface Pick { name: string; kind: 'cũ' | 'mới'; price: string; u28: number | null; u90: number | null; verdict: 'ok' | 'warn' | 'bad'; note: string; id?: string }
export interface Store { id: StoreId; label: string; sub: string; topTitle: string; top: Row[]; topAlt?: { title: string; rows: Row[] }; topAlts?: { title: string; rows: Row[] }[]; assess: string[]; picks: Pick[]; unverified: string[]; oldFile: string; asOf?: string; fullPath?: string }

/** Danh sách store Market Research: nạp từ Supabase (bảng mr_stores) bởi data/mrRepo.ts, sửa tại chỗ khi nạp xong. */
export const STORES: Store[] = mr.stores

/* ───────── Tổng quan thị trường (số liệu từ bản KAN-125 cũ, thiết kế lại; nhãn: ok = Đã xác minh, e = Ước tính) ───────── */
export interface Bar { l: string; sub?: string; v: number; txt: string; e?: boolean }
export interface Fc { l: string; from: string; to: string; a: number; b: number; cagr: string }
export interface Ov {
  lead: string
  kpis: { v: string; l: string; e?: boolean }[]
  sizes: { title: string; bars: Bar[]; note: string }
  forecast: Fc[]
  trend: { title: string; bars: Bar[]; note: string }
  people: { title: string; bars: Bar[] }
  score: { v: number; name: string; e?: boolean }[]
  avg: string
  fitTitle: string
  fit: Bar[]
  orders: { title: string; bars: Bar[]; note: string }
  reco: string[]
  more: string[]
}

/** Chờ nạp Market Research từ Supabase; lỗi thì báo rõ, không dùng số cũ. */
export function MrGate({ g }: { g: { state: string; err: string } }) {
  return <p className="note">{g.state === 'error' ? `Không đọc được dữ liệu Market Research từ Supabase: ${g.err}` : 'Đang tải dữ liệu Market Research từ Supabase…'}</p>
}

/* ───────── helpers ───────── */
const fmt = (n: number) => n.toLocaleString('en-US')
const usd = (n: number) => (n < 0 ? '—' : '$' + (n >= 1000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : String(n)))
export const VERDICT = { ok: ['Giữ / chọn', 'ok'], warn: ['Cân nhắc', 'warn'], bad: ['Yếu', 'lb-q'] } as const
const fmDetail = (id: string) => `https://www.fastmoss.com/e-commerce/detail/${id}`
const detailOf = (id: string) => (/^\d+$/.test(id) ? fmDetail(id) : `https://jesuscanvas.co/products/${id}`)
const imgOf = (id: string) => mr.covers[id] ?? ''

function Thumb({ id, size = 44 }: { id: string; size?: number }) {
  const [bad, setBad] = useState(false)
  const src = imgOf(id)
  if (!src || bad) return <span className="sr-img sr-img-none" style={{ width: size, height: size }} title="Chưa có ảnh bìa trong dữ liệu FastMoss">—</span>
  return <img className="sr-img" style={{ width: size, height: size }} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} />
}

/** Ô trống giữ nguyên khung: store nào chưa có dữ liệu mục này vẫn hiện đủ mục, để 4 store cùng một cấu trúc. */
const Missing = ({ title }: { title: string }) => <div className="sr-chart"><h4>{title}</h4><p className="note">Chưa có dữ liệu cho store này.</p></div>

function Bars({ title, bars, note }: { title: string; bars: Bar[]; note?: string }) {
  const mx = Math.max(...bars.map((b) => b.v), 1)
  return (
    <div className="sr-chart">
      <h4>{title}</h4>
      {bars.map((b) => (
        <div key={b.l + (b.sub ?? '')} className="sr-hbar">
          <span className="sr-hl">{b.l}{b.sub && <small> · {b.sub}</small>}</span>
          <span className="sr-bar"><span className={b.e ? 'sr-est' : ''} style={{ width: `${Math.max(b.v > 0 ? 2 : 0, (100 * b.v) / mx)}%` }} /></span>
          <b className="sr-hv">{b.txt}</b>
        </div>
      ))}
      {note && <p className="note">{note}</p>}
    </div>
  )
}

const mid = (p: string) => { const n = p.split('–').map(Number).filter((x) => !isNaN(x)); return n.length ? n.reduce((a, b) => a + b, 0) / n.length : NaN }
function Margins({ s }: { s: Store }) {
  const rows = s.picks.filter((p) => p.kind === 'mới' && p.id && mr.sourcing[p.id]?.items.length).map((p) => {
    const v = mr.sourcing[p.id as string].items.map((i) => i.vnd / mr.vnd).sort((a, b) => a - b)
    const lo = v[0], hi = v[v.length - 1], md = v[Math.floor((v.length - 1) / 2)], sell = mid(p.price)
    return { p, lo, hi, md, sell, gap: sell - md }
  })
  if (!rows.length) return <section className="sr-chart"><h4>Giá bán TikTok so với giá nhập AliExpress (tham khảo)</h4><p className="note">Chưa có dữ liệu cho store này.</p></section>
  const mx = Math.max(...rows.map((r) => Math.max(r.sell, r.hi)))
  return (
    <section className="sr-chart">
      <h4>Giá bán TikTok so với giá nhập AliExpress (tham khảo) <span className="badge lb-s">Suy luận</span></h4>
      {rows.map((r) => (
        <div key={r.p.id} className="sr-mg">
          <span className="sr-hl">{r.p.name}</span>
          <div className="sr-mgb">
            <span className="sr-bar"><span style={{ width: `${(100 * r.sell) / mx}%` }} /></span>
            <span className="sr-bar"><span className="sr-now" style={{ width: `${(100 * r.md) / mx}%` }} /></span>
          </div>
          <span className="sr-hv">bán ≈${r.sell.toFixed(0)} · nhập ≈${r.lo.toFixed(1)}–{r.hi.toFixed(1)}</span>
          <b className={`sr-hv ${r.gap < 8 ? 'sr-low' : ''}`}>{r.gap >= 0 ? '+' : ''}{r.gap.toFixed(1)}$</b>
        </div>
      ))}
      <p className="note">Thanh nâu = giá bán trung bình của đối thủ, thanh xám = giá nhập trung vị. Cột phải = chênh lệch thô (chưa trừ ship, phí sàn, ads, hoàn hàng). Listing AliExpress là hàng gần giống, không cùng SKU; nhiều giá $1,2 là giá sàn biến thể. Chưa xác minh.</p>
    </section>
  )
}

function Overview({ s }: { s: Store }) {
  const o = mr.ov[s.id]
  const [more, setMore] = useState(false)
  const t28 = s.top.reduce((a, x) => a + x.u28, 0)
  const g28 = s.top.reduce((a, x) => a + x.g28, 0)
  const top5 = s.top.slice(0, 5)
  return (
    <div className="stack">
      <p className="sr-lead">{o.lead}</p>
      <div className="sr-stats">
        {o.kpis.map((k) => <div key={k.l} className="sr-stat"><b>{k.v}</b><span className="note">{k.l}{k.e && ' · Ước tính'}</span></div>)}
      </div>
      <div className="sr-two">
        <Bars {...o.sizes} />
        {o.forecast.length === 0 ? <Missing title="Dự báo: năm gốc → năm cuối (tỷ USD)" /> : <div className="sr-chart">
          <h4>Dự báo: năm gốc → năm cuối (tỷ USD)</h4>
          {o.forecast.map((f) => {
            const mx = Math.max(...o.forecast.map((x) => x.b))
            return (
              <div key={f.l} className="sr-fc">
                <div className="sr-fc-h"><span>{f.l}</span><span className="badge ok">CAGR {f.cagr}</span></div>
                <div className="sr-bar"><span className="sr-now" style={{ width: `${(100 * f.a) / mx}%` }} /></div>
                <div className="sr-bar"><span className="sr-fut" style={{ width: `${(100 * f.b) / mx}%` }} /></div>
                <div className="note">${f.a.toLocaleString('vi-VN')} tỷ ({f.from}) → ${f.b.toLocaleString('vi-VN')} tỷ ({f.to})</div>
              </div>
            )
          })}
        </div>}
      </div>
      <div className="sr-two">
        {o.trend.bars.length > 0 ? <Bars {...o.trend} /> : <Missing title="Google Trends US" />}
        {o.people.bars.length > 0 ? <Bars title={o.people.title} bars={o.people.bars} /> : <Missing title="Khách hàng và kênh" />}
      </div>
      <div className="sr-two">
        {o.score.length === 0 ? <Missing title="Điểm ngành: 8 tiêu chí" /> : <div className="sr-chart">
          <h4>Điểm ngành: 8 tiêu chí (1–5, 5 = thuận lợi cho dropship)</h4>
          {o.score.map((c) => (
            <div key={c.name} className="sr-hbar">
              <span className="sr-hl">{c.name}</span>
              <span className="sr-bar"><span className={c.e ? 'sr-est' : ''} style={{ width: `${(100 * c.v) / 5}%` }} /></span>
              <b className="sr-hv">{c.v}/5</b>
            </div>
          ))}
          <p className="note">{o.avg} Sọc = Ước tính.</p>
        </div>}
        {o.fit.length > 0 ? <Bars title={o.fitTitle} bars={o.fit} /> : <Missing title="Điểm hợp store" />}
      </div>
      <Bars {...o.orders} />
      {s.id === 'gracecanvas' ? (
      <section className="sr-chart">
        <h4>15 SP đầu của đối thủ Jesus Canvas (quan sát 29/11/2026) <span className="badge ok">Fact</span></h4>
        <div className="sr-stats">
          <div className="sr-stat"><b>15</b><span className="note">SP đầu đã list vào GraceCanvas</span></div>
          <div className="sr-stat"><b>14/15</b><span className="note">SP đang có ads chạy</span></div>
          <div className="sr-stat"><b>30</b><span className="note">ads Active đã kiểm trên Ads Library</span></div>
        </div>
        <div className="sr-top5">
          {top5.map((x, i) => (
            <div key={x.id} className="sr-t5"><Thumb id={x.id} size={56} /><div><b>#{i + 1} {x.n}</b><div className="note">${x.price} · {x.note}</div></div></div>
          ))}
        </div>
        <p className="note">Danh sách đầy đủ ở tab Sản phẩm.</p>
      </section>
      ) : (
      <section className="sr-chart">
        <h4>FastMoss mới (US, {s.asOf ?? '27/11/2026'}): top 15 {s.id === 'heartbond' ? 'dây chuyền cá nhân hóa' : s.sub.toLowerCase()} <span className="badge ok">Fact</span></h4>
        <div className="sr-stats">
          <div className="sr-stat"><b>{fmt(t28)}</b><span className="note">đơn 28 ngày của top 15</span></div>
          <div className="sr-stat"><b>{usd(g28)}</b><span className="note">GMV 28 ngày của top 15</span></div>
          <div className="sr-stat"><b>{fmt(s.top[0].u28)}</b><span className="note">đơn SP số 1 ({s.top[0].shop})</span></div>
        </div>
        <div className="sr-top5">
          {top5.map((x, i) => (
            <div key={x.id} className="sr-t5"><Thumb id={x.id} size={56} /><div><b>#{i + 1} {x.n}</b><div className="note">{fmt(x.u28)} đơn · ${x.price}</div></div></div>
          ))}
        </div>
        <p className="note">Danh sách đầy đủ ở tab Sản phẩm.</p>
      </section>
      )}
      <Margins s={s} />
      <section className="sr-chart">
        <h4>Đánh giá và đề xuất <span className="badge lb-s">Suy luận</span></h4>
        <ul className="sr-assess">{[...s.assess, ...o.reco].map((a) => <li key={a}>{a}</li>)}</ul>
      </section>
      <button type="button" className="mr-fold" aria-expanded={more} onClick={() => setMore((v) => !v)}><span className="mr-chev" aria-hidden="true">{more ? '▾' : '▸'}</span><b>Xem thêm</b><span className="note">ghi chú nguồn, chưa xác minh</span></button>
      {more && (
        <div className="stack">
          <ul className="sr-assess">{o.more.map((m) => <li key={m}>{m}</li>)}</ul>
          <div><h4>Chưa xác minh</h4><ul className="sr-assess">{s.unverified.map((u) => <li key={u}>{u}</li>)}</ul></div>
          <p className="note">Nhãn: Đã xác minh = đã đọc trang nguồn / công cụ FastMoss; sọc = Ước tính (đoạn trích, tự tính). Chi tiết đầy đủ: <code>{s.fullPath ?? `0-setup/task-hub/KAN-125/output/${s.oldFile}`}</code>.</p>
        </div>
      )}
    </div>
  )
}

/* ───────── Sản phẩm ───────── */
const usd1 = (v: number) => (v / mr.vnd).toFixed(1).replace('.', ',')
function Sourced({ id }: { id: string }) {
  const g = mr.sourcing[id]
  if (!g) return <span className="note">chưa tìm</span>
  if (!g.items.length) return <span className="note" title={g.note}>không thấy</span>
  const v = g.items.map((i) => i.vnd)
  return (
    <div title={`Từ khóa: ${g.q}. ${g.note ?? ''}`}>
      <b>${usd1(Math.min(...v))}{Math.max(...v) !== Math.min(...v) && `–${usd1(Math.max(...v))}`}</b>
      <div className="sr-aelinks">{g.items.map((i) => <a key={i.ae} href={`https://www.aliexpress.com/item/${i.ae}.html`} target="_blank" rel="noreferrer" title={`${i.vnd.toLocaleString('vi-VN')}₫${i.sold ? ' · ' + i.sold + ' đã bán' : ''}`}>{i.ae.slice(-6)}</a>)}</div>
      {g.note && <div className="note">{g.note}</div>}
    </div>
  )
}

const topRow = (x: Row, set: (r: Row) => void) => ({
  style: { cursor: 'pointer' }, tabIndex: 0, title: 'Bấm để xem chi tiết FastMoss + video liên quan',
  onClick: (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('a,button')) set(x) },
  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' && e.target === e.currentTarget) set(x) },
})

/** Chi tiết SP trong bảng top TikTok Shop US: chỉ trường lấy được từ FastMoss MCP + video liên quan. */
function TopDetail({ x, sk, onClose }: { x: Row; sk: string; onClose: () => void }) {
  const mine = (mr.fm[sk] ?? []).find((f) => f.pid === x.id)
  const vids = mine?.vids?.length ? mine.vids : mr.topVids[`${sk}:${x.id}`] ?? []
  return (
    <Modal title={x.n} onClose={onClose} wide>
      <div className="stack">
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}><Thumb id={x.id} size={120} /><p className="note">Nguồn: FastMoss MCP (TikTok Shop US). Chỉ gồm các trường FastMoss trả về.</p></div>
        <table className="sr-table"><tbody>
          <KV k="Tên sản phẩm">{x.n}</KV>
          <KV k="product_id">{x.id} · <a href={`https://www.fastmoss.com/e-commerce/detail/${x.id}`} target="_blank" rel="noreferrer">FastMoss</a></KV>
          <KV k="Shop">{x.shop || '—'}</KV>
          <KV k="Giá bán TikTok Shop">{x.price}</KV>
          <KV k="Đơn 28 / 90 ngày">{fmt(x.u28)} / {fmt(x.u90)}</KV>
          <KV k="GMV 28 / 90 ngày">{usd(x.g28)} / {usd(x.g90)}</KV>
          {x.note ? <KV k="Ghi chú FastMoss">{x.note}</KV> : null}
          {mine ? <KV k="Tổng cộng (cả đời)">{mine.to !== null ? `${fmt(mine.to)} đơn` : '—'}{mine.tg !== null ? ` · GMV ${usd(mine.tg)}` : ''}{mine.rating !== null ? ` · ★${mine.rating} (${fmt(mine.rev ?? 0)} đánh giá)` : ''}</KV> : null}
        </tbody></table>
        <h4 style={{ margin: '4px 0' }}>Video liên quan (top GMV)</h4>
        {vids.length ? (
          <div className="sr-tw"><table className="sr-table">
            <thead><tr><th>#</th><th>Creator</th><th>Caption</th><th>Đơn</th><th>GMV</th><th>Views</th><th>Like</th><th>Giây</th><th>QC</th><th>Ngày</th><th>Link</th></tr></thead>
            <tbody>{vids.map((y, i) => (
              <tr key={y.v}><td>{i + 1}</td><td>@{y.h}</td><td className="note">{y.cap}</td><td><b>{fmt(y.u)}</b></td><td>{usd(y.gmv)}</td><td>{fmt(y.plays)}</td><td>{fmt(y.likes)}</td><td>{y.dur}</td><td>{y.ad ? 'có' : 'không'}</td><td>{y.pub}</td><td><a href={`https://www.tiktok.com/@${y.h}/video/${y.v}`} target="_blank" rel="noreferrer">TikTok</a> · <a href={`https://www.fastmoss.com/media-source/video/${y.v}`} target="_blank" rel="noreferrer">FastMoss</a></td></tr>
            ))}</tbody>
          </table></div>
        ) : <p className="note">FastMoss chưa có video bán sản phẩm này (hoặc chưa lấy).</p>}
      </div>
    </Modal>
  )
}

function ProdTable({ rows, chosen, mx, na, sk }: { rows: Row[]; chosen: Set<string>; mx: number; na?: boolean; sk: string }) {
  const [det, setDet] = useState<Row | null>(null)
  return (
    <>
    <div className="sr-tw">
      <table className="sr-table">
        <thead><tr><th>#</th><th>Ảnh</th><th>Sản phẩm</th><th>Giá bán $</th><th>Giá nhập AliExpress</th><th>Đơn 28 ngày</th><th>Đơn 90 ngày</th><th>GMV 28</th><th>GMV 90</th><th>Shop</th><th>product_id</th><th>Ghi chú</th></tr></thead>
        <tbody>
          {rows.map((x, i) => (
            <tr key={x.id} className={chosen.has(x.id) ? 'sr-chosen' : ''} {...topRow(x, setDet)}>
              <td>{i + 1}</td>
              <td><Thumb id={x.id} /></td>
              <td className="sr-pn"><b>{x.n}</b>{chosen.has(x.id) && <span className="badge lb-s">Ứng viên</span>}</td>
              <td>{x.price}</td>
              <td className="sr-ae"><Sourced id={x.id} /></td>
              <td className="sr-ordc">{na ? '—' : <><b>{fmt(x.u28)}</b><span className="sr-bar"><span style={{ width: `${Math.max(2, (100 * x.u28) / mx)}%` }} /></span></>}</td>
              <td>{na ? '—' : fmt(x.u90)}</td>
              <td>{na ? '—' : usd(x.g28)}</td>
              <td>{na ? '—' : usd(x.g90)}</td>
              <td>{x.shop}</td>
              <td><a href={detailOf(x.id)} target="_blank" rel="noreferrer"><code>{x.id}</code></a></td>
              <td className="note">{x.note ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {det && <TopDetail x={det} sk={sk} onClose={() => setDet(null)} />}
    </>
  )
}

/** Tab "Sản phẩm" (Amin 07/12/2026): chỉ liệt kê các sản phẩm store đang bán (bảng products) kèm số FastMoss của đúng các sản phẩm đó. "—" = chưa lấy được. Không còn mô tả/ghi chú nguồn thừa. */
function FmNow({ storeId, products }: { storeId: string; products?: StoreProduct[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const fm = mr.fm[storeId] ?? []
  const v = (x: number | null | undefined) => (x === null || x === undefined ? '—' : fmt(x))
  if (!products) return <p className="note">Đang tải…</p>
  if (!products.length) return <p className="note">Store chưa có sản phẩm.</p>
  const rows = products.map((sp) => {
    const f = fm.find((x) => x.id === sp.id || (!!sp.real_id && x.id === sp.real_id))
    return { sp, f, key: sp.real_id ?? sp.id }
  })
  return (
    <div className="stack">
      <h3>Sản phẩm ({rows.length})</h3>
      <div className="sr-tw">
        <table className="sr-table">
          <thead><tr><th>Sản phẩm</th><th>Giá bán $</th><th>Đơn 28 ngày</th><th>Đơn 90 ngày</th><th>GMV 90</th><th>Đơn tổng</th><th>Rating</th><th>Giá nhập ref</th><th>Video</th></tr></thead>
          <tbody>
            {rows.map(({ sp, f, key }) => [
              <tr key={key}>
                <td className="sr-pn"><b>{sp.name}</b><div className="note">{key}{f?.pid ? <> · <a href={detailOf(f.pid)} target="_blank" rel="noreferrer"><code>{f.pid}</code></a></> : null}</div></td>
                <td>{sp.price_sell_usd != null ? `$${sp.price_sell_usd}` : '—'}</td>
                <td>{v(f?.u28)}</td>
                <td>{v(f?.u90)}</td>
                <td>{f?.g90 == null ? '—' : usd(f.g90)}</td>
                <td>{v(f?.to)}</td>
                <td>{f?.rating == null ? '—' : `${f.rating} (${v(f.rev)})`}</td>
                <td>{f?.cost == null ? '—' : `$${f.cost}`}</td>
                <td>{f?.vids.length ? <button type="button" className="mr-fold" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}><span className="mr-chev" aria-hidden="true">{open === key ? '▾' : '▸'}</span><b>{f.vids.length}</b>{f.vt != null && f.vt > f.vids.length && <span className="note">/{fmt(f.vt)}</span>}</button> : '—'}</td>
              </tr>,
              f && open === key && (
                <tr key={key + '-v'}><td colSpan={9}>
                  <table className="sr-table">
                    <thead><tr><th>#</th><th>Creator</th><th>Caption</th><th>Đơn 90 ▼</th><th>GMV 90</th><th>Views</th><th>Like</th><th>Giây</th><th>QC</th><th>Ngày</th><th>Link</th></tr></thead>
                    <tbody>{f.vids.map((y, i) => (
                      <tr key={y.v}><td>{i + 1}</td><td>@{y.h}</td><td className="note">{y.cap}</td><td><b>{fmt(y.u)}</b></td><td>{usd(y.gmv)}</td><td>{fmt(y.plays)}</td><td>{fmt(y.likes)}</td><td>{y.dur}</td><td>{y.ad ? 'có' : 'không'}</td><td>{y.pub}</td><td><a href={`https://www.tiktok.com/@${y.h}/video/${y.v}`} target="_blank" rel="noreferrer">TikTok</a> · <a href={`https://www.fastmoss.com/media-source/video/${y.v}`} target="_blank" rel="noreferrer">FastMoss</a></td></tr>
                    ))}</tbody>
                  </table>
                </td></tr>
              ),
            ])}
          </tbody>
        </table>
      </div>
    </div>
  )
}

type PTab = 'top' | 'alt' | 'now'
export const extrasOf = (s: Store): Row[] => { const inTop = new Set(s.top.map((x) => x.id)); return s.picks.filter((p) => p.kind === 'mới' && p.id && !inTop.has(p.id)).map((p) => ({ n: p.name, price: p.price, u28: p.u28 ?? 0, u90: p.u90 ?? 0, g28: -1, g90: -1, shop: '—', id: p.id as string, note: p.note })) }
const altsOf = (s: Store) => [...(s.topAlt && s.topAlt.rows.length ? [s.topAlt] : []), ...(s.topAlts ?? [])]
function productTabs(s: Store): Array<[PTab, string]> {
  return [['top', `Top ngành (${s.top.length})`], ...(altsOf(s).length ? [['alt', 'Ngành / từ khóa khác'] as [PTab, string]] : []), ['now', 'Hiện tại + video']]
}
function AltTabs({ s, chosen }: { s: Store; chosen: Set<string> }) {
  const alts = altsOf(s)
  const [i, setI] = useState(0)
  const a = alts[Math.min(i, alts.length - 1)]
  if (!a) return null
  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Ngành / từ khóa khác">
        {alts.map((x, k) => <button key={x.title} type="button" role="tab" aria-selected={i === k} className={`tab${i === k ? ' active' : ''}`} onClick={() => setI(k)} title={x.title}>{x.title.split(/[,(.]/)[0].trim()}</button>)}
      </div>
      <h3>{a.title}</h3>
      <ProdTable rows={a.rows} chosen={chosen} mx={Math.max(...a.rows.map((x) => x.u28))} sk={s.id} />
    </div>
  )
}
function Products({ s, pt, products }: { s: Store; pt: PTab; products?: StoreProduct[] }) {
  const chosen = new Set(s.picks.filter((p) => p.kind === 'mới' && p.id).map((p) => p.id as string))
  const inTop = new Set(s.top.map((x) => x.id))
  const extras: Row[] = s.picks.filter((p) => p.kind === 'mới' && p.id && !inTop.has(p.id)).map((p) => ({ n: p.name, price: p.price, u28: p.u28 ?? 0, u90: p.u90 ?? 0, g28: -1, g90: -1, shop: '—', id: p.id as string, note: p.note }))
  const mx = Math.max(...s.top.map((x) => x.u28), ...extras.map((x) => x.u28))
  return (
    <div className="stack">
      {pt === 'top' && <>
      <div><h3>{s.topTitle}</h3><p className="note">FastMoss MCP, US, {s.asOf ?? '27/11/2026'}. Đơn/GMV 28 ngày (≈30) và 90 ngày. Hàng tô màu = SP ứng viên đang chọn. Ảnh lấy từ FastMoss; ô "—" = chưa có ảnh (hết credit). Giá nhập AliExpress là giá tham khảo của listing gần giống (không cùng SKU), chưa gồm ship, Chưa xác minh.</p></div>
      <ProdTable rows={s.top} chosen={chosen} mx={mx} sk={s.id} />
      </>}
      {pt === 'alt' && <AltTabs s={s} chosen={chosen} />}
      {pt === 'now' && <FmNow storeId={s.id} products={products} />}
      {pt !== 'now' && <p className="note">Bản đầy đủ: <code>{s.fullPath ?? `0-setup/task-hub/KAN-135/output/verify/fastmoss-top15-sach-${s.id}.md`}</code>.{!s.fullPath && ' AliExpress/margin chưa làm; chưa add Shopify.'}</p>}
    </div>
  )
}

export function StoreResearch({ id }: { id: StoreId }) {
  const g = useMr()
  const [sub, setSub] = useState<'ov' | 'insight' | PTab>('ov')
  const { stores } = useStores()
  if (g.state !== 'ready') return <MrGate g={g} />
  const s = STORES.find((x) => x.id === id) ?? STORES[0]
  type K = 'ov' | 'insight' | PTab
  const pts = productTabs(s)
  const lbl = (k: PTab) => pts.find((t) => t[0] === k)?.[1] ?? ''
  // Nhóm 1 = đã chốt (đang dùng); nhóm 2 = nghiên cứu, brainstorm, đào sâu thêm (Amin 04/12/2026).
  const groups: Array<{ title: string; hint: string; items: Array<[K, string]> }> = [
    { title: 'Đã chốt', hint: 'thị trường và sản phẩm store đang dùng', items: [['ov', 'Tổng quan thị trường'], ['now', 'Sản phẩm']] },
    { title: 'Đào sâu thêm', hint: 'nghiên cứu, brainstorm, cập nhật thường xuyên', items: [['top', lbl('top')], ...(altsOf(s).length ? [['alt', lbl('alt')] as [K, string]] : []), ['insight', 'Insight & chân dung khách']] },
  ]
  const tabs = groups.flatMap((g2) => g2.items)
  const hubStore = stores.find((x) => x.id === id)
  const cur = tabs.some((t) => t[0] === sub) ? sub : 'ov'
  // Một hàng tab ngang hàng (Amin 07/12/2026): trước đây tách 2 hàng "Đã chốt" / "Đào sâu thêm" nên khó nhìn. Giữ vạch ngăn mảnh giữa 2 nhóm; tooltip ghi lại ý nghĩa nhóm.
  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Market research">
        {groups.map((g2, gi) => (
          <Fragment key={g2.title}>
            {gi > 0 ? <span className="tab-sep" role="presentation" aria-hidden="true" /> : null}
            {g2.items.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={cur === k} className={`tab${cur === k ? ' active' : ''}`} title={`${g2.title}: ${g2.hint}`} onClick={() => setSub(k)}>{l}</button>)}
          </Fragment>
        ))}
      </div>
      {cur === 'ov' ? <Overview s={s} /> : cur === 'insight' ? (hubStore ? <ResearchTab store={hubStore} /> : <p className="note">Đang tải…</p>) : <Products s={s} pt={cur} products={hubStore?.products} />}
    </div>
  )
}

const mediaSrc = (path: string) => (path.startsWith('http') ? path : `/media/${path}`)
const usdS = (n: number | null | undefined) => (n == null ? '—' : `$${n.toFixed(2).replace(/\.00$/, '')}`)
/** Bản public tiếng Anh (bảng product_listings): đúng nội dung sẽ hiện cho khách. */
export function PublicListing({ l }: { l?: Listing }) {
  if (!l) return <><h4 style={{ margin: '12px 0 4px' }}>B. Bản public (English)</h4><p className="note">Chưa có bản English cho sản phẩm này.</p></>
  const ul = (a?: string[]) => (a && a.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{a.map((x, i) => <li key={i}>{x}</li>)}</ul> : '—')
  return (
    <>
      <h4 style={{ margin: '12px 0 4px' }}>B. Bản public (English) — final listing <span className="note">· {l.status} · bảng product_listings</span></h4>
      <table className="sr-table"><tbody>
        <KV k="Title"><b>{l.title}</b></KV>
        <KV k="Subtitle">{l.subtitle ?? '—'}</KV>
        <KV k="Short description">{l.short_description ?? '—'}</KV>
        <KV k="Description">{l.description ?? '—'}</KV>
        <KV k="Features">{ul(l.features)}</KV>
        <KV k="How to use">{ul(l.how_to_use)}</KV>
        <KV k="Specifications">{l.specs?.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{l.specs.map((c, i) => <li key={i}><b>{c.k}:</b> {c.v}</li>)}</ul> : '—'}</KV>
        <KV k="Care">{ul(l.care)}</KV>
        <KV k="Notices">{ul(l.notices)}</KV>
        <KV k="Images (file · alt · source)">{l.images?.length ? <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{l.images.map((im) => (
          <figure key={im.path} style={{ margin: 0, width: 140 }}>
            <img className="sr-img" style={{ width: 140, height: 140 }} src={/^https?:/.test(im.path) ? im.path : mediaSrc(im.path)} alt={im.alt} loading="lazy" />
            <figcaption className="note" style={{ wordBreak: 'break-all' }}>{im.role} · {im.file}<br />alt: {im.alt}<br />nguồn: {im.source}</figcaption>
          </figure>))}</div> : <span className="note">Chưa có ảnh (cần ảnh riêng/được duyệt)</span>}</KV>
      </tbody></table>
      {l.source_note ? <p className="note">{l.source_note}</p> : null}
    </>
  )
}

/** Tab Store Shopify: nửa trái English (bản public), nửa phải Tiếng Việt (bản nội bộ tương ứng) để so sánh. */
function ShopifySplit({ p, l }: { p: StoreProduct; l?: Listing }) {
  const ul = (a?: string[]) => (a && a.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{a.map((x, i) => <li key={i}>{x}</li>)}</ul> : <span className="note">—</span>)
  const sp = (a?: { k: string; v: string }[]) => (a && a.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{a.map((c, i) => <li key={i}><b>{c.k}:</b> {c.v}</li>)}</ul> : <span className="note">—</span>)
  const t = (x?: string) => x ? <>{x}</> : <span className="note">—</span>
  const rows: [string, React.ReactNode, React.ReactNode][] = [
    ['Tên / Title', l ? <b>{l.title}</b> : <span className="note">—</span>, <b>{p.name}</b>],
    ['Subtitle', t(l?.subtitle), <span className="note">—</span>],
    ['Mô tả ngắn', t(l?.short_description), t(p.summary)],
    ['Mô tả', t(l?.description), t(p.description)],
    ['Đặc điểm', ul(l?.features), <span className="note">—</span>],
    ['Cách dùng', ul(l?.how_to_use), ul(p.usage)],
    ['Thông số', sp(l?.specs), sp(p.specs)],
    ['Bảo quản', ul(l?.care), <span className="note">—</span>],
    ['Lưu ý', ul(l?.notices), <span className="note">—</span>],
  ]
  return (
    <>
      <h4 style={{ margin: '4px 0' }}>Store Shopify (public){l ? <span className="note"> · {l.status} · bảng product_listings</span> : null}</h4>
      {!l && <p className="note">Chưa có bản English cho sản phẩm này. Cột trái trống.</p>}
      <table className="sr-table">
        <thead><tr><th style={{ width: 110 }}></th><th>English (public, hiện cho khách)</th><th>Tiếng Việt (nội bộ)</th></tr></thead>
        <tbody>{rows.map(([k, en, vi]) => <tr key={k}><th style={{ textAlign: 'left', verticalAlign: 'top' }}>{k}</th><td style={{ verticalAlign: 'top', width: '45%' }}>{en}</td><td style={{ verticalAlign: 'top', width: '45%' }}>{vi}</td></tr>)}</tbody>
      </table>
      {l?.source_note ? <p className="note">{l.source_note}</p> : null}
    </>
  )
}

/** Pop-up chi tiết đầy đủ một SP đã chốt: mọi trường của SP + listing FastMoss tương ứng. Mở khi bấm vào một dòng. */
function KV({ k, children }: { k: string; children: React.ReactNode }) {
  return <tr><th style={{ width: 190, textAlign: 'left', verticalAlign: 'top' }}>{k}</th><td>{children}</td></tr>
}
const lst = (a?: string[]) => (a && a.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{a.map((x, i) => <li key={i}>{x}</li>)}</ul> : '—')
/** Đường dẫn trang chi tiết SP: #/product/<id> (vd. #/product/WW-P11). */
export const productHref = (id: string): string => `#/product/${encodeURIComponent(id)}`
export function ProductDetail({ p, x, onClose, hideFm }: { p: StoreProduct; x?: FmProdT; onClose: () => void; hideFm?: boolean }) {
  return <Modal title={`${p.real_id ?? dispId(p.id)}. ${p.name}`} onClose={onClose} wide><ProductBody p={p} x={x} onClose={onClose} hideFm={hideFm} /></Modal>
}
/** Trang riêng của một SP (thay pop-up): mở bằng #/product/<id>. */
export function ProductPage({ pid }: { pid: string }) {
  const g = useMr()
  if (g.state === 'loading') return <p className="note">Đang tải…</p>
  const st = hub.stores.find((h) => h.products?.some((q) => q.id === pid))
  const p = st?.products?.find((q) => q.id === pid)
  const back = () => { if (window.history.length > 1) window.history.back(); else window.location.hash = '#/' }
  if (!p || !st) return <div className="card"><p>Không tìm thấy sản phẩm “{pid}”.</p><button className="btn" onClick={back}>Quay lại</button></div>
  return (
    <div className="card">
      <p className="note" style={{ margin: '0 0 6px' }}><a href={`#/store/${encodeURIComponent(st.id)}`}>{st.name}</a> › Sản phẩm</p>
      <h2 style={{ margin: '0 0 10px' }}>{p.real_id ?? dispId(p.id)}. {p.name}</h2>
      <ProductBody p={p} x={(mr.fm[st.id] ?? []).find((f) => f.id === p.id)} onClose={back} closeLabel="Quay lại" />
    </div>
  )
}
function ProductBody({ p, x, onClose, closeLabel = 'Đóng', hideFm }: { p: StoreProduct; x?: FmProdT; onClose: () => void; closeLabel?: string; hideFm?: boolean }) {
  const m = p.margin
  const [tab, setTab] = useState<'int' | 'shop' | 'cmp'>('int')
  const l = mr.listings[p.id]
  return (
    <>
      <div className="stack">
        {p.images?.length > 0 && (
          <div>
            <p className="note" style={{ margin: '0 0 4px' }}>{p.images.length} ảnh sản phẩm (ảnh Muse, cùng bộ đã upload Shopify)</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {p.images.map((im) => (
                <figure key={im.path} style={{ margin: 0, width: 150 }}>
                  <a href={mediaSrc(im.path)} target="_blank" rel="noreferrer"><img className="sr-img" style={{ width: 150, height: 150, objectFit: 'cover' }} src={mediaSrc(im.path)} alt={im.label} loading="lazy" /></a>
                  <figcaption className="note">{im.role}</figcaption>
                </figure>
              ))}
            </div>
            {p.ref_image && <p className="note" style={{ margin: '6px 0 0' }}>Ảnh bìa đối thủ (chỉ tham chiếu, không dùng bán): <a href={/^https?:/.test(p.ref_image.path) ? p.ref_image.path : mediaSrc(p.ref_image.path)} target="_blank" rel="noreferrer">mở</a></p>}
          </div>
        )}
        <div className="tabs" role="tablist" aria-label="Chi tiết sản phẩm">
          <button className="tab" role="tab" aria-selected={tab === 'int'} onClick={() => setTab('int')}>Nội bộ</button>
          <button className="tab" role="tab" aria-selected={tab === 'shop'} onClick={() => setTab('shop')}>Store Shopify (public)</button>
          <button className="tab" role="tab" aria-selected={tab === 'cmp'} onClick={() => setTab('cmp')}>So sánh</button>
        </div>
        {tab === 'int' && <><h4 style={{ margin: '4px 0' }}>Thông tin xem nội bộ (Tiếng Việt)</h4>
        <table className="sr-table"><tbody>
          <KV k="ID / mã">{p.id} · {p.code}{p.slug ? ` · ${p.slug}` : ''}</KV>
          <KV k="Giá bán chốt"><b>{usdS(p.price_sell_usd)}</b></KV>
          <KV k="Lý do giá">{p.price_rationale ?? '—'}</KV>
          <KV k="Giá nhập ref">{usdS(p.cost_ref_usd)}{p.cost_note ? <div className="note">{p.cost_note}</div> : null}</KV>
          <KV k="Biên">US${m?.usd} ({m?.pct}% trên giá nhập){m?.formula ? <div className="note">{m.formula}</div> : null}{m?.labels?.length ? lst(m.labels) : null}</KV>
          {m?.cpa_scenarios?.length ? <KV k="Kịch bản CPA">{lst(m.cpa_scenarios.map((c) => `${c.label}: CPA $${c.cpa_usd} → lãi sau ads $${c.profit_after_ads_usd}`))}</KV> : null}
          <KV k="Tóm tắt">{p.summary ?? '—'}</KV>
          <KV k="Mô tả">{p.description ?? '—'}</KV>
          <KV k="Khách hàng">{p.audience ?? '—'}</KV>
          <KV k="Cách dùng">{lst(p.usage)}</KV>
          <KV k="Claim được dùng">{lst(p.claims_ok)}</KV>
          <KV k="Claim không dùng">{lst(p.claims_no)}</KV>
          <KV k="Thông số">{p.specs?.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{p.specs.map((c, i) => <li key={i}><b>{c.k}:</b> {c.v}{c.label ? <span className="note"> ({c.label})</span> : null}</li>)}</ul> : '—'}</KV>
          <KV k="Nguồn AliExpress">{p.reference ? <>
            {p.reference.ali_url ? <a href={p.reference.ali_url} target="_blank" rel="noreferrer">{p.reference.ali_url}</a> : '—'}
            {p.reference.ali_item_id ? <div className="note">Item {p.reference.ali_item_id}</div> : null}
            {p.reference.seller ? <div className="note">Seller: {p.reference.seller}</div> : null}
            {p.reference.status ? <div className="note">Trạng thái: {p.reference.status}</div> : null}
            {p.reference.supplier_price_note ? <div className="note">{p.reference.supplier_price_note}</div> : null}
          </> : '—'}</KV>
          <KV k="Rủi ro">{lst(p.risks)}</KV>
          <KV k="Trạng thái ảnh">{p.image_status ?? '—'}</KV>
          {p.detail_path ? <KV k="File chi tiết"><code>{p.detail_path}</code></KV> : null}
          {!hideFm && <KV k={`FastMoss ${mr.asof}`}>{x?.pid ? <>
            {x.ft ?? x.name} · {x.shop ?? '—'} · <a href={detailOf(x.pid)} target="_blank" rel="noreferrer"><code>{x.pid}</code></a>
            <div className="note">Giá ${x.price ?? '—'} · đơn 28/90 ngày {x.u28 ?? '—'}/{x.u90 ?? '—'} · GMV 90 {x.g90 === null ? '—' : usd(x.g90)} · đơn tổng {x.to ?? '—'} · rating {x.rating ?? '—'} · video/creator {x.lv ?? '—'}/{x.lc ?? '—'} · ra mắt {x.launch ?? '—'}</div>
          </> : <span className="note">{x?.note ?? 'Chưa có dữ liệu FastMoss'}</span>}</KV>}
        </tbody></table></>}
        {tab === 'shop' && <ShopifySplit p={p} l={l} />}
        {tab === 'cmp' && <ProductCompare p={p} />}
        <div className="rowact"><button className="btn" onClick={onClose}>{closeLabel}</button>{closeLabel === 'Đóng' && <a className="btn" href={productHref(p.id)} target="_blank" rel="noreferrer">Mở ở tab mới ↗</a>}</div>
      </div>
    </>
  )
}

type LowMap = ReturnType<typeof useLowestCosts>
interface CRow { c: CatalogRow; p?: StoreProduct; low?: NonNullable<LowMap>[string]; im?: { path: string } }
interface CCol { k: string; label: string; title?: string; def: boolean; sort?: (r: CRow) => number | string | null; cell: (r: CRow, i: number) => React.ReactNode }
const COLS_KEY = 'store-hub:catalog-cols:v4'
const CAT_VERDICT: Record<string, string> = { ok: 'Ổn', warn: 'Cân nhắc', bad: 'Kém' }
/** Bảng mọi sản phẩm của store (catalog_products): lọc "Chọn để bán" (mặc định Có = SP đã chốt), bấm tiêu đề cột để sắp xếp, chọn cột hiển thị. Thiếu dữ liệu thì để trống. */
function CatalogTable({ cat, list, lowest, fsel, setFsel, detail, setDetail, fmOf, rels, onRel }: {
  cat: CatalogRow[]; list: StoreProduct[]; lowest: LowMap; fsel: 'yes' | 'no' | 'all'; setFsel: (v: 'yes' | 'no' | 'all') => void
  detail: StoreProduct | null; setDetail: (p: StoreProduct | null) => void; fmOf: (p: StoreProduct) => FmProdT | undefined
  rels: RelMap | null; onRel: (pid: string, name: string) => void
}) {
  const noUsd = (v: number | undefined) => usdS(v).replace(/\$/g, '')
  const nv = (v: number | null | undefined) => (v == null ? null : Number(v))
  const num = (v: number | null | undefined) => (v == null ? '' : Number(v).toLocaleString('vi-VN'))
  const priceTxt = (c: CatalogRow) => c.price_text ?? (c.price_min_usd == null ? '' : c.price_max_usd == null || Number(c.price_max_usd) === Number(c.price_min_usd) ? noUsd(Number(c.price_min_usd)) : `${noUsd(Number(c.price_min_usd))}–${noUsd(Number(c.price_max_usd))}`)
  const originTxt = (c: CatalogRow) => c.origins.map((o) => ORIGIN[o] ?? o).join(', ')
  const link = (u: string | undefined | null, tip?: string | null) => (u ? <a href={u} target="_blank" rel="noreferrer" title={tip ?? u}>Có ↗</a> : '')
  const cols: CCol[] = [
    { k: 'stt', label: '#', def: true, cell: (_r, i) => i + 1 },
    { k: 'id', label: 'ID', def: true, sort: (r) => r.c.id, cell: (r) => <code><b>{r.c.id}</b></code> },
    { k: 'act', label: 'Chi tiết', def: true, cell: (r) => r.p ? <div style={{ display: 'flex', gap: 4 }}><button type="button" className="btn" title="Xem chi tiết (pop-up)" aria-label={`Xem chi tiết ${r.p.name}`} onClick={() => setDetail(r.p!)} style={{ padding: '2px 8px' }}>🔍</button><a className="btn" title="Mở trang sản phẩm ở tab mới" aria-label={`Mở ${r.p.name} ở tab mới`} href={productHref(r.p.id)} target="_blank" rel="noreferrer" style={{ padding: '2px 8px' }}>↗</a></div> : null },
    { k: 'img', label: 'Ảnh', def: true, cell: (r) => r.im ? <img className="sr-img" style={{ width: 56, height: 56 }} src={mediaSrc(r.im.path)} alt={r.c.name} loading="lazy" /> : r.c.image_url ? <img className="sr-img" style={{ width: 56, height: 56 }} src={r.c.image_url} alt={r.c.name} loading="lazy" referrerPolicy="no-referrer" /> : null },
    { k: 'name', label: 'Tên', def: true, sort: (r) => r.c.name.toLowerCase(), cell: (r) => <><b>{r.c.name}</b>{r.c.verdict ? <div className="note">Đánh giá: {CAT_VERDICT[r.c.verdict]?.toLowerCase() ?? r.c.verdict}</div> : null}</> },
    { k: 'rel', label: 'Creative / Ref', title: 'Số creative đã làm và video ref gắn với SP (số trong ngoặc = ref chưa dùng). Bấm để xem chi tiết quan hệ', def: true, sort: (r) => { const x = relOf(rels, r.c.product_id ?? r.p?.real_id); return x ? x.creatives.length * 1000 + x.refs.length : null }, cell: (r) => { const pid = r.c.product_id ?? r.p?.real_id; return pid ? <RelationCell rel={relOf(rels, pid)} onOpen={() => onRel(pid, r.c.name)} /> : <span className="note">—</span> } },
    { k: 'sel', label: 'Chọn bán', def: false, sort: (r) => (r.c.is_selected ? 1 : 0), cell: (r) => r.c.is_selected ? <span className="pill ok">Chọn bán</span> : '' },
    { k: 'list', label: 'Giá bán', def: true, sort: (r) => nv(r.p?.compare_at_usd), cell: (r) => (r.p ? noUsd(r.p.compare_at_usd) : '') },
    { k: 'sale', label: 'Giá sale', def: true, sort: (r) => nv(r.p?.price_sell_usd), cell: (r) => (r.p ? noUsd(r.p.price_sell_usd) : '') },
    ...(['aliexpress', 'cj', 'amazon'] as const).map((src): CCol => {
      const key = (src === 'aliexpress' ? 'price_aliexpress_usd' : src === 'cj' ? 'price_cj_usd' : 'price_amazon_usd') as 'price_aliexpress_usd' | 'price_cj_usd' | 'price_amazon_usd'
      const label = src === 'aliexpress' ? 'Giá AliExpress' : src === 'cj' ? 'Giá CJ' : 'Giá Amazon'
      const lk = src === 'aliexpress' ? 'ali_link' : src === 'cj' ? 'cj_link' : 'amazon_link'
      return { k: 'p_' + src, label, title: `${label} về US (giá + ship), dòng dưới là link. Dấu * = chưa gồm ship`, def: true, sort: (r) => nv(r.c[key]), cell: (r) => <div style={{ display: 'grid', gap: 2 }}><div>{r.c[key] == null ? '' : <span title={r.c.extra?.price_basis?.[src] === 'item' ? 'Chưa có ship, đây là giá món hàng' : 'Giá + ship tới US'}><b>{noUsd(Number(r.c[key]))}</b>{r.c.extra?.price_basis?.[src] === 'item' ? '*' : ''}</span>}</div><div>{link(r.p?.[lk])}</div></div> }
    }),
    { k: 'price', label: 'Giá thị trường', def: true, sort: (r) => nv(r.c.price_min_usd), cell: (r) => priceTxt(r.c) },
    { k: 'compPrice', label: 'Giá đối thủ', title: 'Giá hiển thị trên trang đối thủ (đọc trực tiếp từ link bên dưới). Có khoảng giá thì sort theo giá thấp nhất', def: true, sort: (r) => nv(r.c.competitor_price_usd), cell: (r) => <div style={{ display: 'grid', gap: 2 }}><div>{r.c.competitor_price_text ? <span title={`Đọc ngày ${r.c.competitor_price_at ?? ''} từ link đối thủ`}><b>{r.c.competitor_price_text}</b></span> : ''}</div><div>{link(r.c.competitor_url, r.c.extra?.competitor_pick)}</div></div> },
    { k: 'u28', label: 'Đơn 28d', def: true, sort: (r) => nv(r.c.u28), cell: (r) => num(r.c.u28) },
    { k: 'u90', label: 'Đơn 90d', def: true, sort: (r) => nv(r.c.u90), cell: (r) => num(r.c.u90) },
    { k: 'g28', label: 'GMV 28d', def: false, sort: (r) => nv(r.c.g28), cell: (r) => (r.c.g28 == null ? '' : noUsd(Number(r.c.g28))) },
    { k: 'g90', label: 'GMV 90d', def: false, sort: (r) => nv(r.c.g90), cell: (r) => (r.c.g90 == null ? '' : noUsd(Number(r.c.g90))) },
    { k: 'shop', label: 'Shop', def: false, sort: (r) => (r.c.shop ?? '').toLowerCase() || null, cell: (r) => r.c.shop ?? '' },
    { k: 'rating', label: 'Rating', def: false, sort: (r) => nv(r.c.rating), cell: (r) => (r.c.rating != null ? `${r.c.rating}★` : '') },
    { k: 'reviews', label: 'Số đánh giá', def: false, sort: (r) => nv(r.c.reviews), cell: (r) => num(r.c.reviews) },
    { k: 'origin', label: 'Nguồn', def: false, sort: (r) => originTxt(r.c).toLowerCase() || null, cell: (r) => <span className="note">{originTxt(r.c)}</span> },
    { k: 'verdict', label: 'Đánh giá', def: false, sort: (r) => r.c.verdict, cell: (r) => (r.c.verdict ? CAT_VERDICT[r.c.verdict] ?? r.c.verdict : '') },
    { k: 'pid', label: 'FastMoss ID', def: false, sort: (r) => r.c.fm_pid, cell: (r) => (r.c.fm_pid ? <code>{r.c.fm_pid}</code> : '') },
    { k: 'url', label: 'Link nguồn', def: false, cell: (r) => link(r.c.url) },
    { k: 'note', label: 'Ghi chú', def: false, cell: (r) => <span className="note">{r.c.note ?? ''}</span> },
    { k: 'fm', label: 'FastMoss', def: true, sort: (r) => (r.c.fm_pid || (r.p && fmOf(r.p)?.pid) ? 1 : 0), cell: (r) => r.c.fm_pid ? link(detailOf(r.c.fm_pid)) : r.p && fmOf(r.p)?.pid ? link(detailOf(fmOf(r.p)!.pid!)) : '' },
  ]
  // Lưu lựa chọn riêng của bạn (bật/tắt từng cột); cột mới thêm sau tự theo mặc định, không bị ẩn nhầm.
  const [pick, setPick] = useState<Record<string, boolean>>(() => {
    try { const v = JSON.parse(localStorage.getItem(COLS_KEY) ?? 'null'); if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, boolean> } catch { /* mặc định */ }
    return {}
  })
  const savePick = (v: Record<string, boolean>) => { setPick(v); try { localStorage.setItem(COLS_KEY, JSON.stringify(v)) } catch { /* bỏ qua */ } }
  const on = (c: CCol) => pick[c.k] ?? c.def
  const vis = cols.filter(on).map((c) => c.k)
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 } | null>(null)
  const shown = cols.filter((c) => vis.includes(c.k))
  const base: CRow[] = cat.filter((c) => (fsel === 'all' ? true : fsel === 'yes' ? c.is_selected : !c.is_selected)).map((c) => {
    const p = c.product_id ? list.find((q) => q.real_id === c.product_id) : undefined
    return { c, p, low: c.product_id ? lowest?.[c.product_id] : undefined, im: p ? (p.images.find((i) => i.role === 'main') ?? p.images[0]) : undefined }
  })
  const col = sort ? cols.find((c) => c.k === sort.k) : undefined
  const rows = col?.sort && sort ? base.slice().sort((a, b) => {
    const x = col.sort!(a), y = col.sort!(b)
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi')) * sort.dir
  }) : base
  const clickHead = (k: string) => setSort((s) => (s?.k !== k ? { k, dir: 1 } : s.dir === 1 ? { k, dir: -1 } : null))
  return (
    <div className="stack">
      <div className="bar" style={{ alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <label className="note" style={{ display: 'flex', gap: 6, alignItems: 'center', whiteSpace: 'nowrap' }}>Lọc theo <b>Chọn để bán</b>
          <select value={fsel} onChange={(e) => setFsel(e.target.value as 'yes' | 'no' | 'all')} aria-label="Lọc theo chọn để bán">
            <option value="yes">Có (SP đang chốt bán)</option>
            <option value="no">Không (ứng viên)</option>
            <option value="all">Bỏ lọc, hiện tất cả</option>
          </select>
        </label>
        <details style={{ position: 'relative' }}>
          <summary className="btn" style={{ cursor: 'pointer' }}>Cột hiển thị ({shown.length}/{cols.length})</summary>
          <div className="card" style={{ position: 'absolute', zIndex: 5, marginTop: 4, padding: 10, minWidth: 240, maxHeight: 380, overflowY: 'auto', overflowX: 'hidden', textAlign: 'left', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, boxShadow: '0 6px 20px rgba(0,0,0,.12)' }}>
            <div style={{ display: 'grid', gap: 2 }}>
              {cols.map((c) => (
                <label key={c.k} style={{ display: 'grid', gridTemplateColumns: '18px 1fr', gap: 10, alignItems: 'center', justifyItems: 'start', textAlign: 'left', padding: '4px 2px', whiteSpace: 'nowrap', cursor: 'pointer', fontWeight: 400, color: 'var(--ink)' }}>
                  <input type="checkbox" style={{ width: 16, height: 16, margin: 0, padding: 0 }} checked={on(c)} onChange={(e) => savePick({ ...pick, [c.k]: e.target.checked })} />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <button type="button" className="btn" onClick={() => savePick({})}>Mặc định</button>
              <button type="button" className="btn" onClick={() => savePick(Object.fromEntries(cols.map((c) => [c.k, true])))}>Hiện tất cả</button>
            </div>
          </div>
        </details>
        <span className="note"><b>{rows.length}</b> / {cat.length} sản phẩm. Bấm tiêu đề cột để sắp xếp (số hoặc chữ). Mỗi SP có ID trong database (bảng catalog_products); ô trống = chưa có dữ liệu.</span>
      </div>
      <div className="sr-tw">
        <table className="sr-table">
          <thead><tr>{shown.map((c) => (
            <th key={c.k} title={c.title} aria-sort={sort?.k === c.k ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
              onClick={c.sort ? () => clickHead(c.k) : undefined} style={c.sort ? { cursor: 'pointer', userSelect: 'none' } : undefined}>
              {c.label}{sort?.k === c.k ? (sort.dir === 1 ? ' ▲' : ' ▼') : c.sort ? ' ↕' : ''}
            </th>
          ))}</tr></thead>
          <tbody>
            {rows.map((r, ri) => <tr key={r.c.id}>{shown.map((c) => <td key={c.k} style={{ verticalAlign: 'middle', whiteSpace: c.k === 'name' || c.k === 'note' || c.k === 'origin' ? 'normal' : 'nowrap', minWidth: c.k === 'name' ? 260 : undefined }}>{c.cell(r, ri)}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      {detail && <ProductDetail p={detail} hideFm onClose={() => setDetail(null)} />}
    </div>
  )
}

/** Bảng SP đã chốt của store (tab Sản phẩm): chỉ thông tin đã chốt — ID chuẩn Supabase, ảnh, tên, giá bán chốt.
 *  Phân tích thị trường (giá FastMoss, listing tương ứng, video related) nằm ở Market Research & Insight, không hiện ở đây. */
function StoreMapping({ store }: { store: HubStore }) {
  const [detail, setDetail] = useState<StoreProduct | null>(null)
  const lowest = useLowestCosts()
  const catAll = useCatalog()
  const rels = useProductRelations()
  const [relDetail, setRelDetail] = useState<{ pid: string; name: string } | null>(null)
  const relModal = relDetail ? <RelationDetail pid={relDetail.pid} name={relDetail.name} rel={relOf(rels, relDetail.pid)} onClose={() => setRelDetail(null)} /> : null
  const [fsel, setFsel] = useState<'yes' | 'no' | 'all'>('yes')
  const list = (store.products ?? []).filter((p) => !p.draft)
  const pre = (list[0]?.real_id ?? '').split('-')[0]
  const cat = pre && catAll ? catAll.filter((c) => c.store_id === pre) : []
  if (cat.length) return <><CatalogTable cat={cat} list={list} lowest={lowest} fsel={fsel} setFsel={setFsel} detail={detail} setDetail={setDetail} rels={rels} onRel={(pid, name) => setRelDetail({ pid, name })} fmOf={(p) => (mr.fm[store.id] ?? []).find((x) => x.id === p.id || (!!p.real_id && x.id === p.real_id))} />{relModal}</>
  const fmOf = (p: StoreProduct) => (mr.fm[store.id] ?? []).find((x) => x.id === p.id || (!!p.real_id && x.id === p.real_id))
  if (!list.length) return <p className="note">Store chưa có danh sách sản phẩm đã chốt.</p>
  return (
    <div className="stack">
      <p className="note"><b>{list.length} sản phẩm đã chốt</b> (gồm SP cũ và SP mới; Shopify có thể nhiều hơn nếu còn SP sót ngoài danh sách này). ID hiển thị là ID chuẩn trong Supabase (AQ-P01…).</p>
      <div className="sr-tw">
        <table className="sr-table">
          <thead><tr><th>#</th><th>ID</th><th aria-label="Chi tiết"></th><th>Ảnh</th><th>Tên</th><th>Giá bán</th><th>Giá sale</th><th title="Giá nhập thấp nhất giữa AliExpress, CJ, Amazon">Giá gốc</th><th>AliExpress</th><th>FastMoss</th><th title="Số creative đã làm và video ref gắn với SP (số trong ngoặc = ref chưa dùng). Bấm để xem chi tiết quan hệ">Creative / Ref</th></tr></thead>
          <tbody>
            {list.map((p, ri) => {
              const im = p.images.find((i) => i.role === 'main') ?? p.images[0]
              const label = p.real_id ?? dispId(p.id)
              return (
                <tr key={p.id}>
                  <td>{ri + 1}</td>
                  <td><code><b>{label}</b></code></td>
                  <td><div style={{ display: 'flex', gap: 4 }}><button type="button" className="btn" title="Xem chi tiết (pop-up)" aria-label={`Xem chi tiết ${p.name}`} onClick={() => setDetail(p)} style={{ padding: '2px 8px' }}>🔍</button><a className="btn" title="Mở trang sản phẩm ở tab mới" aria-label={`Mở ${p.name} ở tab mới`} href={productHref(p.id)} target="_blank" rel="noreferrer" style={{ padding: '2px 8px' }}>↗</a></div></td>
                  <td>{im ? <img className="sr-img" style={{ width: 56, height: 56 }} src={mediaSrc(im.path)} alt={p.name} loading="lazy" /> : <span className="sr-img sr-img-none" style={{ width: 56, height: 56 }}>—</span>}</td>
                  <td className="sr-pn"><b>{p.name}</b></td>
                  <td>{usdS(p.compare_at_usd)}</td>
                  <td><b>{usdS(p.price_sell_usd)}</b>{p.compare_at_usd ? <span className="note"> −{Math.round((1 - p.price_sell_usd / p.compare_at_usd) * 100)}%</span> : null}</td>
                  <td>{(() => { const c = lowest?.[p.real_id ?? p.id]; return c ? <span title={c.all.map((a) => `${PLATFORM[a.platform] ?? a.platform}: ${usdS(a.usd)}`).join(' · ')}><b>{usdS(c.usd)}</b><div className="note">{PLATFORM[c.platform] ?? c.platform}{c.all.length > 1 ? ` (thấp nhất / ${c.all.length} nguồn)` : ''}</div></span> : <span className="note">{lowest ? 'Chưa có' : '…'}</span> })()}</td>
                  <td>{p.ali_link ? <a href={p.ali_link} target="_blank" rel="noreferrer">Có ↗</a> : <span className="note">Chưa có</span>}</td>
                  <td>{fmOf(p)?.pid ? <a href={detailOf(fmOf(p)!.pid!)} target="_blank" rel="noreferrer">Có ↗</a> : <span className="note">Chưa có</span>}</td>
                  <td>{p.real_id ? <RelationCell rel={relOf(rels, p.real_id)} onOpen={() => setRelDetail({ pid: p.real_id!, name: p.name })} /> : <span className="note">—</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {detail && <ProductDetail p={detail} hideFm onClose={() => setDetail(null)} />}
      {relModal}
    </div>
  )
}

/** Dùng ở trang store/<id>, tab Sản phẩm: chỉ SP đã chốt đang dùng trên Shopify (top 15 xem ở trang Market Research). */
export function StoreResearchProducts({ store }: { store: HubStore }) {
  const g = useMr()
  if (g.state !== 'ready') return <MrGate g={g} />
  return (
    <div className="stack">
      <StoreMapping store={store} />
    </div>
  )
}
