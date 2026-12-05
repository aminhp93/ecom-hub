import { useEffect, useState } from 'react'
import { useSb } from '../data/sb'

/** Tab "Đánh giá chung" của Market Research (Amin 04/12/2026): mỗi ngành nhiều LẦN đánh giá (lần 1, 2, 3…), lưu theo ngày, để so lần sau với lần trước.
 *  Dữ liệu: Supabase bảng niche_evaluations; file gốc Muse: 1-dropship/docs/danh-gia-nganh/<ngành>/lan-<n>-<ngày>-<ngành>.md. */
interface Ev {
  id: number; niche: string; niche_label: string; store_id: string | null; round: number; evaluated_on: string; saved_at: string; evaluator: string; framework: string | null
  n_stores: number | null; win_pct: number | null; win_lo: number | null; win_hi: number | null; best_lo: number | null; best_hi: number | null; best_model: string | null; top_score: number | null
  band: { strong: number; mid: number; weak: number } | null
  stores: { n: string; s: number; v: string }[] | null; models: { n: string; p: string }[] | null
  conclusion: string | null; next_step: string | null; file_path: string | null; note: string | null
}
const STORE_NAME: Record<string, string> = { whiskerwall: 'WhiskerWall', aquanest: 'AquaNest', heartbond: 'HeartBond', gracecanvas: 'GraceCanvas' }
const fmtDate = (d: string) => d.split('-').reverse().join('/')
const fmtTime = (t: string) => new Date(t).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const rng = (e: Ev) => (e.win_lo != null && e.win_hi != null ? `${e.win_lo}–${e.win_hi}%` : '')
const best = (e: Ev) => (e.best_lo != null ? (e.best_lo === e.best_hi ? `~${e.best_lo}%` : `~${e.best_lo}–${e.best_hi}%`) : '—')
const delta = (cur: number | null, prev: number | null | undefined) => {
  if (cur == null || prev == null) return <span className="note">—</span>
  const d = cur - prev
  return <b className={d > 0 ? 'ne-up' : d < 0 ? 'ne-down' : ''}>{d > 0 ? '+' : ''}{d}</b>
}

function useDriveUrls(): Record<string, string> {
  const [m, setM] = useState<Record<string, string>>({})
  useEffect(() => {
    fetch('/docs/tree').then((r) => r.json()).then((j: { items: { path: string; url: string }[] }) => setM(Object.fromEntries(j.items.filter((i) => i.url).map((i) => [i.path, i.url])))).catch(() => undefined)
  }, [])
  return m
}


const GEN_PATH = '1-dropship/docs/danh-gia-nganh/chung/lan-1-2026-12-04-chung.md'
const inline = (t: string) => t.split(/(\*\*[^*]+\*\*)/g).map((x, i) => (x.startsWith('**') ? <b key={i}>{x.slice(2, -2)}</b> : x))
/** Markdown tối giản: #/##/### , gạch đầu dòng, danh sách số, blockquote, đoạn. */
function Md({ src }: { src: string }) {
  const out: React.ReactNode[] = []
  let list: { ord: boolean; items: string[] } | null = null
  const flush = () => { if (list) { const L = list; out.push(L.ord ? <ol key={out.length}>{L.items.map((x, i) => <li key={i}>{inline(x)}</li>)}</ol> : <ul key={out.length}>{L.items.map((x, i) => <li key={i}>{inline(x)}</li>)}</ul>); list = null } }
  for (const raw of src.split('\n')) {
    const l = raw.trimEnd(); let m: RegExpMatchArray | null
    if ((m = l.match(/^[-*] (.*)/))) { if (!list || list.ord) { flush(); list = { ord: false, items: [] } } list.items.push(m[1]); continue }
    if ((m = l.match(/^\d+\. (.*)/))) { if (!list || !list.ord) { flush(); list = { ord: true, items: [] } } list.items.push(m[1]); continue }
    flush()
    if (!l.trim()) continue
    if ((m = l.match(/^(#{1,3}) (.*)/))) { const H = (m[1].length === 1 ? 'h2' : m[1].length === 2 ? 'h3' : 'h4') as 'h2'; out.push(<H key={out.length}>{inline(m[2])}</H>); continue }
    if ((m = l.match(/^> (.*)/))) { out.push(<blockquote key={out.length}>{inline(m[1])}</blockquote>); continue }
    out.push(<p key={out.length}>{inline(l)}</p>)
  }
  flush()
  return <>{out}</>
}
function GeneralEval({ urls }: { urls: Record<string, string> }) {
  const [md, setMd] = useState<string | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { fetch(`/docs/file?path=${encodeURIComponent(GEN_PATH)}`).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).then(setMd).catch((e) => setErr(String(e))) }, [])
  const link = urls[GEN_PATH]
  return (
    <section className="ne-card ne-gen">
      {err ? <p className="note">Không đọc được tổng kết chung (chỉ có khi chạy dev/preview với thư mục Working trên Drive): {err}</p> : md == null ? <p className="note">Đang đọc tổng kết chung…</p> : <Md src={md} />}
      <p className="note">Lần 1 · 04/12/2026 · File gốc: {link ? <a href={link} target="_blank" rel="noreferrer">{GEN_PATH}</a> : <code>{GEN_PATH}</code>}</p>
    </section>
  )
}

function Detail({ e, urls }: { e: Ev; urls: Record<string, string> }) {
  const link = e.file_path ? urls[e.file_path] : ''
  return (
    <div className="ne-detail">
      {e.conclusion && <p><b>Kết luận:</b> {e.conclusion}</p>}
      {e.models?.length ? <><h4>% win theo mô hình con</h4><table className="jr-tbl"><thead><tr><th>Mô hình</th><th>% win</th></tr></thead><tbody>{e.models.map((m, i) => <tr key={i}><td>{m.n}</td><td>{m.p}</td></tr>)}</tbody></table></> : null}
      {e.stores?.length ? <><h4>Điểm từng store /35</h4><table className="jr-tbl"><thead><tr><th>Store</th><th>Điểm</th><th>Verdict</th></tr></thead><tbody>{e.stores.map((s, i) => <tr key={i}><td>{s.n}</td><td>{s.s}</td><td>{s.v}</td></tr>)}</tbody></table></> : null}
      {e.next_step && <p><b>Bước tiếp (chờ Amin quyết):</b> {e.next_step}</p>}
      <p className="note">{e.note}</p>
      <p className="note">File gốc: {link ? <a href={link} target="_blank" rel="noreferrer">{e.file_path}</a> : <code>{e.file_path}</code>} · Người đánh giá: {e.evaluator} · Khung: {e.framework} · Lưu vào hub {fmtTime(e.saved_at)}</p>
    </div>
  )
}


const STORE_EVALS: { key: string; name: string; html?: string; meta?: string }[] = [
  { key: 'aquanest', name: 'AquaNest', html: '/danh-gia/aquanest.html', meta: 'Lần 1 · 05/12/2026 · KAN-165' },
  { key: 'whiskerwall', name: 'WhiskerWall', html: '/danh-gia/whiskerwall.html', meta: 'Lần 1 · 05/12/2026 · KAN-168' },
  { key: 'heartbond', name: 'HeartBond', html: '/danh-gia/heartbond.html', meta: 'Lần 1 · 05/12/2026 · KAN-169' },
  { key: 'gracecanvas', name: 'GraceCanvas', html: '/danh-gia/gracecanvas.html', meta: 'Lần 1 · 05/12/2026 · KAN-166' },
]
/** Đánh giá riêng từng store (Amin/Andrew 05/12/2026): mỗi store một trang HTML tĩnh trong public/danh-gia/<store>.html, file markdown gốc lưu trên Drive tại 1-dropship/docs/danh-gia-nganh/<store>/. */
function StoreEvals() {
  const [sel, setSel] = useState('aquanest')
  const cur = STORE_EVALS.find((s) => s.key === sel) ?? STORE_EVALS[0]
  return (
    <section className="ne-card">
      <h3>Đánh giá từng store</h3>
      <p className="note">Mỗi store một bản đánh giá riêng dạng HTML tĩnh (file markdown gốc lưu kèm trên Drive). Chọn store để xem; store chưa có bản đánh giá sẽ bổ sung ở các lần sau.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0 14px' }}>
        {STORE_EVALS.map((s) => (
          <button key={s.key} type="button" className="jr-wlbtn" onClick={() => setSel(s.key)} style={sel === s.key ? { fontWeight: 700, textDecoration: 'underline' } : undefined}>{s.name}{s.html ? '' : ' (chưa có)'}</button>
        ))}
      </div>
      {cur.html ? (
        <>
          <p className="note">{cur.meta} · <a href={cur.html} target="_blank" rel="noreferrer">Mở toàn màn hình</a></p>
          <iframe src={cur.html} title={`Đánh giá ${cur.name}`} style={{ width: '100%', height: 1500, border: '1px solid var(--border, #26314a)', borderRadius: 12, background: '#0f1420' }} />
        </>
      ) : (
        <p className="note">Chưa có đánh giá cho {cur.name}.</p>
      )}
    </section>
  )
}

export function NicheEvals() {
  const q = useSb<Ev>('niche_evaluations?select=*&order=niche.asc,round.asc')
  const urls = useDriveUrls()
  const [open, setOpen] = useState<number | null>(null)
  if (q.loading) return <p className="note">Đang đọc đánh giá ngành…</p>
  if (q.error) return <p className="note">Không đọc được đánh giá ngành: {q.error}</p>
  const niches = [...new Set(q.data.map((e) => e.niche))].filter((n) => n !== 'chung')
  return (
    <div className="stack">
      <GeneralEval urls={urls} />
      <StoreEvals />
      <details className="ne-hist"><summary><b>Lịch sử đánh giá từng ngành theo lần (lần 1, 2, 3…)</b></summary>
      <p className="note">Mỗi ngành được đánh giá nhiều lần (lần 1, 2, 3…), lưu theo ngày để so lần sau với lần trước. Cột Δ là chênh với lần trước của cùng ngành. % win là ước tính của người đánh giá, không phải dự báo doanh thu.</p>
      {niches.map((n) => {
        const rows = q.data.filter((e) => e.niche === n)
        const first = rows[0]
        return (
          <section key={n} className="ne-card">
            <h3>{first.niche_label} {first.store_id && <span className="note">· store của mình: {STORE_NAME[first.store_id] ?? first.store_id} (suy luận)</span>}</h3>
            <div className="jr-wrap"><table className="jr-tbl">
              <thead><tr><th>Lần</th><th>Ngày</th><th>Store</th><th>% win</th><th>Δ</th><th>Tốt nhất</th><th>Điểm max</th><th>Δ</th><th></th></tr></thead>
              <tbody>{rows.map((e, i) => {
                const p = rows[i - 1]
                return [
                  <tr key={e.id}>
                    <td><b>Lần {e.round}</b></td><td>{fmtDate(e.evaluated_on)}</td><td>{e.n_stores ?? '—'}</td>
                    <td><b>~{e.win_pct}%</b> <span className="note">({rng(e)})</span></td><td>{delta(e.win_pct, p?.win_pct)}</td>
                    <td>{best(e)}</td><td>{e.top_score ?? '—'}</td><td>{delta(e.top_score, p?.top_score)}</td>
                    <td><button type="button" className="jr-wlbtn" onClick={() => setOpen(open === e.id ? null : e.id)}>{open === e.id ? 'Ẩn' : 'Chi tiết'}</button></td>
                  </tr>,
                  open === e.id && <tr key={e.id + 'd'}><td colSpan={9}><Detail e={e} urls={urls} /></td></tr>,
                ]
              })}</tbody>
            </table></div>
          </section>
        )
      })}
      </details>
    </div>
  )
}
