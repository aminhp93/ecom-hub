import { useCallback, useEffect, useMemo, useState } from 'react'
import { taskRepo } from '../data/taskRepo'
import { TASK_STATUS_ORDER } from '../data/taskTypes'
import type { Task, TaskDetail, TaskSections, TaskLink, WorklogItem } from '../data/taskTypes'

/** Trang Task (Amin 2026-11-29): bảng cột trạng thái giống Jira + chi tiết #/tasks/<KEY>. Nguồn Jira, chỉ đọc. */
const PAGE = 20
const PROJECTS = ['KAN', 'GA', 'GEN']
const SECTIONS: [keyof TaskSections, string][] = [
  ['objective', 'Mục tiêu'], ['status', 'Tình hình'], ['open', 'Còn mở'], ['input', 'Input'], ['requirement', 'Requirement'],
  ['progress', 'Progress'], ['output', 'Output'], ['verify', 'Verify'], ['worklog', 'Worklog'],
]
const fmt = (iso: string | null) => (iso ? iso.slice(0, 10) : '—')
const fmtTime = (iso: string | null) => (iso ? iso.slice(0, 16).replace('T', ' ') : 'chưa có dữ liệu')
const tone = (s: string | null) => (s === 'Done' ? 'ok' : s === 'In Progress' ? 'warn' : 'idle')
const errText = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e)
  return /429/.test(m) ? `Jira đang giới hạn tần suất (429). Thử lại sau ít phút. ${m}` : `Không tải được từ Jira: ${m}. Trang này chỉ chạy khi web có cầu nối Jira ở server (dev/preview) và .env.local có JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN; bản deploy tĩnh không có.`
}

export const taskKey = (): string | null => {
  const m = window.location.hash.match(/^#\/tasks\/((?:KAN|GA|GEN)-\d+)$/)
  return m ? m[1] : null
}

function Board() {
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [err, setErr] = useState('')
  const [ms, setMs] = useState<number | null>(null)
  const [at, setAt] = useState('')
  const [q, setQ] = useState('')
  const [proj, setProj] = useState('')
  const [shown, setShown] = useState<Record<string, number>>({})

  const load = useCallback(async () => {
    setErr(''); setTasks(null)
    const t0 = performance.now()
    try { const l = await taskRepo.listTasks(); setTasks(l); setMs(Math.round(performance.now() - t0)); setAt(new Date().toLocaleTimeString('vi-VN')) } catch (e) { setErr(errText(e)) }
  }, [])
  useEffect(() => { void load() }, [load])

  const cols = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = (tasks ?? []).filter((t) => (!proj || t.key.startsWith(proj + '-')) && (!needle || t.key.toLowerCase().includes(needle) || t.summary.toLowerCase().includes(needle)))
    const known = new Set<string>(TASK_STATUS_ORDER)
    const names = [...TASK_STATUS_ORDER as string[], ...[...new Set(list.map((t) => t.status ?? ''))].filter((s) => s && !known.has(s))]
    return names.map((s) => ({ s, items: list.filter((t) => t.status === s).sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? '')) }))
  }, [tasks, q, proj])

  return (
    <>
      <div className="bar">
        <h1>Task</h1>
        <span className="note">{tasks ? `${tasks.length} task từ Jira` : 'Đang tải…'}{ms !== null ? ` · tải ${ms} ms lúc ${at}` : ''}</span>
        <span className="sp" />
        <input className="tk-q" placeholder="Tìm theo key hoặc tiêu đề" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm task" />
        <select className="tk-q" value={proj} onChange={(e) => setProj(e.target.value)} aria-label="Lọc project">
          <option value="">Mọi project</option>
          {PROJECTS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <button className="btn" onClick={() => void load()} disabled={!tasks && !err}>Làm mới</button>
      </div>
      {err && <div className="card"><p className="tk-err" role="alert">{err}</p></div>}
      {!tasks && !err && <p className="note">Đang tải từ Jira…</p>}
      {tasks && (
        <div className="tk-board">
          {cols.map(({ s, items }) => {
            const n = shown[s] ?? (s === 'Done' ? PAGE : items.length)
            return (
              <section key={s} className="tk-col" aria-label={s}>
                <h2 className="tk-h">{s} <span className="note">{items.length}</span></h2>
                {items.length === 0 && <p className="note">Không có</p>}
                {items.slice(0, n).map((t) => (
                  <a key={t.key} className="tk-card" href={`#/tasks/${t.key}`}>
                    <span className="mono">{t.key}</span>
                    <b>{t.summary}</b>
                    <span className="tk-meta">{t.issuetype ?? '—'}{t.assignee ? ` · ${t.assignee}` : ''} · {fmt(t.updated)}</span>
                  </a>
                ))}
                {items.length > n && <button className="btn" onClick={() => setShown({ ...shown, [s]: n + PAGE })}>Xem thêm ({items.length - n})</button>}
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}

const Missing = () => <p className="note">chưa có</p>

function LinkList({ links }: { links: { label: string; url: string }[] }) {
  const kind = (u: string) => (/\/folders\//.test(u) ? 'thư mục' : /drive\.google\.com|docs\.google\.com/.test(u) ? 'file' : 'link')
  return (
    <ul className="tk-links">
      {links.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label || l.url} ↗</a> <span className="note">({kind(l.url)})</span></li>)}
    </ul>
  )
}

const NODATA = 'chưa có dữ liệu'
const evText = (e: unknown) => (typeof e === 'string' ? e : JSON.stringify(e))
const tz = (iso: string | null) => (iso ? `${iso.slice(0, 10)} ${iso.slice(11, 16)} (${iso.slice(19) || '+07:00'})` : NODATA)
/** Ô chữ gọn: rút ngắn, bấm mở xem đủ (details), hover xem đủ (title). Null hiện "chưa có dữ liệu". */
function Clip({ text, max = 80 }: { text: string | null | undefined; max?: number }) {
  if (!text) return <span className="note">{NODATA}</span>
  if (text.length <= max) return <span>{text}</span>
  return <details className="tk-clip" title={text}><summary>{text.slice(0, max)}…</summary><span>{text}</span></details>
}
function Evidence({ items }: { items: unknown[] }) {
  if (!Array.isArray(items) || !items.length) return <span className="note">{NODATA}</span>
  return (
    <ul className="tk-ev">
      {items.map((e, i) => {
        const t = evText(e)
        const url = t.match(/https?:\/\/\S+/)?.[0]
        return <li key={i} title={t}>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{(t.length > 60 ? t.slice(0, 60) + '…' : t)} ↗</a> : <Clip text={t} />}</li>
      })}
    </ul>
  )
}

type SortKey = 'action' | 'status' | 'updated_at' | 'date' | 'actor' | 'section'
function Worklog({ items }: { items: WorklogItem[] }) {
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: 'updated_at', dir: -1 })
  const val = (w: WorklogItem, k: SortKey): string => (k === 'section' ? (w.section_name ?? w.session_name ?? '') : k === 'updated_at' ? (w.updated_at ?? w.started_at ?? '') : String(w[k] ?? ''))
  const rows = useMemo(() => items.slice().sort((a, b) => sort.dir * val(a, sort.k).localeCompare(val(b, sort.k))), [items, sort])
  if (!items.length) return <p className="note">{NODATA}</p>
  const th = (k: SortKey, label: string) => (
    <th aria-sort={sort.k === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button className="tk-th" onClick={() => setSort({ k, dir: sort.k === k ? (sort.dir === 1 ? -1 : 1) : k === 'action' || k === 'actor' || k === 'section' ? 1 : -1 })}>{label}{sort.k === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button>
    </th>
  )
  return (
    <div className="scroll tk-wscroll">
      <table className="tk-wt">
        <thead><tr>{th('action', 'Việc')}{th('status', 'Trạng thái')}{th('updated_at', 'Cập nhật')}{th('date', 'Ngày')}{th('actor', 'Actor')}{th('section', 'Phần / phiên')}<th>Evidence</th><th>Verify</th><th>Next / blocker</th></tr></thead>
        <tbody>
          {rows.map((w) => (
            <tr key={w.item_id}>
              <td data-label="Việc"><b className="tk-act"><Clip text={w.action} max={140} /></b><div className="mono note">{w.item_id}</div></td>
              <td data-label="Trạng thái"><span className="pill idle">{w.status}</span></td>
              <td data-label="Cập nhật" className="mono">{tz(w.updated_at ?? w.started_at)}</td>
              <td data-label="Ngày" className="mono">{w.date ?? NODATA}</td>
              <td data-label="Actor">{w.actor || NODATA}</td>
              <td data-label="Phần / phiên">{w.section_name || w.session_name ? <>{w.section_name ?? ''}{w.section_name && w.session_name ? <br /> : null}<span className="note">{w.session_name ?? ''}</span></> : <span className="note">{NODATA}</span>}</td>
              <td data-label="Evidence"><Evidence items={w.evidence} /></td>
              <td data-label="Verify"><Clip text={w.verify} /></td>
              <td data-label="Next / blocker"><Clip text={w.next_or_blocker} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Detail({ k }: { k: string }) {
  const [d, setD] = useState<TaskDetail | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    setD(null); setErr('')
    taskRepo.getTask(k).then((x) => live && setD(x), (e) => live && setErr(errText(e)))
    return () => { live = false }
  }, [k])
  const linksOf = (sec: string): TaskLink[] => d?.links.filter((l) => l.section === sec) ?? []

  return (
    <>
      <div className="crumb"><a href="#/tasks">Task</a><span>›</span><span>{k}</span></div>
      {err && <div className="card"><p className="tk-err" role="alert">{err}</p></div>}
      {!d && !err && <p className="note">Đang tải {k} từ Jira…</p>}
      {d && (
        <>
          <div className="head"><div className="grow">
            <h1>{d.summary}</h1>
            <div className="bar"><span className="mono">{d.key}</span><span className={`pill ${tone(d.status as string)}`}>{d.status}</span><span className="note">{d.issuetype ?? '—'} · cập nhật {fmt(d.updated)}{d.assignee ? ` · ${d.assignee}` : ''}{d.parent ? ` · thuộc ${d.parent}` : ''}</span>
              <a href={d.url} target="_blank" rel="noopener noreferrer">Mở trên Jira ↗</a></div>
          </div></div>
          <div className="stack">
            {SECTIONS.map(([id, label]) => {
              const s = d.sections[id]
              const ls = s ? s.links : []
              return (
                <div key={id} className="card">
                  <h3>{label}</h3>
                  {s && (s.text.length || ls.length) ? (
                    <>
                      {s.text.length > 0 && <div className="note full">{s.text.join('\n')}</div>}
                      {ls.length > 0 && <LinkList links={ls} />}
                    </>
                  ) : id === 'worklog' && d.worklog.length ? null : <Missing />}
                  {id === 'worklog' && <Worklog items={d.worklog} />}
                </div>
              )
            })}
            {d.unparsed.length > 0 && (
              <div className="card"><h3>Mô tả (ngoài các mục trên)</h3><div className="note full">{d.unparsed.join('\n')}</div></div>
            )}
            {d.links.length > 0 && !SECTIONS.some(([id]) => d.sections[id]?.links.length) && <div className="card"><h3>Link</h3><LinkList links={d.links} /></div>}
            <div className="card">
              <h3>Comment mới nhất ({d.commentTotal})</h3>
              {d.comments.length === 0 && <p className="note">chưa có</p>}
              {d.comments.slice(0, 3).map((c) => (
                <div key={c.id}><p className="note">{c.author} · {fmtTime(c.created)}</p><div className="note full">{c.text.slice(0, 1200)}</div></div>
              ))}
            </div>
            <p className="note">Dữ liệu chỉ đọc từ Jira. {linksOf('input').length + linksOf('output').length} link Input/Output.</p>
          </div>
        </>
      )}
    </>
  )
}

export function Tasks() {
  const [, tick] = useState(0)
  useEffect(() => { const on = () => tick((t) => t + 1); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on) }, [])
  const k = taskKey()
  return k ? <Detail k={k} /> : <Board />
}
