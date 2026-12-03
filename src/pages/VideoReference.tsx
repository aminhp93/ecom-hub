import { useEffect, useMemo, useState } from 'react'
import { fetchVideoRefs, SOURCE_LABEL, STORE_LABEL, STATUSES, type RefSource, type VideoRef } from '../data/videoRefs'
import { drivePreviewUrl, driveFileUrl, fmtNum } from '../data/savedVideos'
import { Pill } from '../components/ui'
import { Modal } from '../components/Modal'

const PAGE_SIZE = 10
const n = (v: number | null | undefined) => (v == null ? '—' : fmtNum(v))
const usd = (v: number | null | undefined) => (v == null ? '—' : `$${fmtNum(v)}`)
const TONE: Record<string, string> = { 'đề xuất': 'idle', 'đã lưu Drive': 'ok', 'đã chọn': 'warn', 'đã gen': 'ok', loại: 'bad' }

/** Số liệu quan trọng theo từng nguồn, hiện trong một cột để bảng không quá rộng. */
function metrics(v: VideoRef): string {
  const p: string[] = []
  if (v.views != null) p.push(`${n(v.views)} view`)
  if (v.likes != null) p.push(`${n(v.likes)} like`)
  if (v.orders != null) p.push(`${n(v.orders)} đơn`)
  if (v.gmv_usd != null) p.push(`GMV ${usd(v.gmv_usd)}`)
  if (v.ad_days_running != null) p.push(`ad chạy ${v.ad_days_running} ngày`)
  return p.join(' · ') || '—'
}

function Detail({ v, onClose }: { v: VideoRef; onClose: () => void }) {
  const row = (k: string, val: React.ReactNode) => <p style={{ margin: '0 0 4px' }}><b>{k}:</b> {val ?? '—'}</p>
  return (
    <Modal title={`VR-${v.ref_no} · ${v.product_name ?? v.creator ?? v.id}`} onClose={onClose} wide>
      {v.drive_file_id
        ? <iframe title="Video ref" src={drivePreviewUrl(v.drive_file_id)} style={{ width: '100%', aspectRatio: '9 / 16', maxHeight: '55vh', border: 0, background: '#111' }} allow="autoplay; encrypted-media" allowFullScreen />
        : <p className="note">Chưa có file trên Drive (theo Cổng 0 phải lưu vào Drive trước khi dùng làm ref).</p>}
      <h3 style={{ margin: '12px 0 4px' }}>Nguồn và sản phẩm</h3>
      {row('Nguồn', SOURCE_LABEL[v.source_type])}
      {row('Store', v.store_id ? STORE_LABEL[v.store_id] ?? v.store_id : 'chưa gắn store')}
      {row('Sản phẩm', v.product_name)}
      {row('Creator / tài khoản', v.creator)}
      {row('Nền tảng', v.platform)}
      {row('Link gốc', v.url ? <a href={v.url} target="_blank" rel="noreferrer">{v.url}</a> : null)}
      {row('Thời lượng', v.duration_s ? `${v.duration_s}s` : null)}
      {row('Ngày đăng', v.published_at)}
      <h3 style={{ margin: '12px 0 4px' }}>Số liệu</h3>
      {row('View / like / comment / share / save', [v.views, v.likes, v.comments, v.shares, v.saves].map(n).join(' / '))}
      {row('Đơn / GMV của video', `${n(v.orders)} / ${usd(v.gmv_usd)}`)}
      {row('Sản phẩm bán 28 / 90 ngày', `${n(v.sales_28d)} / ${n(v.sales_90d)}`)}
      {row('GMV sản phẩm 28 / 90 ngày', `${usd(v.gmv_28d)} / ${usd(v.gmv_90d)}`)}
      {row('Ad chạy (ngày)', v.ad_days_running)}
      {v.metrics_note && <p className="note">{v.metrics_note}</p>}
      <h3 style={{ margin: '12px 0 4px' }}>Quản lý</h3>
      {row('Trạng thái', <Pill tone={TONE[v.status] ?? 'idle'}>{v.status}</Pill>)}
      {row('Quyền dùng', v.rights_status)}
      {row('Creative đã dùng', v.used_creative_id)}
      {row('Điểm tiềm năng', v.potential_score)}
      {row('Mã cũ', v.old_ref)}
      {v.caption && <p className="note" style={{ whiteSpace: 'pre-wrap' }}>{v.caption}</p>}
      {v.note && <p className="note">{v.note}</p>}
      <p style={{ margin: '8px 0 0' }}>
        {v.url && <a href={v.url} target="_blank" rel="noreferrer">Mở bài gốc</a>}
        {v.drive_file_id && <> · <a href={driveFileUrl(v.drive_file_id)} target="_blank" rel="noreferrer">Mở trên Drive</a></>}
      </p>
    </Modal>
  )
}

export function VideoReference() {
  const [rows, setRows] = useState<VideoRef[] | null>(null)
  const [err, setErr] = useState('')
  const [store, setStore] = useState('all')
  const [source, setSource] = useState<'all' | RefSource>('all')
  const [status, setStatus] = useState('all')
  const [product, setProduct] = useState('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'ref_no' | 'views' | 'orders' | 'sales_28d'>('ref_no')
  const [openId, setOpenId] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  useEffect(() => {
    let live = true
    fetchVideoRefs().then((r) => { if (live) setRows(r) }).catch((e: unknown) => { if (live) setErr(String(e)) })
    return () => { live = false }
  }, [])

  useEffect(() => { setPage(1) }, [store, source, status, product, q, sort])

  const products = useMemo(() => [...new Set((rows ?? []).filter((r) => store === 'all' || r.store_id === store).map((r) => r.product_name).filter(Boolean) as string[])].sort(), [rows, store])
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const out = (rows ?? []).filter((r) => {
      if (store !== 'all' && (r.store_id ?? 'none') !== store) return false
      if (source !== 'all' && r.source_type !== source) return false
      if (status !== 'all' && r.status !== status) return false
      if (product !== 'all' && r.product_name !== product) return false
      if (needle && !`${r.product_name ?? ''} ${r.creator ?? ''} ${r.caption ?? ''} ${r.url ?? ''} ${r.id} VR-${r.ref_no} ${r.used_creative_id ?? ''}`.toLowerCase().includes(needle)) return false
      return true
    })
    const num = (x: number | null | undefined) => x ?? -1
    out.sort((a, b) => sort === 'ref_no' ? a.ref_no - b.ref_no : num(b[sort]) - num(a[sort]))
    return out
  }, [rows, store, source, status, product, q, sort])
  const cnt = (f: (r: VideoRef) => boolean) => (rows ?? []).filter(f).length
  const open = rows?.find((r) => r.id === openId) ?? null
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const cur = Math.min(page, pages)
  const shown = list.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE)

  return (
    <div>
      <h1 style={{ margin: '0 0 4px' }}>Video reference</h1>
      <p className="note" style={{ margin: '0 0 12px' }}>
        Một bảng gộp mọi video ref của mọi store từ 4 nguồn: FastMoss (video liên quan của sản phẩm trong Market Research), ad đối thủ, Facebook Reel đối thủ, link public Amin thêm (TikTok/YouTube/Instagram).
        Dữ liệu đọc live từ bảng Supabase <code>video_refs</code> (KAN-157). Ref phải có file trong Drive trước khi dùng gen (Cổng 0).
      </p>
      {err ? <div className="card"><p><b>Không đọc được bảng video_refs.</b> {err}</p></div>
        : rows === null ? <p className="note">Đang tải…</p> : (
        <>
          <p style={{ margin: '0 0 10px' }}>
            <b>{rows.length} video</b>
            {(Object.keys(SOURCE_LABEL) as RefSource[]).map((k) => <span key={k} className="meta" style={{ marginLeft: 12 }}>{SOURCE_LABEL[k]}: <b>{cnt((r) => r.source_type === k)}</b></span>)}
            <span className="meta" style={{ marginLeft: 12 }}>Có file Drive: <b>{cnt((r) => !!r.drive_file_id)}</b></span>
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12, alignItems: 'center' }}>
            <input className="search" type="search" placeholder="Tìm mã VR, sản phẩm, creator, caption, link…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} />
            <select style={{ width: 'auto' }} value={store} onChange={(e) => { setStore(e.target.value); setProduct('all') }} aria-label="Lọc store">
              <option value="all">Tất cả store</option>
              {Object.entries(STORE_LABEL).map(([k, l]) => <option key={k} value={k}>{l} ({cnt((r) => r.store_id === k)})</option>)}
              <option value="none">Chưa gắn store ({cnt((r) => !r.store_id)})</option>
            </select>
            <select style={{ width: 'auto' }} value={product} onChange={(e) => setProduct(e.target.value)} aria-label="Lọc sản phẩm">
              <option value="all">Tất cả sản phẩm</option>
              {products.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <select style={{ width: 'auto' }} value={source} onChange={(e) => setSource(e.target.value as 'all' | RefSource)} aria-label="Lọc nguồn">
              <option value="all">Tất cả nguồn</option>
              {(Object.keys(SOURCE_LABEL) as RefSource[]).map((k) => <option key={k} value={k}>{SOURCE_LABEL[k]}</option>)}
            </select>
            <select style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc trạng thái">
              <option value="all">Mọi trạng thái</option>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <select style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sắp xếp">
              <option value="ref_no">Mã VR</option><option value="views">View cao nhất</option><option value="orders">Đơn cao nhất</option><option value="sales_28d">Bán 28 ngày cao nhất</option>
            </select>
          </div>
          {list.length === 0 ? <p className="note">Không có video nào khớp bộ lọc.</p> : (
            <div className="scroll">
              <table className="sp">
                <thead><tr>
                  <th>ID</th><th>Nguồn</th><th>Store</th><th>Sản phẩm</th><th>Creator</th><th>Nền tảng</th><th>Thời lượng</th>
                  <th>Số liệu video</th><th>Bán 28 / 90 ngày (SP)</th><th>File Drive</th><th>Trạng thái</th><th>Creative đã dùng</th>
                </tr></thead>
                <tbody>
                  {shown.map((v) => (
                    <tr key={v.id} style={{ cursor: 'pointer' }} onClick={() => setOpenId(v.id)}>
                      <td style={{ whiteSpace: 'nowrap' }}><b>VR-{v.ref_no}</b></td>
                      <td>{SOURCE_LABEL[v.source_type]}</td>
                      <td>{v.store_id ? STORE_LABEL[v.store_id] ?? v.store_id : <span className="note">—</span>}</td>
                      <td>{v.product_name ?? <span className="note">—</span>}</td>
                      <td>{v.creator ?? '—'}</td>
                      <td>{v.platform ?? '—'}</td>
                      <td>{v.duration_s ? `${v.duration_s}s` : '—'}</td>
                      <td>{metrics(v)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{v.sales_28d != null || v.sales_90d != null ? `${n(v.sales_28d)} / ${n(v.sales_90d)}` : '—'}</td>
                      <td>{v.drive_url ? <a href={v.drive_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Mở</a> : <span className="note">Chưa</span>}</td>
                      <td><Pill tone={TONE[v.status] ?? 'idle'}>{v.status}</Pill></td>
                      <td>{v.used_creative_id ?? <span className="note">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="note">{list.length}/{rows.length} video. Bấm một dòng để xem video và đủ cột số liệu.</p>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', margin: '8px 0' }}>
                <button className="link" disabled={cur <= 1} onClick={() => setPage(1)}>«</button>
                <button className="link" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>‹ Trước</button>
                <span>Trang <b>{cur}</b>/{pages} · {(cur - 1) * PAGE_SIZE + 1}–{Math.min(cur * PAGE_SIZE, list.length)}</span>
                <button className="link" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>Sau ›</button>
                <button className="link" disabled={cur >= pages} onClick={() => setPage(pages)}>»</button>
              </div>
            </div>
          )}
        </>
      )}
      {open ? <Detail v={open} onClose={() => setOpenId(null)} /> : null}
    </div>
  )
}
