import type { TodayTimeline, TimelineTask } from '../data/todayTypes'

/** Timeline (hàng riêng dưới 4 thẻ của trang Hôm nay): task Jira chưa Done, xếp theo cột trạng thái, chỉ tên + keyword. */
const JIRA = 'https://phamsworkspace-42448765.atlassian.net/browse/'
const COLS: { id: string; title: string; cls: string }[] = [
  { id: 'In Progress', title: 'Đang làm', cls: 'doing' },
  { id: 'To Do', title: 'To Do', cls: 'todo' },
  { id: 'Idea', title: 'Idea', cls: 'idea' },
]

export function TimelinePlan({ tl }: { tl: TodayTimeline }) {
  const colOf = (t: TimelineTask) => t.st ?? (t.state === 'doing' || t.state === 'blocked' ? 'In Progress' : 'To Do')
  return (
    <>
      {tl.note && <p className="td-rhythm">{tl.note}</p>}
      <div className="tlb">
        {COLS.map((c) => {
          const items = tl.tasks.filter((t) => colOf(t) === c.id)
          return (
            <section key={c.id} className={`tlb-col tlb-${c.cls}`}>
              <h3><span>{c.title}</span><em>{items.length}</em></h3>
              {items.map((t) => (
                <article key={t.key} id={`tl-${t.key}`} className={`tlb-card${t.state === 'blocked' ? ' blocked' : ''}`}>
                  <div className="tlb-top"><a className="td-key solid" href={JIRA + t.key} target="_blank" rel="noreferrer">{t.key}</a>
                    {t.state === 'blocked' && <span className="tlb-flag">Vướng</span>}</div>
                  <b>{t.s}</b>
                  {t.kw && <div className="tlb-kws">{t.kw.split(' · ').map((k) => <span key={k}>{k}</span>)}</div>}
                </article>))}
              {items.length === 0 && <p className="tlb-empty">Không có</p>}
            </section>)
        })}
      </div>
    </>
  )
}
