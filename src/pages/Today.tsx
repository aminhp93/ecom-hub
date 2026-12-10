import { useMemo, useState } from 'react'
import { useSb } from '../data/sb'
import { WorklogCards } from '../components/WorklogPanel'
import { SessionJournal } from '../components/SessionJournal'
import { AllWorklog } from '../components/AllWorklog'
import { DashAside } from './Dashboard'
import { Modal } from '../components/Modal'
import type { TodayDay, TodayIdea, TodayItem, TodayTop, WeekDay, WeekItem } from '../data/todayTypes'

/**
 * Trang "Hôm nay" (Amin chốt 10/12/2026). Thứ tự hiển thị:
 *   1 Plan / Mục tiêu hôm nay = hero, việc cam kết hôm nay (logic: đầu ra sau khi đối chiếu 2-4, nhưng hiện đầu tiên).
 *   2 Summary   = hôm qua: kết quả, còn dở, blocker (rút gọn).
 *   3 Brainstorm = ý Amin + đánh giá vắn tắt + trạng thái, chưa phải cam kết.
 *   4 Timeline tuần = dự báo T2-CN, tối đa ~3 việc chính mỗi ngày, linh hoạt, không phải lịch cam kết.
 */

const JIRA = 'https://phamsworkspace-42448765.atlassian.net/browse/'
const WD = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
const fmtDate = (s: string) => `${WD[new Date(`${s}T00:00:00`).getDay()]}, ${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

function Key({ k, solid }: { k: string; solid?: boolean }) {
  return <a className={solid ? 'td-key solid' : 'td-key'} href={JIRA + encodeURIComponent(k)} target="_blank" rel="noreferrer" title={`Mở ${k} trên Jira`}>{k}</a>
}

/** Một bước của luồng: số thứ tự + tên + một dòng vai trò. */
function Step({ n, title, role, count, children }: { n: number; title: string; role: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="tdm-step" aria-label={title}>
      <header className="tdm-head">
        <span className="tdm-n">{n}</span>
        <h2>{title}{count !== undefined && <em>{count}</em>}</h2>
        <small>{role}</small>
      </header>
      <div className="tdm-body">{children}</div>
    </section>
  )
}

/** Một dòng gọn: nhãn ngắn (s) nếu có, không thì chữ đầy đủ (t); chữ đầy đủ nằm ở tooltip. */
function Line({ it }: { it: TodayItem }) {
  return <li title={it.t}><span>{it.s ?? it.t}</span>{it.key && <Key k={it.key} />}</li>
}

/** 1. Summary: hôm qua đã xong, còn dở, blocker. */
function Summary({ day }: { day: TodayDay }) {
  const y = day.yesterday
  const cols: { label: string; items: TodayItem[]; tone: string }[] = [
    { label: 'Đã xong', items: y.done, tone: 'ok' },
    { label: 'Còn dở', items: y.open, tone: 'warn' },
    { label: 'Blocker', items: y.blockers, tone: 'bad' },
  ]
  return (
    <div className="tdm-cols3">
      {cols.map((c) => (
        <div key={c.label} className={`tdm-col t-${c.tone}`}>
          <h3>{c.label} <em>{c.items.length}</em></h3>
          {c.items.length ? <ul>{c.items.slice(0, 3).map((it, i) => <Line key={i} it={it} />)}{c.items.length > 3 && <li className="tdm-more" title={c.items.slice(3).map((x) => x.s ?? x.t).join('\n')}>+{c.items.length - 3} việc khác</li>}</ul> : <p className="tdm-none">Không có</p>}
        </div>
      ))}
    </div>
  )
}

type IdeaSt = 'new' | 'decide' | 'moved'
const IDEA_ST: Record<IdeaSt, string> = { new: 'Chưa đánh giá', decide: 'Cần quyết', moved: 'Đã chuyển sang Plan/Task' }
/** Trạng thái ý: ưu tiên field st; không có thì suy từ đánh giá cũ (ev) hoặc loại ý (kind). */
function ideaSt(i: TodayIdea): IdeaSt {
  if (i.st) return i.st
  if (!i.ev) return i.kind === 'has-task' ? 'moved' : 'new'
  if (i.ev.v === 'check') return 'decide'
  return (i.ev.v === 'task' || i.ev.v === 'into') && i.keys.length ? 'moved' : 'decide'
}

/** 2. Brainstorm: ý của Amin, chưa phải cam kết; mỗi ý một dòng + một trạng thái. */
function Brainstorm({ ideas }: { ideas: TodayIdea[] }) {
  if (!ideas.length) return <p className="tdm-none">Chưa có ý nào.</p>
  return (
    <ul className="tdm-ideas">
      {ideas.map((i, n) => { const st = ideaSt(i); return (
        <li key={n} title={[i.t, i.note].filter(Boolean).join(' — ')}>
          <span className={`tdm-st st-${st}`}>{IDEA_ST[st]}</span>
          <span className="tdm-itext"><b>{i.topic}</b> {i.s ?? i.t}{i.ev?.text && <em className="tdm-ev"> → {i.ev.text.replace(/^Suy luận \d+\/\d+:\s*/, '')}</em>}</span>
          {st === 'moved' && i.keys.map((k) => <Key key={k} k={k} />)}
        </li>
      ) })}
    </ul>
  )
}

const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
interface GBar { id: string; key?: string; name: string; from: number; to: number; h: number; st?: WeekItem['st']; move: boolean; note?: string }
/** Gom các mục theo ngày thành mỗi task một thanh: từ ngày đầu đến ngày cuối xuất hiện (task chỉ một ngày = một ô). */
function toBars(days: WeekDay[]): GBar[] {
  const m = new Map<string, GBar>()
  days.forEach((d, i) => d.items.forEach((it) => {
    const id = it.key ?? it.s
    const cur = m.get(id)
    if (!cur) m.set(id, { id, key: it.key, name: it.s, from: i, to: i, h: it.h ?? 0, st: it.st, move: !!it.move, note: it.note })
    else { cur.to = i; cur.h += it.h ?? 0; cur.st = it.st ?? cur.st; cur.move = cur.move || !!it.move; cur.note = it.note ?? cur.note }
  }))
  return [...m.values()].sort((x, y) => x.from - y.from || x.to - y.to)
}
const stText = (b: GBar) => b.st === 'done' ? 'Đã làm' : b.st === 'wait' ? (b.note ?? 'Chờ') : b.st === 'blocked' ? (b.note ?? 'Vướng') : ''

/** 4. Timeline tuần: Gantt ngang T2–CN, mỗi task một hàng + một thanh. Dự báo linh hoạt, không phải lịch cam kết. Mobile cuộn ngang. */
function WeekTimeline({ week, today }: { week?: TodayDay['week']; today: string }) {
  if (!week?.days.length) return <p className="tdm-none">Chưa có dự báo tuần cho ngày này.</p>
  const days = week.days
  const bars = toBars(days)
  const n = days.length
  const ti = days.findIndex((d) => d.date === today)
  const cols = { gridTemplateColumns: `var(--gl, minmax(150px, 190px)) repeat(${n}, minmax(76px, 1fr))` }
  return (
    <>
      <div className="tdm-gscroll" ref={(el) => { if (el && ti > 1 && !el.dataset.sc) { el.dataset.sc = '1'; el.scrollLeft = Math.max(0, (ti - 1) * 76 - (el.clientWidth < 700 ? 0 : 76)) * (el.clientWidth < 700 ? 1 : 0) } }}>
        <div className="tdm-gantt" role="table" aria-label="Gantt dự báo tuần">
          <div className="tdm-grow tdm-ghead" role="row" style={cols}>
            <div className="tdm-glab">Task</div>
            {days.map((d, i) => (
              <div key={d.date} role="columnheader" className={`tdm-gday${i === ti ? ' now' : ''}${d.date < today ? ' past' : ''}`}>
                <b>{DOW[new Date(`${d.date}T00:00:00`).getDay()]}</b><span>{d.date.slice(8, 10)}/{d.date.slice(5, 7)}</span>
              </div>
            ))}
          </div>
          {bars.map((b) => (
            <div key={b.id} className="tdm-grow" role="row" style={cols}>
              <div className="tdm-glab" title={b.name}>{b.key ? <Key k={b.key} /> : <span className="tdm-wdot" aria-hidden="true">•</span>}<span>{b.name}</span></div>
              {days.map((d, i) => <div key={d.date} className={`tdm-gcell${i === ti ? ' now' : ''}${d.date < today ? ' past' : ''}`} style={{ gridColumn: i + 2 }} aria-hidden="true" />)}
              <div className={`tdm-gbar${b.st ? ` g-${b.st}` : ''}${b.move ? ' mv' : ''}`} style={{ gridColumn: `${b.from + 2} / ${b.to + 3}` }}
                title={[b.name, b.h ? `~${b.h}h` : '', stText(b), b.move ? 'có thể dời' : ''].filter(Boolean).join(' · ')}>
                <span className="tdm-gtxt">{b.key ?? b.name}{b.h > 0 && <i>{b.h}h</i>}</span>
                {(b.st === 'wait' || b.st === 'blocked') && <b className="tdm-gflag" title={stText(b)}>{b.st === 'blocked' ? '⛔' : '⏳'}</b>}
                {b.move && <b className="tdm-gflag" title="Có thể dời">↔</b>}
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="tdm-wnote tdm-glegend"><span className="lg lg-n">Dự kiến</span><span className="lg lg-w">⏳ Chờ</span><span className="lg lg-d">Đã làm</span><span className="lg lg-m">↔ Dời được</span>{week.note && <em>{week.note}</em>}</p>
    </>
  )
}

const PLAN_ST: Record<NonNullable<TodayTop['st']>, string> = { todo: 'Chưa làm', doing: 'Đang làm', blocked: 'Vướng', done: 'Xong' }
/** 1. Plan / Mục tiêu hôm nay (HERO): vài gạch đầu dòng gắn task, kết quả cần đạt, chú ý nếu có. Bấm vòng tròn để đánh dấu Xong. */
function PlanHero({ day, ticks, tick }: { day: TodayDay; ticks: number[]; tick: (n: number) => void }) {
  const top = day.plan.top
  const doneCount = top.filter((p, n) => ticks.includes(n) !== (p.done === true || p.st === 'done')).length
  return (
    <section className="tdm-hero" aria-label="Plan và mục tiêu hôm nay">
      <header>
        <span className="tdm-hk">Plan · Mục tiêu hôm nay</span>
        {top.length > 0 && <span className="tdm-hc">{doneCount}/{top.length} xong</span>}
      </header>
      {day.plan.goal && <h2 className="tdm-goal">{day.plan.goal}</h2>}
      {!top.length ? <p className="tdm-none">Chưa lập kế hoạch ngày này.</p> : (
        <ul className="tdm-hlist">
          {top.map((p, n) => {
            const done = ticks.includes(n) !== (p.done === true || p.st === 'done')
            const st: NonNullable<TodayTop['st']> = done ? 'done' : (p.st && p.st !== 'done' ? p.st : 'todo')
            const what = p.key ? (p.s ?? p.t).replace(new RegExp('^' + p.key + ':\\s*'), '') : (p.s ?? p.t)
            return (
              <li key={n} className={`tdm-hi${done ? ' on' : ''}`}>
                <button type="button" className={`tdm-chk ps-${st}`} onClick={() => tick(n)} aria-pressed={done} title="Bấm để đánh dấu Xong / bỏ Xong">{done ? '✓' : ''}</button>
                <div className="tdm-hmain">
                  <p className="tdm-hwhat">{p.key && <Key k={p.key} solid />} <b>{what}</b> <span className={`tdm-hst ps-${st}`}>{PLAN_ST[st]}</span></p>
                  {(p.out ?? p.note?.[0]) && <p className="tdm-hout">→ {p.out ?? p.note?.[0]}</p>}
                  {p.warn && <p className="tdm-hwarn">⚠ {p.warn}</p>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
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
  const day: TodayDay = found ?? { date: sel, status: 'draft', yesterday: { done: [], open: [], blockers: [] }, ideas: [], plan: { top: [], intoTasks: [], parking: [] }, timeline: { tasks: [], recentlyDone: [] } }
  // Danh sách ngày điều hướng = các ngày có file + HÔM NAY (kể cả chưa có file) + ngày đang xem.
  const dates = useMemo(() => [...new Set([...days.map((d) => d.date), todayIso(), sel])].sort(), [days, sel])
  const prev = [...dates].reverse().find((d) => d < sel)
  const next = dates.find((d) => d > sel)
  const [attnOpen, setAttnOpen] = useState(false)
  const [nkOpen, setNkOpen] = useState(false)
  const lsKey = `sh-today-done:${day.date}`
  const [saved, setSaved] = useState<Record<string, number[]>>({})
  const ticks = saved[lsKey] ?? readTicks(lsKey)
  const tick = (n: number) => {
    const nx = ticks.includes(n) ? ticks.filter((x) => x !== n) : [...ticks, n]
    setSaved((cur) => ({ ...cur, [lsKey]: nx }))
    try { localStorage.setItem(lsKey, JSON.stringify(nx)) } catch { /* không lưu được thì bỏ qua */ }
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

  return (
    <>
      <header className="top td-top">
        <h1>Hôm nay</h1>
        {nav}
      </header>
      {!found && <p className="banner"><b>Chưa có dữ liệu ngày này.</b> Các phần để trống.</p>}
      <div className="tdm-tools">
        <button type="button" className="btn" onClick={() => setAttnOpen(true)}>Chú ý & lịch</button>
        <button type="button" className="btn" onClick={() => setNkOpen(true)}>Nhật ký phiên · {day.date.slice(8, 10)}/{day.date.slice(5, 7)}</button>
      </div>

      <PlanHero day={day} ticks={ticks} tick={tick} />
      <div className="tdm-flow">
        <Step n={2} title="Summary" role="Hôm qua: kết quả, còn dở, blocker"><Summary day={day} /></Step>
        <Step n={3} title="Brainstorm" role="Ý Amin + đánh giá vắn tắt, chưa phải cam kết" count={day.ideas.length}><Brainstorm ideas={day.ideas} /></Step>
        <Step n={4} title="Timeline tuần" role="Dự báo T2–CN, linh hoạt, không phải lịch cam kết"><WeekTimeline week={day.week} today={day.date} /></Step>
      </div>

      {attnOpen && <Modal title="Chú ý & lịch" onClose={() => setAttnOpen(false)} wide><DashAside /></Modal>}
      {nkOpen && <Modal title={`Nhật ký phiên · ${day.date.slice(8, 10)}/${day.date.slice(5, 7)}`} onClose={() => setNkOpen(false)} wide>
        <div className="td-body">
          {day.journal ? <SessionJournal j={day.journal} date={day.date} /> : <WorklogCards date={day.date} />}
          <AllWorklog date={day.date} merged />
        </div>
      </Modal>}
    </>
  )
}
