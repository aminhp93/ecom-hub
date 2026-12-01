import type { Store } from '../data/types'
import { CHANNELS } from '../data/types'

// Hiện trạng creative và social của một store: số creative, số bài, số bài theo từng kênh (bỏ bảng flow và cổng, Amin 01/12).
export function StatusSummary({ store }: { store: Store }) {
  const cr = store.creative
  const chans = Object.keys(CHANNELS) as Array<keyof typeof CHANNELS>
  const posts = chans.flatMap((k) => store.social[k].posts)
  const st = (s: string) => posts.filter((p) => p.status === s).length
  const postStatuses = Array.from(new Set(posts.map((p) => p.status)))

  return (
    <div className="card stack">
      <h2>Hiện trạng creative và social</h2>
      <div className="dc-grid">
        <div className="dc-card"><b>{cr.length} creative</b><span>tổng số video creative của store</span></div>
        <div className="dc-card"><b>{posts.length} bài social</b><span>{postStatuses.map((s) => `${s}: ${st(s)}`).join(' · ') || 'Chưa có bài'}</span></div>
      </div>
      <div className="scroll">
        <table className="rt">
          <thead><tr><th>Kênh</th><th>Trạng thái kênh</th><th>Số bài</th><th>Đã đăng</th><th>Chưa đăng / khác</th></tr></thead>
          <tbody>
            {chans.map((k) => {
              const ch = store.social[k]
              const done = ch.posts.filter((p) => p.status === 'Đã đăng').length
              return <tr key={k}><td data-label="Kênh">{CHANNELS[k]}</td><td data-label="Trạng thái kênh" className="note">{ch.status}</td><td data-label="Số bài"><b>{ch.posts.length}</b></td><td data-label="Đã đăng">{done}</td><td data-label="Chưa đăng">{ch.posts.length - done}</td></tr>
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
