import { useEffect, useState } from 'react'
import { hub } from './data/hubStores'
import { useStores } from './useStores'
import { StoreDetail } from './pages/StoreDetail'
import { NicheEvals } from './pages/NicheEvals'
import { ProductPage } from './pages/StoreResearch'
import { TikTok } from './pages/TikTok'
import { Docs, docSlug } from './pages/Docs'
import { useDocPages } from './data/docPages'
import { Today } from './pages/Today'
import { Tasks } from './pages/Tasks'
import { Agents } from './pages/Agents'
import { WorklogPanel, useWorklogRoute, useWorklogSection } from './components/WorklogPanel'
import { effectiveHash } from './worklogNav'

const SIDE_WD = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

// Market Research và Video reference đã chuyển vào từng store (Amin 06/12/2026): #/store/<id>/market-research và #/store/<id>/video-reference.
// Link cũ (#/market-research[/<store>], #/products, #/video-reference, #/saved-videos) tự chuyển sang store tương ứng.
const SLUGS = ['whiskerwall', 'aquanest', 'heartbond', 'gracecanvas']
const legacyRoutes = (): void => {
  const h = window.location.hash
  const m = h.match(/^#\/(?:market-research|products)(?:\/([a-z]+))?/)
  if (m) { const sid = SLUGS.includes(m[1]) ? m[1] : SLUGS[0]; window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/store/${sid}/market-research`); return }
  if (h === '#/video-reference' || h === '#/saved-videos') window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/store/${SLUGS[0]}/video-reference`)
}
legacyRoutes()

const productId = (): string | null => { const m = effectiveHash().match(/^#\/product\/(.+)$/); return m ? decodeURIComponent(m[1]) : null }

const isToday = (): boolean => effectiveHash() === '#/today' || effectiveHash().startsWith('#/today/')

const isAgents = (): boolean => effectiveHash() === '#/agents'
const isTasks = (): boolean => effectiveHash() === '#/tasks' || effectiveHash().startsWith('#/tasks/')


const EV = '#/danh-gia-chung'
const isEval = (): boolean => effectiveHash() === EV || effectiveHash().startsWith(`${EV}/`)
const isTiktok = (): boolean => effectiveHash() === '#/tiktok'

const isDocs = (): boolean => effectiveHash() === '#/docs' || effectiveHash().startsWith('#/docs/')

type NavItem = { href: string; label: string; icon: string }
const ICON = {
  store: 'M2 6l1-3h10l1 3M2 6v7h12V6M2 6h12M6 13V9h4v4',
  mr: 'M8 2l5 2.5v7L8 14l-5-2.5v-7zM3 4.5L8 7l5-2.5M8 7v7',
  today: 'M8 2v2M8 12v2M2 8h2M12 8h2M4 4l1.2 1.2M10.8 10.8L12 12M12 4l-1.2 1.2M5.2 10.8L4 12M8 5.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  dash: 'M2 2h5v6H2zM9 2h5v3H9zM9 7h5v7H9zM2 10h5v4H2z',
  eval: 'M3 13V6M8 13V3M13 13V9M2 13.5h12',
  tiktok: 'M3 3v10M3 3h8l-2 3 2 3H3',
  savedVideos: 'M2 3h12v10H2zM2 7h12M6 3v10M10 3v10',
  agent: 'M8 2v2M4 6h8v6H4zM6.5 8.5h.01M9.5 8.5h.01M6 12v2M10 12v2M2 8h2M12 8h2',
  tasks: 'M2 3h3v10H2zM6.5 3h3v6h-3zM11 3h3v8h-3z',
  docs: 'M4 2h6l3 3v9H4zM10 2v3h3M6 8h5M6 11h5',
}
// Thứ tự menu (KAN-131): Hôm nay, Bảng điều khiển, Dropship (Store, Market Research, Video reference), TikTok Shop US, Tài liệu. Route giữ nguyên.
const NAV: (NavItem | { group: string; items: NavItem[] })[] = [
  { href: '#/today', label: 'Hôm nay', icon: ICON.today },
  { href: '#/tasks', label: 'Task', icon: ICON.tasks },
  { href: '#/agents', label: 'Agent', icon: ICON.agent },
  { group: 'Dropship', items: [
    { href: EV, label: 'Đánh giá chung', icon: ICON.eval },
  ] },
  { href: '#/tiktok', label: 'TikTok Shop US', icon: ICON.tiktok },
  { href: '#/docs', label: 'Tài liệu', icon: ICON.docs },
]

const parse = (): string | null => {
  const m = effectiveHash().match(/^#\/store\/([^/]+)/)
  return m ? decodeURIComponent(m[1]) : null
}

function NavLink({ n, current, kid }: { n: NavItem; current: string; kid?: boolean }) {
  return (
    <a className={`side-item${kid ? ' side-kid' : ''}`} href={n.href} title={n.label} aria-label={n.label} aria-current={n.href === current ? 'page' : undefined}>
      <svg className="side-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d={n.icon} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span className="side-label">{n.label}</span>
    </a>
  )
}

export default function App() {
  const { stores, loaded, save, remove } = useStores()
  hub.stores = stores
  const [id, setId] = useState<string | null>(parse)
  const [today, setToday] = useState(isToday)
  const [tasksPage, setTasksPage] = useState(isTasks)
  const [agentsPage, setAgentsPage] = useState(isAgents)
  const [tiktok, setTiktok] = useState(isTiktok)
  const [evalPage, setEvalPage] = useState(isEval)
  const [docs, setDocs] = useState(isDocs)
  const [, setTick] = useState(0)
  const { pages: docPages } = useDocPages()
  const prodId = productId()
  const wlTask = useWorklogRoute()
  const wlSec = useWorklogSection()
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('sh-side-collapsed') === '1' } catch { return false }
  })

  useEffect(() => {
    const on = () => { legacyRoutes(); setId(parse()); setToday(isToday()); setTasksPage(isTasks()); setAgentsPage(isAgents()); setTiktok(isTiktok()); setEvalPage(isEval()); setDocs(isDocs()); setTick((t) => t + 1) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const back = () => { window.location.hash = '' }
  const otherPage = !!(prodId || docs || tasksPage || evalPage || tiktok || today)
  // Không còn trang danh sách store: mở app (hash rỗng) thì vào store đầu tiên.
  const sid = id ?? (!otherPage ? stores[0]?.id ?? null : null)
  const store = sid ? stores.find((s) => s.id === sid) : undefined
  const current = agentsPage ? '#/agents' : docs ? '#/docs' : tasksPage ? '#/tasks' : evalPage ? EV : tiktok ? '#/tiktok' : today ? '#/today' : sid ? `#/store/${sid}` : '#/'
  const toggle = () => {
    setCollapsed((c) => {
      try { localStorage.setItem('sh-side-collapsed', c ? '0' : '1') } catch { /* không lưu được thì bỏ qua */ }
      return !c
    })
  }

  return (
    <div className={`shell${collapsed ? ' collapsed' : ''}`}>
    {/* 05/12/2026 (Amin): bỏ timer góc trái dưới (FocusDock, SessionDock); code còn trong focusTimer.tsx / WorklogPanel.tsx */}
    {wlTask && <WorklogPanel key={wlTask} task={wlTask} section0={wlSec} />}
    <aside className="side">
      <div className="side-head">
        <button className="side-toggle" onClick={toggle} aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'} aria-expanded={!collapsed} title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d={collapsed ? 'M6 3l5 5-5 5' : 'M10 3L5 8l5 5'} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      {!collapsed && <p className="side-date">{SIDE_WD[new Date().getDay()]}, {String(new Date().getDate()).padStart(2, '0')}/{String(new Date().getMonth() + 1).padStart(2, '0')}/{new Date().getFullYear()}</p>}
      <nav className="side-nav" aria-label="Menu">
        {NAV.map((n) => 'group' in n ? (
          <div key={n.group} className="side-grp side-dropship">
            <p className="side-dg">{n.group}</p>
            {n.items.map((c) => <NavLink key={c.href} n={c} current={current} kid />)}
            {stores.map((st) => <NavLink key={st.id} n={{ href: `#/store/${encodeURIComponent(st.id)}`, label: st.name, icon: ICON.store }} current={current} kid />)}
          </div>
        ) : (
          <div key={n.href} className="side-grp">
            <NavLink n={n} current={current} />
            {n.href === '#/docs' && docs && (
              <div className="side-sub">
                {docPages.map((p, i) => (
                  <div key={p.slug} className="side-dgw">
                    {(i === 0 || docPages[i - 1].grp !== p.grp) && <p className="side-dg">{p.grp}</p>}
                    <a className="side-item side-subitem" href={`#/docs/${p.slug}`} title={p.short} aria-current={p.slug === (docSlug() || docPages[0]?.slug) ? 'location' : undefined}>
                      <span className="side-label">{p.short}</span>
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
    </aside>
    <div className="wrap">
      {prodId ? (
        loaded ? <ProductPage pid={prodId} /> : <p className="note">Đang tải…</p>
      ) : docs ? (
        <Docs />
      ) : agentsPage ? (
        <Agents />
      ) : tasksPage ? (
        <Tasks />
      ) : evalPage ? (
        <div className="stack"><div className="db-top"><div><h1>Đánh giá chung</h1><p className="note">4 loại: đánh giá chung, market research, video creative, kết quả store; mỗi loại có version tăng dần. Đánh giá riêng từng store nằm ở tab 0 trong trang store.</p></div></div><NicheEvals /></div>
      ) : tiktok ? (
        <TikTok />
      ) : today ? (
        <Today />
      ) : !loaded ? (
        <p className="note">Đang tải…</p>
      ) : store ? (
        <StoreDetail key={store.id} store={store} stores={stores} onSave={save} onRemove={remove} />
      ) : (
        <div className="card">
          <p>Không tìm thấy store “{id}”. Có thể store đã bị xóa.</p>
          <div><button className="btn" onClick={back}>Về store đầu tiên</button></div>
        </div>
      )}
    </div>
    </div>
  )
}
