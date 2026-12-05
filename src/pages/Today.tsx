import { useMemo, useState, type ReactNode } from 'react'
import { useSb } from '../data/sb'
import { WorklogCards } from '../components/WorklogPanel'
import { SessionJournal } from '../components/SessionJournal'
import { AllWorklog } from '../components/AllWorklog'
import { TimelinePlan } from '../components/TimelinePlan'
import { DashAside } from './Dashboard'
import { Modal } from '../components/Modal'
import type { TodayDay, TodayIdea, TodayItem, YTask } from '../data/todayTypes'

/** Tab "Hôm nay" (Morning Overview, KAN-117). Dữ liệu: bảng Supabase `today_plans` (mỗi ngày một dòng). */

const JIRA = 'https://phamsworkspace-42448765.atlassian.net/browse/'
const WD = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
const fmtDate = (s: string) => `${WD[new Date(`${s}T00:00:00`).getDay()]}, ${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

function Key({ k, solid }: { k: string; solid?: boolean }) {
  return <a className={solid ? 'td-key solid' : 'td-key'} href={JIRA + encodeURIComponent(k)} target="_blank" rel="noreferrer" title={`Mở ${k} trên Jira`}>{k}</a>
}

function Sec({ count, children, className = '', phase, hint, id }: { title?: string; count?: number; children: ReactNode; className?: string; phase?: 0 | 1 | 2 | 3 | 4; hint?: string; id?: string }) {
  return (
    <section id={id} className={`td-sec ${phase !== undefined ? `td-ph td-ph${phase} ` : ''}${className}`}>
      {count !== undefined && <p className="td-hint"><span className="td-n">{count}</span></p>}
      {hint && <p className="td-hint">{hint}</p>}
      <div className="td-body">{children}</div>
    </section>
  )
}

function Row({ it, tone }: { it: TodayItem; tone?: 'ok' | 'bad' }) {
  return (
    <li className={`td-row ${tone ? 't-' + tone : ''}`} title={it.t}>
      <span className="td-mark" aria-hidden="true">{tone === 'ok' ? '✓' : tone === 'bad' ? '!' : '•'}</span>
      <span className="td-txt">{it.s ?? it.t}{it.key && <> <Key k={it.key} /></>}</span>
    </li>
  )
}

function Group({ label, items, tone }: { label: string; items: TodayItem[]; tone?: 'ok' | 'bad' }) {
  return (
    <div className="td-grp">
      <h3 className={tone ? 't-' + tone : ''}>{label} <span className="td-n">{items.length}</span></h3>
      {items.length ? <ul>{items.map((it, i) => <Row key={i} it={it} tone={tone} />)}</ul> : <p className="note">Không có.</p>}
    </div>
  )
}

const YSTATE = { done: 'Đã xong', doing: 'Đang dở', blocked: 'Vướng', idle: 'Không tiến triển' } as const

/** Summary theo task: cùng khung bảng với Nhật ký phiên (Amin 29/11): Task | Hôm qua đã làm | Còn dở / chờ. */
interface WlRow { task_key: string; actor: string | null; action: string | null; started_at: string | null; updated_at: string | null }
const WL_NAME = (a: string | null) => { const x = (a ?? '').replace(/^agent:/i, ''); return /^claude/i.test(x) ? 'Claude' : !x || /^unknown$/i.test(x) ? 'Không rõ' : x }
/** Tách chữ dài thành các ý chính (chỉ ở phần hiển thị, không sửa database): cắt ở dấu ';' và ở câu mới. */
const WL_POINTS = (a: string | null) => (a ?? '').split(/;\s+|\.\s+(?=[A-ZÀ-Ỹ])|\s+→\s+(?=[A-ZÀ-Ỹ])/).map((t) => t.trim().replace(/\.$/, '')).filter(Boolean)
const WL_TIME = (r: WlRow) => r.started_at ?? r.updated_at ?? ''
/** Workload = bảng Việc | Ai | Thời gian, xếp theo thời gian; đọc từ Supabase v_worklog_latest (nguồn nhật ký duy nhất). */
function Workload({ rows }: { rows: WlRow[] }) {
  if (!rows.length) return <p className="note">Không có dòng worklog.</p>
  const sorted = [...rows].sort((x, y) => WL_TIME(x).localeCompare(WL_TIME(y)))
  const fmt = (t: string) => t ? new Date(t).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
  return (
    <table className="jw-tbl">
      <thead><tr><th>Việc</th><th>Ai</th><th>Thời gian</th></tr></thead>
      <tbody>{sorted.map((r, i) => { const a = WL_NAME(r.actor); return (
        <tr key={i}><td><ul className="jw-ul">{WL_POINTS(r.action).map((t, k) => <li key={k}>{t}</li>)}</ul></td><td><b className={'jw-' + a.toLowerCase()}>{a}</b></td><td className="jw-time">{fmt(WL_TIME(r))}</td></tr>
      ) })}</tbody>
    </table>
  )
}

function YesterdayTasks({ tasks, wl }: { tasks: YTask[]; wl: WlRow[] }) {
  const [open, setOpen] = useState<YTask | null>(null)
  // Mỗi ý một mảng màu nhạt (đã làm: 5 màu xoay vòng; còn dở: vàng; vướng: đỏ); từ khóa trước dấu ':' in đậm để quét nhanh.
  const list = (a: string[], cls = '', tone?: 'warn' | 'bad') => <ul className={'jr-ck jr-tint ' + cls}>{a.map((s, i) => {
    const m = s.match(/^([^:]{3,48}):\s+([\s\S]+)$/)
    return <li key={i} className={tone ? 'jt-' + tone : 'jh-' + (i % 5)}><span className={'jr-mk ' + (tone ? 'jm-x' : 'jm-ok')}>{tone ? '✗' : '✓'}</span><span>{m ? <><b>{m[1]}</b>: {m[2]}</> : s}</span></li>
  })}</ul>
  return (
    <div className="jr-wrap">
      {open && <><div className="jr-dback" onClick={() => setOpen(null)} /><aside className="jr-drawer" role="dialog" aria-label="Workload">
        <header><div><b>Workload</b><div className="note">{open.key} · {open.title}</div></div><button type="button" onClick={() => setOpen(null)} aria-label="Đóng">×</button></header>
        <div className="jr-who"><Workload rows={wl.filter((r) => r.task_key === open.key)} /></div>
      </aside></>}
      <table className="jr-tbl">
        <thead><tr><th>Task</th><th>Hôm qua đã làm</th><th>Còn dở / chờ</th></tr></thead>
        <tbody>
          {tasks.map((x, n) => (
            <tr key={n}>
              <td>
                {x.key && <Key k={x.key} solid />} <b>{x.title}</b>
                <div><span className={`td-ystate s-${x.state}`}>{YSTATE[x.state]}</span></div>
                {x.key && <button type="button" className="jr-wlbtn" onClick={() => setOpen(x)}>Workload ({wl.filter((r) => r.task_key === x.key).length})</button>}
              </td>
              <td>{x.did.length ? list(x.did) : <p className="note">Không có.</p>}</td>
              <td>
                {x.left.length ? list(x.left, '', 'warn') : null}
                {x.block?.length ? <><div className="jr-sub">Vướng</div>{list(x.block, 'blk', 'bad')}</> : null}
                {!x.left.length && !x.block?.length ? <p className="note">Không có.</p> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Cấu trúc trang: 1 Summary (hôm qua) → 2 Brainstorm (ý hôm nay) → 3 Plan (làm gì hôm nay). Bấm để nhảy tới phần. */
type Tab = 0 | 1 | 2 | 3 | 4

function PhaseNav({ day, active, onPick }: { day: TodayDay; active: Tab | null; onPick: (n: Tab) => void }) {
  const phases: { n: Tab; id: string; title: string; sub: string; stats: { v: number; l: string; tone?: string }[] }[] = [
    { n: 0, id: 'td-attn', title: 'Chú ý & lịch', sub: 'Cần chú ý và lịch hạn',
      stats: [] },
    { n: 1, id: 'td-summary', title: 'Summary', sub: 'Hôm qua đã làm gì',
      stats: day.yesterday.tasks?.length ? [{ v: day.yesterday.tasks.filter((x) => x.state === 'done').length, l: 'xong', tone: 'ok' }, { v: day.yesterday.tasks.filter((x) => x.state === 'doing').length, l: 'dở' }, { v: day.yesterday.tasks.filter((x) => x.state === 'blocked').length, l: 'vướng', tone: 'bad' }] : [{ v: day.yesterday.done.length, l: 'xong', tone: 'ok' }, { v: day.yesterday.open.length, l: 'dở' }, { v: day.yesterday.blockers.length, l: 'vướng', tone: 'bad' }] },
    { n: 2, id: 'td-brainstorm', title: 'Brainstorm', sub: 'Ý và việc muốn làm hôm nay',
      stats: day.plan.eval ? [{ v: day.ideas.length, l: 'ý của Amin' }] : [{ v: day.ideas.length, l: 'ý' }, { v: day.ideas.filter((x) => x.kind === 'no-task').length, l: 'chưa có task' }] },
    { n: 3, id: 'td-plan', title: 'Plan', sub: 'Kế hoạch theo ngày: việc sẽ làm hôm nay',
      stats: [{ v: day.plan.top.length, l: 'việc hôm nay', tone: 'now' }, { v: day.plan.intoTasks.length, l: 'vào task' }, { v: day.plan.parking.length, l: 'để sau' }] },
    { n: 4, id: 'td-timeline', title: 'Timeline', sub: 'Tổng quan task Jira đang làm, chưa làm, idea',
      stats: [{ v: day.timeline?.tasks.length ?? 0, l: 'task' }, { v: day.timeline?.recentlyDone.length ?? 0, l: 'vừa xong', tone: 'ok' }] },
  ]
  return (
    <nav className="td-phases" role="tablist" aria-label="Các phần của trang: Chú ý, Summary, Brainstorm, Plan, Timeline">
      {phases.map((p) => (
        <button key={p.n} type="button" role="tab" aria-selected={active === p.n} aria-controls={p.id} className={`td-phase td-ph${p.n}${active === p.n ? ' on' : ''}`} onClick={() => onPick(p.n)}>
          <span className="td-phb">{p.n}</span>
          <span className="td-pht"><b>{p.title}</b><small>{p.sub}</small></span>
          <span className="td-phs">{p.stats.map((x) => <i key={x.l} className={x.tone ? 'f-' + x.tone : ''}><b>{x.v}</b> {x.l}</i>)}</span>
        </button>
      ))}
    </nav>
  )
}

function Idea({ idea }: { idea: TodayIdea }) {
  // Gọn: task id chỉ hiện MỘT lần (chip), không lặp ở topic/tiêu đề; keyword chỉ hiện khi ý chưa gắn task.
  const hasTask = idea.kind === 'has-task'
  const strip = (x: string) => x.replace(/^((KAN|GEN)-\d+(\/\S+)?[\s,:·★]*)+/, '').trim()
  const title = hasTask ? strip(idea.s ?? idea.t) : (idea.s ?? idea.t)
  const topicIsKey = hasTask && idea.keys.some((k) => idea.topic.includes(k))
  return (
    <li className={`td-idea ${idea.kind}`} title={[idea.t, idea.note].filter(Boolean).join(' — ')}>
      <div className="td-ihead">
        {!topicIsKey && <span className="td-topic">{idea.topic}</span>}
        <span className="td-chips">
          {hasTask ? idea.keys.map((k) => <Key key={k} k={k} solid />)
            : idea.kind === 'no-task' ? <span className="td-chip none">○ chưa có task</span>
            : <span className="td-chip unv" title="Chưa xác minh">?</span>}
        </span>
      </div>
      <b className="td-ititle">{title}</b>
      {idea.hl && idea.hl.length > 0 && <p className="td-hl">{idea.hl.map((h) => <mark key={h}>{h}</mark>)}</p>}
      {idea.flow && <ol className="td-flow">{idea.flow.map((f, n) => <li key={n}>{f}</li>)}</ol>}
      {!hasTask && idea.kw && <p className="td-kws">{idea.kw.map((k) => <span key={k}>#{k}</span>)}</p>}
      {!hasTask && idea.keys.length > 0 && <p className="td-rel">{idea.keys.map((k) => <Key key={k} k={k} />)}</p>}
    </li>
  )
}


/** Brainstorm = ghi chú ý của Amin (không hiện task). */
function Note({ idea }: { idea: TodayIdea }) {
  return <li className="td-note"><b>{idea.s ?? idea.topic}</b><p>{idea.t}</p></li>
}

const EV_LABEL: Record<string, string> = { task: 'Tạo/đã có task', into: 'Gộp vào task có sẵn', later: 'Để sau', none: 'Chưa cần task', check: 'Cần Amin quyết' }
/** Brainstorm dạng hàng: trái = ý của Amin, phải = đánh giá của Claude. */
function IdeaRow({ idea }: { idea: TodayIdea }) {
  const ev = idea.ev
  return (
    <li className="td-brow">
      <div className="td-bl">
        <span className="td-topic">{idea.topic}</span>
        <p>{idea.t}</p>
      </div>
      <div className="td-br">
        {ev ? <>
          <span className="td-bchips"><span className={`td-ev ${ev.v}`}>{EV_LABEL[ev.v]}</span>{idea.keys.map((k) => <Key key={k} k={k} />)}</span>
          <p>{ev.text}</p>
          {ev.fit && <p className="td-fit">Phù hợp: {ev.fit}</p>}
        </> : <p className="td-fit">Chưa có đánh giá</p>}
      </div>
    </li>
  )
}

const readTicks = (k: string): number[] => {
  try { const v = JSON.parse(localStorage.getItem(k) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}

export function Today() {
  const plans = useSb<{ data: TodayDay }>('today_plans?select=data&order=date.asc')
  const days = useMemo(() => plans.data.map((r) => r.data).sort((a, b) => a.date.localeCompare(b.date)), [plans.data])
  // Mặc định luôn là ngày hôm nay; ngày cũ chọn bằng mũi tên hoặc danh sách. Không có file của hôm nay thì báo rõ, không tự nhảy sang ngày cũ.
  const [sel, setSel] = useState(todayIso)
  const found = days.find((d) => d.date === sel)
  // Ngày mới chưa có file: vẫn dựng 5 thẻ rỗng + Nhật ký của ngày đó (Amin 26/11).
  const day: TodayDay = found ?? { date: sel, status: 'draft', yesterday: { done: [], open: [], blockers: [] }, ideas: [], plan: { top: [], intoTasks: [], parking: [] }, timeline: { tasks: [], recentlyDone: [] } }
  // Danh sách ngày điều hướng = các ngày có file + HÔM NAY (kể cả chưa có file) + ngày đang xem; để luôn quay lại được hôm nay (Amin 26/11).
  const dates = useMemo(() => [...new Set([...days.map((d) => d.date), todayIso(), sel])].sort(), [days, sel])
  const prev = [...dates].reverse().find((d) => d < sel)
  const next = dates.find((d) => d > sel)
  // Mặc định tất cả card đóng; bấm card đang mở thì đóng lại (Amin 24/11).
  const [tab, setTab] = useState<Tab | null>(null)
  const yday = (() => { const d = new Date(day.date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10) })()
  const wlRows = useSb<WlRow>(`v_worklog_latest?select=task_key,actor,action,started_at,updated_at&date=eq.${yday}`)
  const [nkOpen, setNkOpen] = useState(false)
  const TAB_TITLE: Record<Tab, string> = { 0: 'Chú ý & lịch', 1: 'Summary · kết quả hôm qua', 2: 'Brainstorm · ý hôm nay', 3: 'Plan · kế hoạch hôm nay', 4: 'Timeline · tổng quan task Jira' }
  const pickTab = (n: Tab) => setTab((cur) => (cur === n ? null : n))
  const lsKey = `sh-today-done:${day.date}`
  const [saved, setSaved] = useState<Record<string, number[]>>({})
  const ticks = saved[lsKey] ?? readTicks(lsKey)
  const tick = (n: number) => {
    const next = ticks.includes(n) ? ticks.filter((x) => x !== n) : [...ticks, n]
    setSaved((cur) => ({ ...cur, [lsKey]: next }))
    try { localStorage.setItem(lsKey, JSON.stringify(next)) } catch { /* không lưu được thì bỏ qua */ }
  }

  const nav = (
    <div className="td-nav" role="group" aria-label="Đổi ngày">
      <button className="btn" onClick={() => prev && setSel(prev)} disabled={!prev} aria-label="Ngày trước">←</button>
      <label className="td-pick"><span className="td-sr">Chọn ngày</span>
        <select value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Chọn ngày">
          {[...dates].reverse().map((dt) => { const d = days.find((x) => x.date === dt); return <option key={dt} value={dt}>{fmtDate(dt)}{dt === todayIso() ? ' · hôm nay' : ''}{!d ? ' (chưa có dữ liệu)' : ''}</option> })}
        </select>
      </label>
      <button className="btn" onClick={() => next && setSel(next)} disabled={!next} aria-label="Ngày sau">→</button>
    </div>
  )

  const ideas = day.ideas
  const top = day.plan.top

  return (
    <>
      <header className="top td-top">
        <h1>Hôm nay</h1>
        {nav}
      </header>
      {!found && <p className="banner"><b>Chưa có dữ liệu ngày này.</b> 5 thẻ để trống; Nhật ký bên dưới là của ngày {fmtDate(sel)}.</p>}
      <PhaseNav day={day} active={tab} onPick={pickTab} />
      <button type="button" className="td-phase td-ph4 td-nkbtn" onClick={() => setNkOpen(true)}><span className="td-pht"><b>Nhật ký phiên · {day.date.slice(8, 10)}/{day.date.slice(5, 7)}</b><small>Tóm tắt theo task và worklog từng dòng</small></span></button>
      {tab !== null && <Modal title={TAB_TITLE[tab]} onClose={() => setTab(null)} wide>
      <div className="td-grid">
        {tab === 0 && <Sec id="td-attn" phase={0} title="Chú ý & lịch" hint="Cần chú ý và lịch hạn từ Bảng điều khiển." className="td-attn">
          <DashAside />
        </Sec>}
        {tab === 1 && <Sec id="td-summary" phase={1} title="Summary · kết quả hôm qua" hint="Việc đã xong, còn dở và đang vướng của ngày hôm trước." className="td-yest">
          {day.yesterday.tasks?.length
            ? <YesterdayTasks tasks={day.yesterday.tasks} wl={wlRows.data} />
            : <div className="td-cols">
                <Group label="Đã xong" items={day.yesterday.done} tone="ok" />
                <Group label="Dang dở" items={day.yesterday.open} />
                <Group label="Blocker" items={day.yesterday.blockers} tone="bad" />
              </div>}
          <div className="td-cols td-impact">
            <Group label="Ảnh hưởng tới Plan hôm qua (plan → kết quả)" items={day.yesterday.planImpact ?? []} />
            <Group label="Ảnh hưởng tới Timeline chung" items={day.yesterday.timelineImpact ?? []} />
          </div>
        </Sec>}

        {tab === 2 && <Sec id="td-brainstorm" phase={2} title="Brainstorm · ý hôm nay" hint={day.plan.eval ? "Ghi chú ý của Amin, nguyên văn ngắn gọn; chưa phải cam kết." : "Ý, việc muốn làm; chưa phải cam kết."} count={day.ideas.length} className="td-brain">
          {day.ideas.some((x) => x.ev)
            ? <ul className="td-brows"><li className="td-bhead"><span>Ý của Amin</span><span>Đánh giá của Claude</span></li>{day.ideas.map((x, n) => <IdeaRow key={n} idea={x} />)}</ul>
            : day.plan.eval
            ? <ul className="td-notes">{day.ideas.map((x, n) => <Note key={n} idea={x} />)}</ul>
            : <>
          {ideas.length ? <ul className="td-ideas">{ideas.map((x, n) => <Idea key={n} idea={x} />)}</ul> : <p className="note">Chưa có ý nào.</p>}
            </>}
        </Sec>}

        {tab === 3 && <Sec id="td-plan" phase={3} title="Plan · kế hoạch hôm nay" hint="Kế hoạch theo ngày: các việc sẽ làm / định làm, chốt từ đầu ngày. Tick khi xong." className="td-plan">
          <>
          {day.plan.rhythm && <p className="td-rhythm"><b>Nhịp ngày:</b> {day.plan.rhythm}</p>}
          <div className="td-cols">
            <div className="td-grp">
              <h3>Việc trong ngày <span className="td-n">{top.length}</span></h3>
              {!top.length && <p className="note">Chưa lập kế hoạch ngày này.</p>}
              {top.length > 0 && <div className="jr-wrap"><table className="jr-tbl jr-plan">
                <thead><tr><th>Task</th><th>Việc hôm nay</th><th>Ghi chú</th><th>Xong</th></tr></thead>
                <tbody>{top.map((p, n) => {
                  const on = ticks.includes(n) !== !!p.done
                  return (
                    <tr key={n} className={on ? 'on' : ''}>
                      <td>{p.key ? <Key k={p.key} solid /> : <span className="td-chip none">○ chưa có task</span>}{p.topic && <div className="note">{p.topic}</div>}</td>
                      <td><b className="td-ititle">{p.key ? (p.s ?? p.t).replace(new RegExp('^' + p.key + ':\\s*'), '') : (p.s ?? p.t)}</b></td>
                      <td>{p.note?.length ? <ul className="jw-ul">{p.note.map((t, k) => <li key={k}>{t}</li>)}</ul> : <span className="note">—</span>}</td>
                      <td className="jr-chk"><input type="checkbox" checked={on} onChange={() => tick(n)} aria-label="Đánh dấu xong" /></td>
                    </tr>
                  )
                })}</tbody>
              </table></div>}
            </div>
            {day.plan.intoTasks.length > 0 && <div className="td-grp">
              <h3>Đưa vào task đang có <span className="td-n">{day.plan.intoTasks.length}</span></h3>
              <ul>{day.plan.intoTasks.map((it, n) => <Row key={n} it={it} />)}</ul>
            </div>}
            {day.plan.parking.length > 0 && <div className="td-grp">
              <h3>Để sau (parking lot) <span className="td-n">{day.plan.parking.length}</span></h3>
              <ul>{day.plan.parking.map((it, n) => <Row key={n} it={it} />)}</ul>
            </div>}
          </div>
          </>
        </Sec>}
        {tab === 4 && !day.timeline && day.overview && (
          <Sec phase={4} title="Plan chung (cũ)" hint="Dữ liệu ngày cũ, trước khi có Timeline." className="td-plan td-plan-sub">
            <div className="td-cols">
              <Group label="Today Plan" items={day.overview.todayPlan} />
              <Group label="Active Task Snapshot" items={day.overview.activeSnapshot} />
              <Group label="Catch-up" items={day.overview.catchup} />
              <Group label="Weekly Plan" items={day.overview.weekly} />
              <Group label="Recently Completed" items={day.overview.recentlyDone} tone="ok" />
            </div>
          </Sec>
        )}
        {tab === 4 && day.timeline && (
          <Sec id="td-timeline" phase={4} title="Timeline · tổng quan task Jira" hint="Task đang làm, To Do và Idea trên Jira: chỉ tên và keyword chính." count={day.timeline.tasks.length} className="td-plan td-tl">
            <TimelinePlan tl={day.timeline} />
          </Sec>
        )}
      </div>
      </Modal>}
      {nkOpen && <Modal title={`Nhật ký phiên · ${day.date.slice(8, 10)}/${day.date.slice(5, 7)}`} onClose={() => setNkOpen(false)} wide>
        <div className="td-body">
          {day.journal ? <SessionJournal j={day.journal} date={day.date} /> : <WorklogCards date={day.date} />}
          <AllWorklog date={day.date} merged />
        </div>
      </Modal>}
    </>
  )
}
