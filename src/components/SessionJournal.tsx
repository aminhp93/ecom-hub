import type { DayJournal, JournalLine, JournalWork } from '../data/todayTypes'

const JIRA = 'https://phamsworkspace-42448765.atlassian.net/browse/'

/** Mở file trong thư mục working trên Google Drive (dev: ID qua /drive-id/); không có link thì sao chép đường dẫn. */
async function openDoc(path: string) {
  try {
    const r = await fetch(`/drive-id/${path.split('/').map(encodeURIComponent).join('/')}`)
    const j = (await r.json()) as { url?: string }
    if (j.url) { window.open(j.url, '_blank', 'noopener'); return }
  } catch { /* rơi xuống sao chép */ }
  try { await navigator.clipboard.writeText(path) } catch { /* bỏ qua */ }
  window.alert(`Chưa lấy được link Drive. Đường dẫn (trong thư mục working):\n${path}`)
}
const FILES: [string, string][] = [['Worklog', 'progress/worklog.jsonl'], ['Bàn giao', 'progress/ban-giao.md'], ['Manifest', 'manifest.md']]
function FileLinks({ k }: { k: string }) {
  return (
    <div className="jr-files">
      {FILES.map(([label, rel]) => (
        <a key={rel} href="#" onClick={(e) => { e.preventDefault(); void openDoc(`0-dashboard/task-hub/${k}/${rel}`) }}>{label}</a>
      ))}
    </div>
  )
}

const MARK = { ok: '✓', no: '✗' } as const
function Lines({ list, plain = '•' }: { list: JournalLine[] | string; plain?: string }) {
  const a: JournalLine[] = typeof list === 'string' ? [{ t: list }] : list
  return (
    <ul className="jr-ck">
      {a.map((l, i) => (
        <li key={i} className={l.s ? `jr-${l.s}` : undefined}><span className="jr-mk" aria-label={l.s === 'ok' ? 'xong' : l.s === 'no' ? 'chưa xong' : undefined}>{l.s ? MARK[l.s] : plain}</span><span>{l.t}</span></li>
      ))}
    </ul>
  )
}

const SHOW = 4
function WorkCell({ w }: { w?: JournalWork[] }) {
  if (!w || w.length === 0) return <p className="note">Chưa có dòng worklog hôm nay</p>
  const row = (x: JournalWork, i: number) => (
    <li key={i}><b>{x.a}</b>{x.h ? <span className="jr-h"> {x.h}</span> : null}{x.k === 'ev' ? <span className="jr-h"> · sổ sự kiện</span> : null} {x.t}{x.s ? <span className="jr-st"> [{x.s}]</span> : null}</li>
  )
  return (
    <>
      <ul className="jr-wl">{w.slice(0, SHOW).map(row)}</ul>
      {w.length > SHOW ? <details className="jr-more"><summary>+{w.length - SHOW} dòng nữa</summary><ul className="jr-wl">{w.slice(SHOW).map((x, i) => row(x, i + SHOW))}</ul></details> : null}
    </>
  )
}

/** Nhật ký phiên dạng phẳng (Amin 28/11): một bảng 3 cột Task | Checklist | Worklog hôm nay, bên dưới đề xuất / cập nhật chung. Dữ liệu từ day.journal. */
export function SessionJournal({ j, date }: { j: DayJournal; date: string }) {
  return (
    <section className="card jr" aria-labelledby="jr-h">
      <h2 id="jr-h">Nhật ký phiên · {date.slice(8, 10)}/{date.slice(5, 7)}</h2>
      <div className="scroll">
        <table className="jr-tbl">
          <thead><tr><th>Task</th><th>Checklist</th><th>Worklog hôm nay</th></tr></thead>
          <tbody>
            {j.tasks.map((t) => (
              <tr key={t.key}>
                <td><a href={`${JIRA}${t.key}`} target="_blank" rel="noreferrer"><b>{t.key}</b></a> {t.title}<FileLinks k={t.key} /></td>
                <td>
                  <Lines list={t.status} />
                  {t.open.length > 0 ? <><div className="jr-sub">Còn mở</div><Lines list={t.open} plain="☐" /></> : null}
                </td>
                <td><WorkCell w={t.worklog} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="jr-ctx">Context chung cho mọi agent: <a href="#" onClick={(e) => { e.preventDefault(); void openDoc('0-dashboard/agent-context/AGENT-CONTEXT.md') }}>AGENT-CONTEXT.md</a> · <a href="#" onClick={(e) => { e.preventDefault(); void openDoc('0-dashboard/agent-context/events.jsonl') }}>Sổ sự kiện</a></p>
      <h3>Đề xuất và cập nhật chung</h3>
      <ul className="jr-gen">
        {j.general.map((g, n) => <li key={n}>{g.label && <b>{g.label}: </b>}{g.t}</li>)}
      </ul>
    </section>
  )
}
