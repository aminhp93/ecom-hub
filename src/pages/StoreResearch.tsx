import { useState } from 'react'
import { mr, useMr } from '../data/mrRepo'
import type { FmVid, FmProd as FmProdT } from '../data/mrTypes'
import type { Store as HubStore, StoreProduct } from '../data/types'
import type { Listing } from '../data/mrRepo'
import { Modal } from '../components/Modal'
import { StoreCompare, dispId } from './StoreCompare'

/**
 * Tab theo store của Market Research (KAN-135/P1, Amin 28/11/2026): mỗi store = tổng quan thị trường + đánh giá + SP đang chọn.
 * Số liệu: FastMoss MCP đọc trực tiếp 2026-11-27, US, đơn/GMV 28 ngày (≈30) và 90 ngày. Nguồn đầy đủ:
 * 0-dashboard/task-hub/KAN-135/output/verify/fastmoss-top15-sach-<store>.md. Thông tin phụ (shop, id, GMV, chưa xác minh) nằm sau "Xem thêm".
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
  if (!rows.length) return null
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
        {o.forecast.length > 0 && <div className="sr-chart">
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
      {o.trend.bars.length > 0 && (<div className="sr-two">
        <Bars {...o.trend} />
        <Bars title={o.people.title} bars={o.people.bars} />
      </div>)}
      {o.score.length > 0 && (<div className="sr-two">
        <div className="sr-chart">
          <h4>Điểm ngành: 8 tiêu chí (1–5, 5 = thuận lợi cho dropship)</h4>
          {o.score.map((c) => (
            <div key={c.name} className="sr-hbar">
              <span className="sr-hl">{c.name}</span>
              <span className="sr-bar"><span className={c.e ? 'sr-est' : ''} style={{ width: `${(100 * c.v) / 5}%` }} /></span>
              <b className="sr-hv">{c.v}/5</b>
            </div>
          ))}
          <p className="note">{o.avg} Sọc = Ước tính.</p>
        </div>
        <Bars title={o.fitTitle} bars={o.fit} />
      </div>)}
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
      {s.id === 'gracecanvas' && (
      <section className="sr-chart">
        <h4>Creative video — FC-01 Jesus Prays With You II <span className="badge ok">Mới 29/11/2026</span></h4>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <iframe src="https://drive.google.com/file/d/1BnrNGxZ8syWEnL65wySvD6npm_gTkzOc/preview" width="270" height="480" allow="autoplay; fullscreen" title="GraceCanvas FC-01 creative video" style={{ border: 0, borderRadius: 8, background: '#000' }} />
          <div style={{ maxWidth: 430 }}>
            <p className="note">Video quảng cáo 15 giây, dọc 9:16 (720x1280), làm theo studio notes style reel của đối thủ: hook cầm hộp, mở hộp, treo tranh phòng ngủ, voice nữ kể chuyện 3 nhịp, chốt "Bring Jesus into your home", 1 dòng chữ serif ở cảnh đầu. File gốc: Drive gracecanvas/3-creative/faithcanvas-fc01-creative-unbox-v1.mp4 (đã bật chia sẻ theo link để nhúng lên web).</p>
            <p className="note">Trạng thái: bản test nội bộ cho KAN-136 — artwork là tranh của đối thủ, chưa chạy ads thật. FC-01 chưa có nguồn hàng đúng tranh nên đang để sau; hero hiện tại là FC-09 (đã có creative riêng) và FC-06.</p>
            <p className="note"><a href="https://drive.google.com/file/d/1BnrNGxZ8syWEnL65wySvD6npm_gTkzOc/view" target="_blank" rel="noreferrer">Mở video trên Drive ↗</a></p>
          </div>
        </div>
        <h4 style={{ marginTop: 20 }}>Creative video — FC-02 Hand of God <span className="badge ok">Bản v2 — 29/11/2026</span></h4>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <iframe src="https://drive.google.com/file/d/1-q-1Ug2P1BQ8PKIHjUPO7-bO5wYl_-Wm/preview" width="270" height="480" allow="autoplay; fullscreen" title="GraceCanvas FC-02 creative video v2" style={{ border: 0, borderRadius: 8, background: '#000' }} />
          <div style={{ maxWidth: 430 }}>
            <p className="note">Bản v2 (bản chính hiện tại): đổi nhân vật (phụ nữ da đen, tóc xoăn tự nhiên, áo len olive) và bối cảnh (loft tường gạch nung, sofa da cognac, nắng chiều) theo yêu cầu của Andrew. Vẫn 15 giây, dọc 9:16, cùng format studio notes: hook cầm hộp (in nhãn "FC-02 Hand of God"), mở hộp, treo trên tường gạch, voice 3 nhịp chốt "Bring Jesus into your home", chữ serif mở đầu "When you feel like sinking, His hand is reaching for you." File gốc: Drive gracecanvas/3-creative/faithcanvas-fc02-creative-unbox-v2.mp4.</p>
            <p className="note">FC-02 có nguồn canvas đúng artwork trên AliExpress (~$10,8, listing 1005012128013604) nên là SP làm creative tiếp sau hero FC-09/FC-06. Trạng thái vẫn là test nội bộ (KAN-136), chưa chạy ads thật.</p>
            <p className="note"><a href="https://drive.google.com/file/d/1-q-1Ug2P1BQ8PKIHjUPO7-bO5wYl_-Wm/view" target="_blank" rel="noreferrer">Mở bản v2 trên Drive ↗</a> · <a href="https://drive.google.com/file/d/15CQaP_xWN5k9gQzLAuK_SWJ1Kdj_DiJP/view" target="_blank" rel="noreferrer">Bản v1 (phòng khách be) ↗</a></p>
          </div>
        </div>
        <h4 style={{ marginTop: 20 }}>Creative video — FC-03 Jesus Protecting Lamb from Wolves <span className="badge ok">Mới 29/11/2026</span></h4>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <iframe src="https://drive.google.com/file/d/1TnSaa1oUXKeDBLDje-mftkwFvEnQA-RE/preview" width="270" height="480" allow="autoplay; fullscreen" title="GraceCanvas FC-03 creative video" style={{ border: 0, borderRadius: 8, background: '#000' }} />
          <div style={{ maxWidth: 430 }}>
            <p className="note">Kịch bản riêng chủ đề bảo vệ gia đình: người phụ nữ tóc điểm bạc treo tranh trên lò sưởi đá trong phòng khách farmhouse. Voice 3 nhịp: "Whatever comes against my family — fear, sickness, hard days — Jesus stands between us and the wolves." Chữ serif mở đầu: "Whatever comes for your family — He stands in between." File gốc: Drive gracecanvas/3-creative/faithcanvas-fc03-creative-unbox-v1.mp4.</p>
            <p className="note">FC-03 có nguồn canvas đúng artwork trên AliExpress (~$6,1, listing 1005007534679783). Test nội bộ (KAN-136), chưa chạy ads thật.</p>
            <p className="note"><a href="https://drive.google.com/file/d/1TnSaa1oUXKeDBLDje-mftkwFvEnQA-RE/view" target="_blank" rel="noreferrer">Mở video trên Drive ↗</a></p>
          </div>
        </div>
        <h4 style={{ marginTop: 20 }}>Creative video — FC-04 Jesus Saved Me <span className="badge ok">Mới 29/11/2026</span></h4>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <iframe src="https://drive.google.com/file/d/17w-RGHuw7BJmLUt4UZ7N6GZAaGdFrK_j/preview" width="270" height="480" allow="autoplay; fullscreen" title="GraceCanvas FC-04 creative video" style={{ border: 0, borderRadius: 8, background: '#000' }} />
          <div style={{ maxWidth: 430 }}>
            <p className="note">Kịch bản riêng chủ đề "Footprints in the Sand": treo ở hành lang coastal, voice: "In the season I couldn't take one more step, there was only one set of footprints — because He carried me." Chữ serif mở đầu: "When I could not walk, He carried me." File gốc: Drive gracecanvas/3-creative/faithcanvas-fc04-creative-unbox-v1.mp4.</p>
            <p className="note">Lưu ý: FC-04 CHƯA có nguồn canvas đúng artwork (AliExpress chỉ có biển kim loại) — creative chỉ để test nội bộ, chưa bán được.</p>
            <p className="note"><a href="https://drive.google.com/file/d/17w-RGHuw7BJmLUt4UZ7N6GZAaGdFrK_j/view" target="_blank" rel="noreferrer">Mở video trên Drive ↗</a></p>
          </div>
        </div>
        <h4 style={{ marginTop: 20 }}>Creative video — FC-05 The Face of Jesus II <span className="badge ok">Mới 29/11/2026</span></h4>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <iframe src="https://drive.google.com/file/d/13sfS16cFTSDUHBKZsQzxENzufcpIHbcX/preview" width="270" height="480" allow="autoplay; fullscreen" title="GraceCanvas FC-05 creative video" style={{ border: 0, borderRadius: 8, background: '#000' }} />
          <div style={{ maxWidth: 430 }}>
            <p className="note">Kịch bản riêng cho góc cầu nguyện: voice: "When I pray, I'm not talking to the ceiling — He sees me, He knows my name, He hears every word." Chữ serif mở đầu: "He sees you. He knows your name." File gốc: Drive gracecanvas/3-creative/faithcanvas-fc05-creative-unbox-v1.mp4.</p>
            <p className="note">Lưu ý: FC-05 CHƯA có nguồn canvas đúng artwork (chỉ có tranh cùng chủ đề) — creative chỉ để test nội bộ, chưa bán được.</p>
            <p className="note"><a href="https://drive.google.com/file/d/13sfS16cFTSDUHBKZsQzxENzufcpIHbcX/view" target="_blank" rel="noreferrer">Mở video trên Drive ↗</a></p>
          </div>
        </div>
        <h4 style={{ marginTop: 20 }}>Creative video — FC-06 Jesus Walking on Water I <span className="badge ok">Mới 29/11/2026</span></h4>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <iframe src="https://drive.google.com/file/d/1SGL7AaRCmAT1a7bK3C5SSox0dncLffsW/preview" width="270" height="480" allow="autoplay; fullscreen" title="GraceCanvas FC-06 creative video" style={{ border: 0, borderRadius: 8, background: '#000' }} />
          <div style={{ maxWidth: 430 }}>
            <p className="note">Kịch bản riêng chủ đề bão tố (HERO PHỤ): phòng ăn gỗ ấm, voice: "When the storms of life rise around us, Jesus does not leave us behind — He walks on the water ahead of us, and we can follow." Chữ serif mở đầu: "Into every storm — He walks ahead of you." File gốc: Drive gracecanvas/3-creative/faithcanvas-fc06-creative-unbox-v2.mp4.</p>
            <p className="note">Bản v2 (gen lại cùng ngày): đủ khung hook → mở hộp → treo → ngắm, tranh sạch (bản nháp v1 bị lỗi 502 + in chữ lên tranh đã bỏ). Chỉ còn vết chữ "FC-06" rất nhỏ ở góc dưới trái mặt tranh trong shot rộng cuối. Nguồn hàng: canvas đúng artwork (~$6,8, listing đã bán 111). Test nội bộ (KAN-136), chưa chạy ads thật.</p>
            <p className="note"><a href="https://drive.google.com/file/d/1SGL7AaRCmAT1a7bK3C5SSox0dncLffsW/view" target="_blank" rel="noreferrer">Mở video trên Drive ↗</a></p>
          </div>
        </div>
        <h4 style={{ marginTop: 20 }}>Creative video — FC-07 Girl Crying with Jesus <span className="badge ok">Mới 29/11/2026</span></h4>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <iframe src="https://drive.google.com/file/d/1wbBCY_77eNpF4BReVXxUuMBsziQqTtcu/preview" width="270" height="480" allow="autoplay; fullscreen" title="GraceCanvas FC-07 creative video" style={{ border: 0, borderRadius: 8, background: '#000' }} />
          <div style={{ maxWidth: 430 }}>
            <p className="note">Kịch bản riêng cho phòng bé gái: người mẹ áo lilac treo tranh trong phòng hồng, voice: "On the nights she cries and I can't find the words, she can look up and know: Jesus is right there, holding her." Chữ serif mở đầu: "For every tear she cries — He is holding her." File gốc: Drive gracecanvas/3-creative/faithcanvas-fc07-creative-unbox-v1.mp4.</p>
            <p className="note">FC-07 có nguồn canvas đúng artwork trên AliExpress (~$8,2). Test nội bộ (KAN-136), chưa chạy ads thật.</p>
            <p className="note"><a href="https://drive.google.com/file/d/1wbBCY_77eNpF4BReVXxUuMBsziQqTtcu/view" target="_blank" rel="noreferrer">Mở video trên Drive ↗</a></p>
          </div>
        </div>
      </section>
      )}
      <section className="sr-chart">
        <h4>Đánh giá và đề xuất <span className="badge lb-s">Suy luận</span></h4>
        <ul className="sr-assess">{[...s.assess, ...o.reco].map((a) => <li key={a}>{a}</li>)}</ul>
      </section>
      <button type="button" className="mr-fold" aria-expanded={more} onClick={() => setMore((v) => !v)}><span className="mr-chev" aria-hidden="true">{more ? '▾' : '▸'}</span><b>Xem thêm</b><span className="note">ghi chú nguồn, chưa xác minh</span></button>
      {more && (
        <div className="stack">
          <ul className="sr-assess">{o.more.map((m) => <li key={m}>{m}</li>)}</ul>
          <div><h4>Chưa xác minh</h4><ul className="sr-assess">{s.unverified.map((u) => <li key={u}>{u}</li>)}</ul></div>
          <p className="note">Nhãn: Đã xác minh = đã đọc trang nguồn / công cụ FastMoss; sọc = Ước tính (đoạn trích, tự tính). Chi tiết đầy đủ: <code>{s.fullPath ?? `0-dashboard/task-hub/KAN-125/output/${s.oldFile}`}</code>.</p>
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

/** KAN-148/P1: SP hiện tại của store, số FastMoss mới + video liên quan (sắp theo đơn bán 90 ngày giảm dần). "—" = chưa lấy được. */
function FmNow({ storeId }: { storeId: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const list = mr.fm[storeId]
  const v = (x: number | null) => (x === null ? '—' : fmt(x))
  if (!list) return <div className="stack"><h3>SP hiện tại: FastMoss {mr.asof}</h3><p className="note">Store chưa có danh sách sản phẩm nên chưa có dữ liệu FastMoss và video.</p></div>
  return (
    <div className="stack">
      <h3>SP hiện tại của store: FastMoss {mr.asof} + video liên quan</h3>
      <p className="note">FastMoss MCP, US. Ô "—" = chưa lấy được (hết credit hoặc không có listing khớp). Đơn 28/90 ngày mới chỉ có cho một số SP; số trong ngoặc = KAN-135 ngày 27/11 (cửa sổ khác). Video: 10 video đầu của FastMoss (top theo GMV), xếp theo đơn bán 90 ngày giảm dần; chỉ link, không tải.</p>
      <div className="sr-tw">
        <table className="sr-table">
          <thead><tr><th>SP</th><th>Giá $</th><th>Đơn 28 (cũ)</th><th>Đơn 90 (cũ)</th><th>GMV 90</th><th>Đơn tổng</th><th>Rating</th><th>Shop</th><th>Video / creator</th><th>Giá nhập ref</th><th>Video</th></tr></thead>
          <tbody>
            {list.map((x) => [
              <tr key={x.id}>
                <td className="sr-pn"><b>{x.name}</b>{x.pid ? <> <a href={detailOf(x.pid)} target="_blank" rel="noreferrer"><code>{x.pid}</code></a></> : <div className="note">{x.note}</div>}</td>
                <td>{x.price ?? '—'}</td>
                <td>{v(x.u28)}{x.o28 !== null && <span className="note"> ({fmt(x.o28)})</span>}</td>
                <td>{v(x.u90)}{x.o90 !== null && <span className="note"> ({fmt(x.o90)})</span>}</td>
                <td>{x.g90 === null ? '—' : usd(x.g90)}</td>
                <td>{v(x.to)}</td>
                <td>{x.rating === null ? '—' : `${x.rating} (${v(x.rev)})`}</td>
                <td>{x.shop ?? '—'}</td>
                <td>{v(x.lv)} / {v(x.lc)}</td>
                <td>{x.cost === null ? '—' : `$${x.cost}`}</td>
                <td>{x.vids.length ? <button type="button" className="mr-fold" aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)}><span className="mr-chev" aria-hidden="true">{open === x.id ? '▾' : '▸'}</span><b>{x.vids.length}</b>{x.vt !== null && x.vt > x.vids.length && <span className="note">/{fmt(x.vt)}</span>}</button> : '—'}</td>
              </tr>,
              open === x.id && (
                <tr key={x.id + '-v'}><td colSpan={11}>
                  <table className="sr-table">
                    <thead><tr><th>#</th><th>Creator</th><th>Caption</th><th>Đơn 90 ▼</th><th>GMV 90</th><th>Views</th><th>Like</th><th>Giây</th><th>QC</th><th>Ngày</th><th>Link</th></tr></thead>
                    <tbody>{x.vids.map((y, i) => (
                      <tr key={y.v}><td>{i + 1}</td><td>@{y.h}</td><td className="note">{y.cap}</td><td><b>{fmt(y.u)}</b></td><td>{usd(y.gmv)}</td><td>{fmt(y.plays)}</td><td>{fmt(y.likes)}</td><td>{y.dur}</td><td>{y.ad ? 'có' : 'không'}</td><td>{y.pub}</td><td><a href={`https://www.tiktok.com/@${y.h}/video/${y.v}`} target="_blank" rel="noreferrer">TikTok</a> · <a href={`https://www.fastmoss.com/media-source/video/${y.v}`} target="_blank" rel="noreferrer">FastMoss</a></td></tr>
                    ))}</tbody>
                  </table>
                  {x.vt !== null && x.vt > x.vids.length && <p className="note">Còn trang 2+ chưa lấy (tổng {fmt(x.vt)} video).</p>}
                </td></tr>
              ),
            ])}
          </tbody>
        </table>
      </div>
      <p className="note">Nguồn: <code>0-dashboard/task-hub/KAN-148/output/</code> (BANG-SAN-PHAM-FASTMOSS, VIDEO-RELATED, VERIFY-DU-LIEU-HIEN-TAI).</p>
    </div>
  )
}

type PTab = 'top' | 'alt' | 'now' | 'cmp'
export const extrasOf = (s: Store): Row[] => { const inTop = new Set(s.top.map((x) => x.id)); return s.picks.filter((p) => p.kind === 'mới' && p.id && !inTop.has(p.id)).map((p) => ({ n: p.name, price: p.price, u28: p.u28 ?? 0, u90: p.u90 ?? 0, g28: -1, g90: -1, shop: '—', id: p.id as string, note: p.note })) }
const altsOf = (s: Store) => [...(s.topAlt && s.topAlt.rows.length ? [s.topAlt] : []), ...(s.topAlts ?? [])]
function productTabs(s: Store): Array<[PTab, string]> {
  return [['top', `Top ngành (${s.top.length})`], ...(altsOf(s).length ? [['alt', 'Ngành / từ khóa khác'] as [PTab, string]] : []), ['now', 'Hiện tại + video'], ['cmp', 'Đang chọn vs Đề xuất']]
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
function Products({ s, pt }: { s: Store; pt: PTab }) {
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
      {pt === 'cmp' && <StoreCompare sid={s.id} renderDetail={(p, x, close) => <ProductDetail p={p} x={x} onClose={close} />} />}
      {pt === 'now' && <>
      <FmNow storeId={s.id} />
      </>}
      <p className="note">Bản đầy đủ: <code>{s.fullPath ?? `0-dashboard/task-hub/KAN-135/output/verify/fastmoss-top15-sach-${s.id}.md`}</code>.{!s.fullPath && ' AliExpress/margin chưa làm; chưa add Shopify.'}</p>
    </div>
  )
}

export function StoreResearch({ id }: { id: StoreId }) {
  const g = useMr()
  const [sub, setSub] = useState<'ov' | PTab>('ov')
  if (g.state !== 'ready') return <MrGate g={g} />
  const s = STORES.find((x) => x.id === id) ?? STORES[0]
  const tabs: Array<['ov' | PTab, string]> = [['ov', 'Tổng quan thị trường'], ...productTabs(s)]
  const cur = tabs.some((t) => t[0] === sub) ? sub : 'ov'
  return (
    <div className="stack">
      <div className="tabs" role="tablist">
        {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={cur === k} className={`tab${cur === k ? ' active' : ''}`} onClick={() => setSub(k)}>{l}</button>)}
      </div>
      {cur === 'ov' ? <Overview s={s} /> : <Products s={s} pt={cur} />}
    </div>
  )
}

const num = (x: number) => x.toLocaleString('en-US')
const mediaSrc = (path: string) => (path.startsWith('http') ? path : `/media/${path}`)
const usdS = (n: number) => `$${n.toFixed(2).replace(/\.00$/, '')}`
function priceCmp(sell: number, price: string | null): { text: string; tone: string } | null {
  if (!price) return null
  const n = price.split('–').map(Number).filter((x) => !Number.isNaN(x))
  if (!n.length) return null
  const lo = Math.min(...n), hi = Math.max(...n)
  if (sell < lo) return { text: `thấp hơn thị trường (${Math.round((100 * (lo - sell)) / lo)}%)`, tone: 'warn' }
  if (sell > hi) return { text: `cao hơn thị trường (+${Math.round((100 * (sell - hi)) / hi)}%)`, tone: 'warn' }
  return { text: 'trong khung giá thị trường', tone: 'ok' }
}
/** Lý do video được liệt kê ở vị trí đó: video đã xếp theo đơn bán 90 ngày giảm dần, nên thứ tự = mức ưu tiên làm ref. */
type VidFilter = 'all' | 'orders' | 'conv' | 'views'
const FILTERS: Array<[VidFilter, string]> = [
  ['all', 'Tất cả (10 video đầu)'],
  ['orders', 'Top 3 nhiều đơn nhất'],
  ['conv', 'Top 3 đơn / 1.000 view cao nhất'],
  ['views', 'Top 3 nhiều view nhất'],
]
const convOf = (y: FmVid) => (y.plays > 0 ? (y.u / y.plays) * 1000 : 0)
/** Lọc video của một sản phẩm: mỗi kiểu lấy tối đa 3 video đứng đầu theo tiêu chí; 'all' giữ nguyên thứ tự (đơn bán giảm dần). */
function pickVids(v: FmVid[], f: VidFilter): FmVid[] {
  if (f === 'all') return v
  const key = f === 'orders' ? (y: FmVid) => y.u : f === 'conv' ? convOf : (y: FmVid) => y.plays
  return v.slice().sort((a, b) => key(b) - key(a) || b.u - a.u).slice(0, 3)
}
function vidReason(y: FmVid, _i: number, _n: number, _f: VidFilter = 'all'): string {
  return `${num(y.u)} đơn / 90 ngày · GMV ${usd(y.gmv)} · ${convOf(y).toFixed(1)} đơn/1.000 view · ${num(y.plays)} view`
}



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
export function ProductDetail({ p, x, onClose }: { p: StoreProduct; x?: FmProdT; onClose: () => void }) {
  const m = p.margin
  const [tab, setTab] = useState<'int' | 'shop'>('int')
  const l = mr.listings[p.id]
  return (
    <Modal title={`${dispId(p.id)}. ${p.name}`} onClose={onClose} wide>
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
          <KV k={`FastMoss ${mr.asof}`}>{x?.pid ? <>
            {x.ft ?? x.name} · {x.shop ?? '—'} · <a href={detailOf(x.pid)} target="_blank" rel="noreferrer"><code>{x.pid}</code></a>
            <div className="note">Giá ${x.price ?? '—'} · đơn 28/90 ngày {x.u28 ?? '—'}/{x.u90 ?? '—'} · GMV 90 {x.g90 === null ? '—' : usd(x.g90)} · đơn tổng {x.to ?? '—'} · rating {x.rating ?? '—'} · video/creator {x.lv ?? '—'}/{x.lc ?? '—'} · ra mắt {x.launch ?? '—'}</div>
          </> : <span className="note">{x?.note ?? 'Chưa có dữ liệu FastMoss'}</span>}</KV>
        </tbody></table></>}
        {tab === 'shop' && <ShopifySplit p={p} l={l} />}
        <div className="rowact"><button className="btn" onClick={onClose}>Đóng</button></div>
      </div>
    </Modal>
  )
}

/** Bảng mapping (chỉ tham chiếu, không gộp): SP đã chốt của store (ảnh, tên, giá bán chốt) ↔ SP tìm được trên FastMoss (giá thị trường, video related). */
function StoreMapping({ store }: { store: HubStore }) {
  const [open, setOpen] = useState<string | null>(null)
  const [flt, setFlt] = useState<VidFilter>('all')
  const [detail, setDetail] = useState<StoreProduct | null>(null)
  const fm = mr.fm[store.id] ?? []
  const list = store.products ?? []
  if (!list.length) return <p className="note">Store chưa có danh sách sản phẩm đã chốt.</p>
  return (
    <div className="stack">
      <p className="note"><b>{list.length} sản phẩm đã chốt</b> (gồm SP cũ và SP mới; Shopify có thể nhiều hơn nếu còn SP sót ngoài danh sách này). ID chuẩn: 2 chữ store + số (WW01…).</p>
      <div className="tabs" role="group" aria-label="Lọc video highlight">
        <span className="note">Lọc video highlight:</span>
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" className={`tab${flt === k ? ' active' : ''}`} aria-pressed={flt === k} onClick={() => setFlt(k)}>{label}</button>
        ))}
      </div>
      <div className="sr-tw">
        <table className="sr-table">
          <thead><tr><th>#</th><th>ID</th><th aria-label="Chi tiết"></th><th>Ảnh</th><th>Sản phẩm đã chốt</th><th>Giá bán chốt</th><th>Giá FastMoss (đề xuất tham chiếu)</th><th>Listing FastMoss tương ứng</th><th>Video related</th></tr></thead>
          <tbody>
            {list.map((p, ri) => {
              const x = fm.find((f) => f.id === p.id)
              const im = p.images.find((i) => i.role === 'main') ?? p.images[0]
              const cmp = x ? priceCmp(p.price_sell_usd, x.price) : null
              const shown = x ? pickVids(x.vids, flt) : []
              const isOpen = flt !== 'all' ? shown.length > 0 : open === p.id
              return [
                <tr key={p.id}>
                  <td>{ri + 1}</td>
                  <td><code><b>{dispId(p.id)}</b></code></td>
                  <td><button type="button" className="btn" title="Xem chi tiết sản phẩm" aria-label={`Xem chi tiết ${p.name}`} onClick={() => setDetail(p)} style={{ padding: '2px 8px' }}>🔍</button></td>
                  <td>{im ? <img className="sr-img" style={{ width: 56, height: 56 }} src={mediaSrc(im.path)} alt={p.name} loading="lazy" /> : <span className="sr-img sr-img-none" style={{ width: 56, height: 56 }}>—</span>}</td>
                  <td className="sr-pn"><b>{dispId(p.id)}. {p.name}</b></td>
                  <td><b>{usdS(p.price_sell_usd)}</b></td>
                  <td>{x?.price ? <>${x.price}{cmp && <div><span className={`badge ${cmp.tone === 'ok' ? 'ok' : 'warn'}`}>{cmp.text}</span></div>}</> : '—'}</td>
                  <td className="sr-pn">{x?.pid ? <><span>{x.ft}</span><div className="note">{x.shop} · <a href={detailOf(x.pid)} target="_blank" rel="noreferrer"><code>{x.pid}</code></a></div></> : <span className="note">{x?.note ?? 'Chưa có dữ liệu FastMoss'}</span>}</td>
                  <td>{x && x.vids.length ? <button type="button" className="mr-fold" aria-expanded={isOpen} onClick={() => flt === 'all' && setOpen(open === p.id ? null : p.id)}><span className="mr-chev" aria-hidden="true">{isOpen ? '▾' : '▸'}</span><b>{shown.length}</b>{x.vt !== null && x.vt > x.vids.length && <span className="note">/{num(x.vt)}</span>}</button> : '—'}</td>
                </tr>,
                isOpen && x && (
                  <tr key={p.id + '-v'}><td colSpan={9}>
                    <table className="sr-table">
                      <thead><tr><th>#</th><th>Creator</th><th>Caption</th><th>Lý do video ở vị trí này</th><th>Link</th></tr></thead>
                      <tbody>{shown.map((y, i) => (
                        <tr key={y.v}><td>{i + 1}</td><td>@{y.h}</td><td className="note">{y.cap}</td><td>{vidReason(y, i, shown.length, flt)}</td><td><a href={`https://www.tiktok.com/@${y.h}/video/${y.v}`} target="_blank" rel="noreferrer">TikTok</a> · <a href={`https://www.fastmoss.com/media-source/video/${y.v}`} target="_blank" rel="noreferrer">FastMoss</a></td></tr>
                      ))}</tbody>
                    </table>
                    {x.vt !== null && x.vt > x.vids.length && <p className="note">Còn trang 2+ chưa lấy (tổng {num(x.vt)} video).</p>}
                  </td></tr>
                ),
              ]
            })}
          </tbody>
        </table>
      </div>
      {detail && <ProductDetail p={detail} x={fm.find((f) => f.id === detail.id)} onClose={() => setDetail(null)} />}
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
