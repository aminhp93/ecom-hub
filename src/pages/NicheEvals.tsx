import { useEffect, useRef, useState } from 'react'
import { useSb } from '../data/sb'
import { groupTabs, latestVersion, nextVersionNo, previewUrl, versionsNewestFirst, type EvalVersion } from '../data/evalVersions'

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
function MdEval({ path, urls }: { path: string; urls: Record<string, string> }) {
  const [md, setMd] = useState<string | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { fetch(`/docs/file?path=${encodeURIComponent(path)}`).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).then(setMd).catch((e) => setErr(String(e))) }, [path])
  const link = urls[path]
  return (
    <div className="ne-gen">
      {err ? <p className="note">Không đọc được nội dung (chỉ có khi chạy dev/preview với thư mục Working trên Drive): {err}</p> : md == null ? <p className="note">Đang đọc…</p> : <Md src={md} />}
      <p className="note">File gốc: {link ? <a href={link} target="_blank" rel="noreferrer">{path}</a> : <code>{path}</code>}</p>
    </div>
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


/** Iframe tự cao đúng bằng nội dung (cùng origin) để trang chỉ có MỘT thanh cuộn dọc, không cuộn lồng nhau. */
function AutoIframe({ src, title }: { src: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [h, setH] = useState(800)
  useEffect(() => {
    const f = ref.current
    if (!f) return
    let ro: ResizeObserver | undefined
    const fit = () => { const d = f.contentDocument; if (d) setH(Math.max(d.documentElement.scrollHeight, d.body?.scrollHeight ?? 0)) }
    const onLoad = () => { fit(); const d = f.contentDocument; if (d?.body) { ro?.disconnect(); ro = new ResizeObserver(fit); ro.observe(d.body) } }
    f.addEventListener('load', onLoad)
    if (f.contentDocument?.readyState === 'complete') onLoad()
    window.addEventListener('resize', fit)
    return () => { f.removeEventListener('load', onLoad); window.removeEventListener('resize', fit); ro?.disconnect() }
  }, [src])
  return <iframe ref={ref} src={src} title={title} scrolling="no" style={{ width: '100%', height: h, display: 'block', border: '1px solid var(--border, #26314a)', borderRadius: 12, background: '#0f1420' }} />
}

/** 5 tab (Amin 06/12/2026): tổng hợp 4 store + từng store. Mỗi tab có nhiều VERSION đánh giá (v1, v2…); chọn version để xem, mặc định là mới nhất. */
function VersionedEvals({ urls, keys, children }: { urls: Record<string, string>; keys: string[]; children?: React.ReactNode }) {
  const q = useSb<EvalVersion>('eval_versions?select=*&order=tab_order.asc,v.desc')
  const tabs = groupTabs(q.data).filter((t) => keys.includes(t.key))
  const [tabKey, setTabKey] = useState('')
  const [pick, setPick] = useState<Record<string, number>>({})
  const [asMd, setAsMd] = useState(false)
  if (q.loading) return <p className="note">Đang đọc danh mục đánh giá…</p>
  if (q.error || !tabs.length) return <p className="note">Không đọc được danh mục đánh giá (Supabase eval_versions){q.error ? `: ${q.error}` : ''}</p>
  const tab = tabs.find((t) => t.key === tabKey) ?? tabs[0]
  const latest = latestVersion(tab)
  const cur: EvalVersion | undefined = tab.versions.find((x) => x.v === pick[tab.key]) ?? latest
  return (
    <section className="ne-card">
      {tabs.length > 1 && <div className="tabs" role="tablist" aria-label="Đánh giá theo tab">
        {tabs.map((t) => <button key={t.key} className="tab" role="tab" aria-selected={tab.key === t.key} onClick={() => setTabKey(t.key)}>{t.name} <span className="note">v{latestVersion(t)?.v ?? '—'}</span></button>)}
      </div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '12px 0' }} role="group" aria-label="Chọn version">
        <b>Version:</b>
        {versionsNewestFirst(tab).map((x) => (
          <button key={x.v} type="button" className="jr-wlbtn" aria-pressed={cur?.v === x.v} onClick={() => setPick({ ...pick, [tab.key]: x.v })} style={cur?.v === x.v ? { fontWeight: 700, textDecoration: 'underline' } : undefined}>
            v{x.v} · {fmtDate(x.evaluated_on)}{x.v === latest?.v ? ' · mới nhất' : ''}
          </button>
        ))}
      </div>
      {cur ? (
        <>
          <p className="note" style={{ margin: '0 0 10px' }}><b>{tab.name} · version v{cur.v}</b> · đánh giá ngày {fmtDate(cur.evaluated_on)}{cur.task_key ? ` · ${cur.task_key}` : ''}{cur.note ? ` · ${cur.note}` : ''}{cur.v !== latest?.v ? ` · (đây là version cũ, mới nhất là v${latest?.v})` : ''}
            · <a href={previewUrl(cur.html_path)} target="_blank" rel="noreferrer">Mở HTML toàn màn hình</a></p>
          <div style={{ display: 'flex', gap: 8, margin: '0 0 10px' }} role="group" aria-label="Chọn dạng hiển thị">
            <button type="button" className="jr-wlbtn" aria-pressed={!asMd} onClick={() => setAsMd(false)} style={!asMd ? { fontWeight: 700, textDecoration: 'underline' } : undefined}>Visualize (HTML)</button>
            <button type="button" className="jr-wlbtn" aria-pressed={asMd} onClick={() => setAsMd(true)} style={asMd ? { fontWeight: 700, textDecoration: 'underline' } : undefined}>Markdown (bản gốc)</button>
          </div>
          {asMd ? <MdEval key={cur.md_path} path={cur.md_path} urls={urls} />
            : <AutoIframe key={cur.html_path} src={previewUrl(cur.html_path)} title={`Đánh giá ${tab.name} v${cur.v}`} />}
          <p className="note">Cả 2 bản đều lưu trên Drive: <code>{cur.md_path}</code> (gốc) · <code>{cur.html_path}</code> (visualize).</p>
        </>
      ) : <p className="note">Chưa có đánh giá cho {tab.name}.</p>}
      <p className="note">Mỗi lần đánh giá lại là một version mới (lần sau của {tab.name} sẽ là <b>v{nextVersionNo(tab)}</b>); version cũ được giữ nguyên để so sánh.</p>
      {tab.key === 'general' ? children : null}
    </section>
  )
}

/** Tab 0 "Đánh giá chung" trong trang chi tiết từng store (Amin 06/12/2026): đúng phần đánh giá của store đó (các version v1, v2…). */
export function StoreEval({ storeId }: { storeId: string }) {
  const urls = useDriveUrls()
  return <div className="stack"><VersionedEvals urls={urls} keys={[storeId]} /></div>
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
      <VersionedEvals urls={urls} keys={['general']}>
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
      </VersionedEvals>
    </div>
  )
}
