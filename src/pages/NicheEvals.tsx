import { useState } from 'react'
import { renderMd } from '../components/mdLite'
import { useSb } from '../data/sb'
import { EVAL_CATEGORIES, groupTabs, latestVersion, nextVersionNo, versionsNewestFirst, type EvalCategory, type EvalVersion } from '../data/evalVersions'

/** Tab "Đánh giá chung" của Market Research (Amin 04/12/2026): mỗi ngành nhiều LẦN đánh giá (lần 1, 2, 3…), lưu theo ngày, để so lần sau với lần trước.
 *  Dữ liệu: Supabase bảng niche_evaluations; file gốc Muse: 1-dropship/docs/danh-gia-nganh/<ngành>/lan-<n>-<ngày>-<ngành>.md. */
interface Ev {
  id: number; niche: string; niche_label: string; store_id: string | null; round: number; evaluated_on: string; saved_at: string; evaluator: string; framework: string | null
  n_stores: number | null; win_pct: number | null; win_lo: number | null; win_hi: number | null; best_lo: number | null; best_hi: number | null; best_model: string | null; top_score: number | null
  band: { strong: number; mid: number; weak: number } | null
  stores: { n: string; s: number; v: string }[] | null; models: { n: string; p: string }[] | null
  conclusion: string | null; next_step: string | null; file_path: string | null; note: string | null
  md_drive_id: string | null; folder_drive_id: string | null; md_content?: string | null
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

/** Mọi tài liệu mở bằng link Drive (Amin 10/12/2026: không đọc file local). */
const driveFile = (id: string | null | undefined) => (id ? `https://drive.google.com/file/d/${id}/view` : '')
const driveFolder = (id: string | null | undefined) => (id ? `https://drive.google.com/drive/folders/${id}` : '')
function DriveLinks({ folder, md, html }: { folder?: string | null; md?: string | null; html?: string | null }) {
  const L = (href: string, t: string) => <a href={href} target="_blank" rel="noreferrer" style={{ marginRight: 14 }}>{t}</a>
  return (
    <p style={{ margin: '8px 0' }}>
      {folder ? L(driveFolder(folder), '📁 Mở thư mục Drive') : null}
      {html ? L(driveFile(html), 'Mở HTML (Drive)') : null}
      {md ? L(driveFile(md), 'Mở Markdown (Drive)') : null}
      {!folder && !md && !html ? <span className="note">Chưa có link Drive.</span> : null}
    </p>
  )
}

function Detail({ e }: { e: Ev }) {
  return (
    <div className="ne-detail">
      {e.conclusion && <p><b>Kết luận:</b> {e.conclusion}</p>}
      {e.models?.length ? <><h4>% win theo mô hình con</h4><table className="jr-tbl"><thead><tr><th>Mô hình</th><th>% win</th></tr></thead><tbody>{e.models.map((m, i) => <tr key={i}><td>{m.n}</td><td>{m.p}</td></tr>)}</tbody></table></> : null}
      {e.stores?.length ? <><h4>Điểm từng store /35</h4><table className="jr-tbl"><thead><tr><th>Store</th><th>Điểm</th><th>Verdict</th></tr></thead><tbody>{e.stores.map((s, i) => <tr key={i}><td>{s.n}</td><td>{s.s}</td><td>{s.v}</td></tr>)}</tbody></table></> : null}
      {e.next_step && <p><b>Bước tiếp (chờ Amin quyết):</b> {e.next_step}</p>}
      <p className="note">{e.note}</p>
      {e.md_content ? <details><summary>Xem tài liệu đầy đủ (Markdown)</summary><div className="ne-gen">{renderMd(e.md_content)}</div></details> : <DriveLinks folder={e.folder_drive_id} md={e.md_drive_id} />}
      <p className="note">Người đánh giá: {e.evaluator} · Khung: {e.framework} · Lưu vào hub {fmtTime(e.saved_at)}</p>
    </div>
  )
}


/** Nội dung một version. HTML nằm trong repo store-hub (public/danh-gia/..., Amin 11/12/2026: Drive không xem trước được HTML) và mở thẳng trong khung;
 *  Markdown (bản gốc) lấy từ eval_versions.md_content nếu đã nạp, không thì mở bằng link Drive. */
const repoHtml = (p?: string | null) => (p && p.startsWith('public/') ? p.slice('public'.length) : '')
function EvalDoc({ id, htmlPath, fallback }: { id: number; htmlPath?: string | null; fallback: React.ReactNode }) {
  const q = useSb<{ md_content: string | null; html_content: string | null }>(`eval_versions?id=eq.${id}&select=md_content,html_content`)
  const [asMd, setAsMd] = useState(false)
  if (q.loading) return <p className="note">Đang đọc nội dung đánh giá…</p>
  const d = q.data[0]
  const src = repoHtml(htmlPath)
  const hasHtml = !!(src || d?.html_content)
  if (!d || (!hasHtml && !d.md_content)) return <>{<p className="note">Version này chưa có file HTML trong codebase.</p>}{fallback}</>
  const showMd = (asMd && !!d.md_content) || !hasHtml
  const btn = (on: boolean, t: string, f: () => void) => <button type="button" className="jr-wlbtn" aria-pressed={on} onClick={f} style={on ? { fontWeight: 700, textDecoration: 'underline' } : undefined}>{t}</button>
  const frame = { width: '100%', height: '82vh', border: '1px solid var(--border, #26314a)', borderRadius: 12, background: '#fff' }
  return (
    <>
      <div style={{ display: 'flex', gap: 8, margin: '0 0 10px', flexWrap: 'wrap', alignItems: 'center' }}>
        {hasHtml ? btn(!showMd, 'Visualize (HTML)', () => setAsMd(false)) : null}
        {d.md_content ? btn(showMd, 'Markdown (bản gốc)', () => setAsMd(true)) : null}
        {src ? <a href={src} target="_blank" rel="noreferrer">Mở HTML ở tab mới ↗</a> : null}
      </div>
      {showMd
        ? <div className="ne-gen">{renderMd(d.md_content ?? '')}</div>
        : src
          ? <iframe title={`Đánh giá ${id}`} src={src} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" style={frame} />
          : <iframe title={`Đánh giá ${id}`} srcDoc={d.html_content ?? ''} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" style={frame} />}
      {!d.md_content ? fallback : null}
    </>
  )
}

/** 5 tab (Amin 06/12/2026): tổng hợp 4 store + từng store. Mỗi tab có nhiều VERSION đánh giá (v1, v2…); chọn version để xem, mặc định là mới nhất. */
function VersionedEvals({ keys, category, children }: { keys?: string[]; category?: EvalCategory; children?: React.ReactNode }) {
  const q = useSb<EvalVersion>('eval_versions?select=id,category,tab_key,tab_label,tab_order,v,evaluated_on,task_key,note,md_path,html_path,md_drive_id,html_drive_id,folder_drive_id&order=tab_order.asc,v.desc')
  const tabs = groupTabs(q.data.filter((r) => !category || (r.category ?? 'general') === category)).filter((t) => !keys || keys.includes(t.key))
  const [tabKey, setTabKey] = useState('')
  const [pick, setPick] = useState<Record<string, number>>({})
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
</p>
          <EvalDoc key={cur.id} id={cur.id} htmlPath={cur.html_path} fallback={<DriveLinks folder={cur.folder_drive_id} md={cur.md_drive_id} html={repoHtml(cur.html_path) ? null : cur.html_drive_id} />} />
        </>
      ) : <p className="note">Chưa có đánh giá cho {tab.name}.</p>}
      <p className="note">Mỗi lần đánh giá lại là một version mới (lần sau của {tab.name} sẽ là <b>v{nextVersionNo(tab)}</b>); version cũ được giữ nguyên để so sánh.</p>
      {tab.key === 'general' ? children : null}
    </section>
  )
}

/** Tab 0 "Đánh giá chung" trong trang chi tiết từng store (Amin 06/12/2026): đúng phần đánh giá của store đó (các version v1, v2…). */
export function StoreEval({ storeId }: { storeId: string }) {
  // 4 loại như trang Đánh giá chung (Amin 11/12/2026). Loại "chung" = các version riêng của store; 3 loại còn lại hiện bản tổng hợp 4 store (chưa có bản riêng từng store).
  const [cat, setCat] = useState<EvalCategory>('general')
  const info = EVAL_CATEGORIES.find((c) => c.key === cat) ?? EVAL_CATEGORIES[0]
  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Loại đánh giá">
        {EVAL_CATEGORIES.map((c, i) => <button key={c.key} className="tab" role="tab" aria-selected={cat === c.key} onClick={() => setCat(c.key)}>{i + 1}. {c.label}</button>)}
      </div>
      <p className="note" style={{ margin: 0 }}>{info.hint}{cat !== 'general' ? ' Đây là bản tổng hợp chung cho 4 store.' : ''}</p>
      {cat === 'general' ? <VersionedEvals key={cat} keys={[storeId]} /> : <VersionedEvals key={cat} category={cat} />}
    </div>
  )
}

export function NicheEvals() {
  const q = useSb<Ev>('niche_evaluations?select=*&order=niche.asc,round.asc')
  const [open, setOpen] = useState<number | null>(null)
  const [cat, setCat] = useState<EvalCategory>('general')
  if (q.loading) return <p className="note">Đang đọc đánh giá ngành…</p>
  if (q.error) return <p className="note">Không đọc được đánh giá ngành: {q.error}</p>
  const niches = [...new Set(q.data.map((e) => e.niche))].filter((n) => n !== 'chung')
  const catInfo = EVAL_CATEGORIES.find((c) => c.key === cat) ?? EVAL_CATEGORIES[0]
  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Loại đánh giá">
        {EVAL_CATEGORIES.map((c, i) => <button key={c.key} className="tab" role="tab" aria-selected={cat === c.key} onClick={() => setCat(c.key)}>{i + 1}. {c.label}</button>)}
      </div>
      <p className="note" style={{ margin: 0 }}>{catInfo.hint} Mỗi loại có version riêng (v1, v2…), version cũ giữ nguyên để so sánh.</p>
      {cat !== 'general' ? <VersionedEvals key={cat} category={cat} /> : (
      <VersionedEvals category="general" keys={['general']}>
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
                  open === e.id && <tr key={e.id + 'd'}><td colSpan={9}><Detail e={e} /></td></tr>,
                ]
              })}</tbody>
            </table></div>
          </section>
        )
      })}
      </details>
      </VersionedEvals>
      )}
    </div>
  )
}
