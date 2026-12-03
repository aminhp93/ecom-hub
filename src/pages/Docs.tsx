import { useEffect, useState } from 'react'
import { Preview } from './TikTok'

/** Trang Tài liệu (KAN-159, 03/12/2026): chỉ 3 tài liệu chuẩn, mỗi cái có HTML (Amin đọc) và .md (agent đọc), lưu ở 1-dropship/docs/<folder>/.
 *  Các khối sơ đồ cũ và thư viện 1-dropship/docs đã bỏ khỏi trang (code cũ còn trong git); tài liệu cũ chuyển vào 1-dropship/docs/archive/. */

const BASE = '1-dropship/docs'
const SECTIONS: { slug: string; group: string; title: string; short: string; folder: string; desc: string; open: string[] }[] = [
  {
    slug: 'chien-luoc-chon-san-pham',
    group: 'Tài liệu chuẩn',
    title: 'Chiến lược chọn sản phẩm hiện tại',
    short: '1. Chiến lược chọn sản phẩm',
    folder: 'chien-luoc-chon-san-pham',
    desc: 'Tiêu chí đang dùng, quy trình đã chạy, tình trạng 4 store, cái đã chốt và cái chưa xác minh (chưa SP nào đủ điều kiện lead).',
    open: ['Chọn hệ tiêu chí áp cho 4 store hiện tại', 'Trần credit FastMoss cho giai đoạn 2 KAN-154', 'Định vị HeartBond', 'SP không có nguồn đúng SKU: tìm kênh khác hay bỏ'],
  },
  {
    slug: 'quy-trinh-gen-video',
    group: 'Tài liệu chuẩn',
    title: 'Quy trình gen video creative',
    short: '2. Quy trình gen video',
    folder: 'quy-trinh-gen-video',
    desc: 'Từ ref đến social post nháp, 1 creative cho 1 store mỗi lần (bản sao của quy-trinh/gen-video-tu-ref-A-Z.md).',
    open: [],
  },
  {
    slug: 'cau-truc-he-thong',
    group: 'Tài liệu chuẩn',
    title: 'Cấu trúc và setup của cả hệ thống',
    short: '3. Cấu trúc hệ thống',
    folder: 'cau-truc-he-thong',
    desc: 'AGENTS.md/CLAUDE.md ở gốc là kim chỉ nam; 0-setup là nơi setup web, agent, task; nguồn dữ liệu, kiến trúc multi-agent, luồng trang Hôm nay.',
    open: ['Duyệt bản AGENTS.md rút gọn đề xuất (task-hub/KAN-159/output/DE-XUAT-AGENTS.md)'],
  },
  {
    slug: 'thong-tin-tai-khoan',
    group: 'Tài liệu chuẩn',
    title: 'Thông tin tài khoản',
    short: '4. Thông tin tài khoản',
    folder: 'thong-tin-tai-khoan',
    desc: 'Các tài khoản đang dùng (Claude, ChatGPT, Muse M1–M6, FastMoss): email, gói, % đã dùng, ngày reset, connector. Không lưu mật khẩu hay token.',
    open: ['Cập nhật % dùng và ngày reset (số hiện là ảnh chụp 27/11/2026)', 'Xác minh tên gói và connector của Claude, ChatGPT'],
  },
]

async function openDrive(path: string) {
  try {
    const r = await fetch(`/drive-id/${encodeURIComponent(path)}`)
    const j = (await r.json()) as { url?: string }
    if (j.url) { window.open(j.url, '_blank', 'noopener'); return }
  } catch { /* rơi xuống thông báo */ }
  window.alert(`Chưa lấy được link Drive. Đường dẫn (trong thư mục working):\n${path}`)
}

/** Các trang con của Tài liệu, dùng cho menu bên trái (dưới mục Tài liệu). */
export const DOC_PAGES = SECTIONS.map((x) => ({ slug: x.slug, group: x.group, label: x.short }))
const slugOf = (): string => { const m = window.location.hash.match(/^#\/docs\/([^/?]+)/); return m && SECTIONS.some((x) => x.slug === m[1]) ? m[1] : SECTIONS[0].slug }
export const docSlug = (): string => slugOf()

export function Docs() {
  const [slug, setSlug] = useState(slugOf)
  const [md, setMd] = useState(false)
  useEffect(() => {
    const on = () => setSlug(slugOf())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const cur = SECTIONS.find((x) => x.slug === slug) ?? SECTIONS[0]
  const dir = `${BASE}/${cur.folder}`
  const htmlPath = `${dir}/${cur.folder}.html`
  const mdPath = `${dir}/${cur.folder}.md`
  const src = `/preview/${htmlPath.split('/').map(encodeURIComponent).join('/')}`
  return (
    <div className="stack">
      <div className="db-top">
        <div>
          <h1>{cur.title}</h1>
          <p className="note">{cur.desc}</p>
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
        {cur.open.length > 0 && (
          <div>
            <p className="db-sec">Đang chờ Amin quyết</p>
            <ul className="dc-rules">{cur.open.map((o) => <li key={o}>{o}</li>)}</ul>
          </div>
        )}
      </section>
      {md && <Preview path={mdPath} title={`${cur.folder}.md`} onClose={() => setMd(false)} />}
    </div>
  )
}
