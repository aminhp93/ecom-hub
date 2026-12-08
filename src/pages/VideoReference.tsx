import { useEffect, useMemo, useState } from 'react'
import { fetchVideoRefs, fetchRefUses, type RefUse, SOURCE_LABEL, STORE_LABEL, STATUSES, type RefSource, type VideoRef } from '../data/videoRefs'
import { drivePreviewUrl, driveFileUrl, driveDownloadUrl, driveThumbUrl, fmtNum } from '../data/savedVideos'
import { Pill } from '../components/ui'
import { Modal } from '../components/Modal'
import { RefCriteria } from '../components/RefAnalysis'
import type { Store } from '../data/types'
import type { RefAnalysis } from '../data/types'
import { requestOpenCreative } from '../creativeNav'
import { DEFAULT_SORT, SORT_LABEL, nextSort, sortRows, sortText, type SortKey, type SortState } from '../data/videoRefSort'

const PAGE_SIZE = 10
const SORT_KEYS: SortKey[] = ['ref_no', 'duration_s', 'views', 'likes', 'orders', 'gmv_usd', 'sales_28d', 'sales_90d']
const n = (v: number | null | undefined) => (v == null ? '—' : fmtNum(v))
const usd = (v: number | null | undefined) => (v == null ? '—' : `$${fmtNum(v)}`)
/** Một creative đã dùng ref: mã hiển thị + store để mở đúng chi tiết. */
interface Used { id: string; sid: string; legacy?: boolean }

/** Link mã creative; bấm mở chi tiết creative trong store tương ứng. */
function UsedList({ used }: { used: Used[] }) {
  if (!used.length) return <span className="note">—</span>
  return <>{used.map((u, i) => (
    <span key={u.id}>{i > 0 && ', '}<button type="button" className="link" style={{ padding: 0, font: 'inherit' }} onClick={() => requestOpenCreative(u.sid, u.id)} title={u.legacy ? `Suy từ creatives.extra.ref_video_id (chưa có trong video_ref_uses). Mở chi tiết ${u.id}` : `Mở chi tiết ${u.id}`}>{u.id}{u.legacy ? '*' : ''}</button></span>
  ))}</>
}

const EyeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" /><circle cx="12" cy="12" r="3" /></svg>
)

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

/** Nút sort trong header: hiện mũi tên chiều khi đang sort theo cột này. */
function SortBtn({ k, label, sort, onSort, title }: { k: SortKey; label: string; sort: SortState; onSort: (k: SortKey) => void; title?: string }) {
  const on = sort.key === k
  const arrow = on ? (sort.dir === 'asc' ? '↑' : '↓') : '↕'
  return (
    <button type="button" className="link" onClick={() => onSort(k)} aria-pressed={on} title={title ?? `Sắp xếp theo ${SORT_LABEL[k]}${on ? (sort.dir === 'asc' ? ' (đang tăng, bấm để giảm)' : ' (đang giảm, bấm để tăng)') : ''}`}
      aria-label={`Sắp xếp theo ${SORT_LABEL[k]}${on ? (sort.dir === 'asc' ? ', đang tăng' : ', đang giảm') : ''}`}
      style={{ padding: '0 3px', font: 'inherit', fontWeight: on ? 700 : 400, textDecoration: on ? 'underline' : 'none', whiteSpace: 'nowrap' }}>{label} <span aria-hidden="true" style={{ opacity: on ? 1 : 0.45 }}>{arrow}</span></button>
  )
}

function Detail({ v, used, stores, onClose }: { v: VideoRef; used: Used[]; stores?: Store[]; onClose: () => void }) {
  const row = (k: string, val: React.ReactNode) => <p style={{ margin: '0 0 4px' }}><b>{k}:</b> {val ?? '—'}</p>
  // Tiêu chí phân tích (Andrew 07/12/2026): lấy từ video_refs.extra.analysis khi có; nếu chưa ghi được
  // vào kho ref (UPDATE video_refs đang bị chặn) thì lấy từ creative đã dùng ref này (extra.ref_analysis / V0).
  const ownAnalysis = (v.extra as { analysis?: RefAnalysis } | null)?.analysis
  const creativeAnalysis = useMemo(() => {
    if (ownAnalysis) return null
    for (const u of used) {
      const st = (stores ?? []).find((s) => s.id === u.sid)
      const cv = st?.creative?.find((c) => c.id === u.id)
      const a = cv?.ref_analysis ?? cv?.versions?.find((e) => e.v === 0)?.analysis
      if (a) return { analysis: a, creativeId: u.id }
    }
    return null
  }, [ownAnalysis, used, stores])
  const analysis = ownAnalysis ?? creativeAnalysis?.analysis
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
      <h3 style={{ margin: '12px 0 4px' }}>Tiêu chí phân tích</h3>
      <RefCriteria analysis={analysis} />
      {creativeAnalysis && <p className="note">Lấy từ creative {creativeAnalysis.creativeId} — chưa ghi được vào kho ref (UPDATE video_refs bị chặn, chờ Amin chạy SQL).</p>}
      <h3 style={{ margin: '12px 0 4px' }}>Quản lý</h3>
      {row('Trạng thái', <Pill tone={TONE[v.status] ?? 'idle'}>{v.status}</Pill>)}
      {row('Quyền dùng', v.rights_status)}
      {row('Creative đã dùng', <UsedList used={used} />)}
      {row('Điểm tiềm năng', v.potential_score)}
      {row('Mã cũ', v.old_ref)}
      {v.caption && <p className="note" style={{ whiteSpace: 'pre-wrap' }}>{v.caption}</p>}
      {v.note && <p className="note">{v.note}</p>}
      <p style={{ margin: '8px 0 0' }}>
        {v.url && <a href={v.url} target="_blank" rel="noreferrer">Mở bài gốc</a>}
        {v.drive_file_id && <> · <a href={driveFileUrl(v.drive_file_id)} target="_blank" rel="noreferrer">Mở trên Drive</a> · <a href={driveDownloadUrl(v.drive_file_id)} target="_blank" rel="noreferrer">Tải về</a></>}
      </p>
    </Modal>
  )
}

export function VideoReference({ stores = [], fixedStore }: { stores?: Store[]; fixedStore?: string }) {
  const [rows, setRows] = useState<VideoRef[] | null>(null)
  const [uses, setUses] = useState<RefUse[] | null>(null)
  const [usesErr, setUsesErr] = useState('')
  const [err, setErr] = useState('')
  const [store, setStore] = useState(fixedStore ?? 'all')
  const [source, setSource] = useState<'all' | RefSource>('all')
  const [status, setStatus] = useState('all')
  const [product, setProduct] = useState('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT)
  const [usageFilter, setUsageFilter] = useState<'all' | 'unused' | 'used'>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  useEffect(() => {
    let live = true
    fetchVideoRefs().then((r) => { if (live) setRows(fixedStore ? r.filter((x) => x.store_id === fixedStore) : r) }).catch((e: unknown) => { if (live) setErr(String(e)) })
    fetchRefUses().then((u) => { if (live) setUses(u) }).catch((e: unknown) => { if (live) { setUses([]); setUsesErr(String(e)) } })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { setPage(1) }, [store, source, status, product, q, sort, usageFilter])

  // Nguồn chuẩn: bảng video_ref_uses (nhiều-nhiều, KAN-157). Dữ liệu cũ chỉ làm fallback cho creative CHƯA có dòng trong bảng:
  // creatives.extra.ref_video_id → video_refs.video_id và video_refs.used_creative_id; các mã đó có dấu * (chưa backfill).
  const usage = useMemo(() => {
    const m = new Map<string, Used[]>()
    const add = (ref: string, u: Used) => { const l = m.get(ref) ?? []; if (!l.some((x) => x.id === u.id)) l.push(u); m.set(ref, l) }
    // DB id (AQ-77-01) → creative trên web (aquanest-77-01) theo store và đuôi số
    const webId = (dbId: string, storeCode: string | undefined): Used => {
      const tail = dbId.replace(/^[A-Za-z]+-/, '')
      const st = stores.find((s) => s.name === (storeCode ? STORE_LABEL[storeCode] : undefined))
      const v = st?.creative.find((c) => c.id.endsWith(`-${tail}`))
      return v && st ? { id: v.id, sid: st.id } : { id: dbId, sid: st?.id ?? '' }
    }
    const linked = new Set<string>()
    for (const u of uses ?? []) { const w = webId(u.creative_id, u.creatives?.store_id); linked.add(w.id); add(u.ref_id, w) }
    const byVideo = new Map<string, string[]>()
    for (const r of rows ?? []) if (r.video_id) byVideo.set(r.video_id, [...(byVideo.get(r.video_id) ?? []), r.id])
    for (const st of stores) for (const c of st.creative) {
      if (linked.has(c.id)) continue
      const rv = (c as unknown as Record<string, unknown>).ref_video_id
      if (rv != null && String(rv)) for (const rid of byVideo.get(String(rv)) ?? []) add(rid, { id: c.id, sid: st.id, legacy: true })
    }
    return m
  }, [stores, uses, rows])
  const usedOf = (r: VideoRef): Used[] => {
    const out = [...(usage.get(r.id) ?? [])]
    if (r.used_creative_id && !out.some((x) => x.id === r.used_creative_id)) {
      const st = stores.find((s) => s.creative.some((c) => c.id === r.used_creative_id))
      if (st) out.push({ id: r.used_creative_id, sid: st.id, legacy: true })
    }
    return out
  }

  const products = useMemo(() => [...new Set((rows ?? []).filter((r) => store === 'all' || r.store_id === store).map((r) => r.product_name).filter(Boolean) as string[])].sort(), [rows, store])
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const out = (rows ?? []).filter((r) => {
      if (store !== 'all' && (r.store_id ?? 'none') !== store) return false
      if (source !== 'all' && r.source_type !== source) return false
      if (status !== 'all' && r.status !== status) return false
      if (product !== 'all' && r.product_name !== product) return false
      if (usageFilter !== 'all' && (usedOf(r).length > 0) !== (usageFilter === 'used')) return false
      if (needle) {
        const hay = `${r.product_name ?? ''} ${r.creator ?? ''} ${r.caption ?? ''} ${r.url ?? ''} ${r.video_id ?? ''} ${r.old_ref ?? ''} ${r.drive_file_id ?? ''} ${r.id} VR-${r.ref_no} ${usedOf(r).map((u) => u.id).join(' ')}`.toLowerCase()
        // Dán link gốc (có thể thừa query/dấu / cuối): thử cả nguyên link lẫn mã cuối đường dẫn (reel/video id)
        const key = /^https?:\/\//.test(needle) ? (needle.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() ?? '') : ''
        if (!hay.includes(needle.replace(/^@/, '')) && !(key && hay.includes(key))) return false
      }
      return true
    })
    return sortRows(out, sort, (r) => usedOf(r).length > 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, store, source, status, product, q, sort, usageFilter, usage])
  const onSort = (k: SortKey) => setSort((cur) => nextSort(cur, k))
  const cnt = (f: (r: VideoRef) => boolean) => (rows ?? []).filter(f).length
  const open = rows?.find((r) => r.id === openId) ?? null
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const cur = Math.min(page, pages)
  const shown = list.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE)

  return (
    <div>
      <h1 style={{ margin: '0 0 4px' }}>Video reference</h1>
      <p className="note" style={{ margin: '0 0 12px' }}>
        {fixedStore ? `Video ref của ${STORE_LABEL[fixedStore] ?? fixedStore}, lọc từ bảng chung. Nguồn: ` : 'Một bảng gộp mọi video ref của mọi store từ 4 nguồn: '} FastMoss (video liên quan của sản phẩm trong Market Research), ad đối thủ, Facebook Reel đối thủ, link public Amin thêm (TikTok/YouTube/Instagram).
        Dữ liệu đọc live từ bảng Supabase <code>video_refs</code> (KAN-157). Ref phải có file trong Drive trước khi dùng gen (Cổng 0).
      </p>
      {err ? <div className="card"><p><b>Không đọc được bảng video_refs.</b> {err}</p></div>
        : rows === null || uses === null ? <p className="note">Đang tải…</p> : (
        <>
          <p style={{ margin: '0 0 10px' }}>
            <b>{rows.length} video</b>
            {(Object.keys(SOURCE_LABEL) as RefSource[]).map((k) => <span key={k} className="meta" style={{ marginLeft: 12 }}>{SOURCE_LABEL[k]}: <b>{cnt((r) => r.source_type === k)}</b></span>)}
            <span className="meta" style={{ marginLeft: 12 }}>Có file Drive: <b>{cnt((r) => !!r.drive_file_id)}</b></span>
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12, alignItems: 'center' }}>
            <input className="search" type="search" placeholder="Tìm mã VR / ID video, link gốc, creator, sản phẩm, caption…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} />
            {!fixedStore && <select style={{ width: 'auto' }} value={store} onChange={(e) => { setStore(e.target.value); setProduct('all') }} aria-label="Lọc store">
              <option value="all">Tất cả store</option>
              {Object.entries(STORE_LABEL).map(([k, l]) => <option key={k} value={k}>{l} ({cnt((r) => r.store_id === k)})</option>)}
              <option value="none">Chưa gắn store ({cnt((r) => !r.store_id)})</option>
            </select>}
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
            <select style={{ width: 'auto' }} value={usageFilter} onChange={(e) => setUsageFilter(e.target.value as 'all' | 'unused' | 'used')} aria-label="Lọc đã dùng / chưa dùng">
              <option value="all">Tất cả (đã + chưa dùng)</option>
              <option value="unused">Chưa dùng ({cnt((r) => usedOf(r).length === 0)})</option>
              <option value="used">Đã dùng ({cnt((r) => usedOf(r).length > 0)})</option>
            </select>
            <select style={{ width: 'auto' }} value={`${sort.key}:${sort.dir}`} onChange={(e) => { const [key, dir] = e.target.value.split(':'); setSort({ key: key as SortKey, dir: dir as SortState['dir'] }) }} aria-label="Sắp xếp">
              <option value="unused_first:desc">Chưa dùng trước (view cao)</option>
              {SORT_KEYS.flatMap((k) => (['asc', 'desc'] as const).map((d) => <option key={`${k}:${d}`} value={`${k}:${d}`}>{SORT_LABEL[k]} {d === 'asc' ? '↑ tăng' : '↓ giảm'}</option>))}
            </select>
            <span className="meta" aria-live="polite">Đang sắp xếp: <b>{sortText(sort)}</b></span>
          </div>
          {list.length === 0 ? <p className="note">Không có video nào khớp bộ lọc.</p> : (
            <div className="scroll">
              <table className="sp">
                <thead><tr>
                  <th><SortBtn k="ref_no" label="ID" sort={sort} onSort={onSort} /></th><th>Thumbnail</th><th>Nguồn</th>{!fixedStore && <th>Store</th>}<th>Sản phẩm</th><th>Creator</th><th>Nền tảng</th>
                  <th><SortBtn k="duration_s" label="Thời lượng" sort={sort} onSort={onSort} /></th>
                  <th>Số liệu video<div className="note" style={{ fontWeight: 400 }}>Sắp theo:{' '}
                    <SortBtn k="views" label="View" sort={sort} onSort={onSort} /><SortBtn k="likes" label="Like" sort={sort} onSort={onSort} /><SortBtn k="orders" label="Đơn" sort={sort} onSort={onSort} /><SortBtn k="gmv_usd" label="GMV" sort={sort} onSort={onSort} /></div></th>
                  <th>Bán 28 / 90 ngày (SP)<div className="note" style={{ fontWeight: 400 }}>Sắp theo:{' '}
                    <SortBtn k="sales_28d" label="28 ngày" sort={sort} onSort={onSort} /><SortBtn k="sales_90d" label="90 ngày" sort={sort} onSort={onSort} /></div></th><th>File Drive</th><th>Trạng thái</th><th>Creative đã dùng</th><th>Xem</th>
                </tr></thead>
                <tbody>
                  {shown.map((v) => (
                    <tr key={v.id}>
                      <td style={{ whiteSpace: 'nowrap' }}><b>VR-{v.ref_no}</b></td>
                      <td>{v.drive_file_id
                        ? <button type="button" onClick={() => setOpenId(v.id)} aria-label={`Xem chi tiết VR-${v.ref_no}`} title="Bấm để xem video" style={{ padding: 0, border: 0, background: 'none', cursor: 'pointer', display: 'block' }}><img src={driveThumbUrl(v.drive_file_id, 200)} alt={`Thumbnail VR-${v.ref_no}`} loading="lazy" style={{ width: 54, height: 96, objectFit: 'cover', borderRadius: 4, display: 'block' }} /></button>
                        : <span className="note">—</span>}</td>
                      <td>{SOURCE_LABEL[v.source_type]}</td>
                      {!fixedStore && <td>{v.store_id ? STORE_LABEL[v.store_id] ?? v.store_id : <span className="note">—</span>}</td>}
                      <td>{v.product_name ?? <span className="note">—</span>}</td>
                      <td>{v.creator ?? '—'}</td>
                      <td>{v.platform ?? '—'}</td>
                      <td>{v.duration_s ? `${v.duration_s}s` : '—'}</td>
                      <td>{metrics(v)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{v.sales_28d != null || v.sales_90d != null ? `${n(v.sales_28d)} / ${n(v.sales_90d)}` : '—'}</td>
                      <td>{v.drive_url ? <a href={v.drive_url} target="_blank" rel="noreferrer">Mở</a> : <span className="note">Chưa</span>}</td>
                      <td><Pill tone={TONE[v.status] ?? 'idle'}>{v.status}</Pill></td>
                      <td><UsedList used={usedOf(v)} /></td>
                      <td><button type="button" className="link" onClick={() => setOpenId(v.id)} aria-label={`Xem chi tiết VR-${v.ref_no}`} title="Xem chi tiết" style={{ padding: 4, display: 'inline-flex' }}><EyeIcon /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="note">{list.length}/{rows.length} video. Bấm icon mắt ở cột Xem để mở video và đủ cột số liệu; bấm mã creative để mở chi tiết creative. Nguồn “Creative đã dùng”: bảng video_ref_uses (liên kết đã backfill có bằng chứng); mã có dấu * là suy từ dữ liệu cũ, chưa có trong bảng.{usesErr ? ` Không đọc được video_ref_uses (${usesErr}); đang dùng dữ liệu cũ.` : ''}</p>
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
      {open ? <Detail v={open} used={usedOf(open)} stores={stores} onClose={() => setOpenId(null)} /> : null}
    </div>
  )
}
