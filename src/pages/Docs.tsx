import { useEffect, useState } from 'react'
import { Preview } from './TikTok'
import { pickDoc, useDocPages } from '../data/docPages'

/** Trang Tài liệu (KAN-159, 03/12/2026): chỉ 3 tài liệu chuẩn, mỗi cái có HTML (Amin đọc) và .md (agent đọc), lưu ở 1-dropship/docs/<folder>/.
 *  Các khối sơ đồ cũ và thư viện 1-dropship/docs đã bỏ khỏi trang (code cũ còn trong git); tài liệu cũ chuyển vào 1-dropship/docs/archive/. */

const BASE = '1-dropship/docs'
async function openDrive(path: string) {
  try {
    const r = await fetch(`/drive-id/${encodeURIComponent(path)}`)
    const j = (await r.json()) as { url?: string }
    if (j.url) { window.open(j.url, '_blank', 'noopener'); return }
  } catch { /* rơi xuống thông báo */ }
  window.alert(`Chưa lấy được link Drive. Đường dẫn (trong thư mục working):\n${path}`)
}

const slugOf = (): string => window.location.hash.match(/^#\/docs\/([^/?]+)/)?.[1] ?? ''
export const docSlug = (): string => slugOf()

export function Docs() {
  const [slug, setSlug] = useState(slugOf)
  const [md, setMd] = useState(false)
  useEffect(() => {
    const on = () => setSlug(slugOf())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const { loading, error, pages } = useDocPages()
  const cur = pickDoc(pages, slug)
  if (!cur) return <p className="note">{loading ? 'Đang tải tài liệu từ Supabase…' : error ? `Không tải được danh sách tài liệu: ${error}` : 'Chưa có tài liệu nào.'}</p>
  const dir = `${BASE}/${cur.folder}`
  const htmlPath = `${dir}/${cur.folder}.html`
  const mdPath = `${dir}/${cur.folder}.md`
  const src = `/preview/${htmlPath.split('/').map(encodeURIComponent).join('/')}`
  return (
    <div className="stack">
      <div className="db-top">
        <div>
          <h1>{cur.title}</h1>
          <p className="note">{cur.description}</p>
        </div>
      </div>
      <section className="card stack">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <a className="btn" href={src} target="_blank" rel="noreferrer">Mở HTML ở tab mới</a>
          <button className="btn" onClick={() => setMd(true)}>Xem .md (bản cho agent)</button>
          <button className="btn" onClick={() => openDrive(htmlPath)}>HTML trên Drive</button>
          <button className="btn" onClick={() => openDrive(mdPath)}>.md trên Drive</button>
          <button className="btn" onClick={() => openDrive(dir)}>Mở folder Drive</button>
        </div>
        <p className="note"><code>{dir}/</code></p>
        <iframe title={cur.title} src={src} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" style={{ width: '100%', height: '78vh', border: '1px solid var(--line)', borderRadius: 8, background: '#fff' }} />
        {cur.open_items.length > 0 && (
          <div>
            <p className="db-sec">Đang chờ Amin quyết</p>
            <ul className="dc-rules">{cur.open_items.map((o) => <li key={o}>{o}</li>)}</ul>
          </div>
        )}
      </section>
      {md && <Preview path={mdPath} title={`${cur.folder}.md`} onClose={() => setMd(false)} />}
    </div>
  )
}
