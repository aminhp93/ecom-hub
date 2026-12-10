import { useEffect, useMemo, useState } from 'react'
import {
  fetchSavedVideos,
  drivePreviewUrl,
  driveFileUrl,
  driveThumbUrl,
  fmtNum,
  STORE_FIT_LABEL,
  FIT_RATING_LABEL,
  type SavedVideo,
} from '../data/savedVideos'
import { Pill } from '../components/ui'
import { Modal } from '../components/Modal'

type FitFilter = 'all' | 'WW' | 'AN' | 'HB' | 'GC' | 'none'
type PlatformFilter = 'all' | 'tiktok' | 'instagram'
type SortKey = 'views' | 'likes' | 'upload_date'

const FIT_OPTIONS: Array<[FitFilter, string]> = [
  ['all', 'Tất cả store'],
  ['WW', 'WhiskerWall'],
  ['AN', 'AquaNest'],
  ['HB', 'HeartBond'],
  ['GC', 'GraceCanvas'],
  ['none', 'Không hợp store'],
]

const FIT_TONE: Record<string, string> = { strong: 'ok', medium: 'warn', weak: 'idle', none: 'idle' }

function isMissingTable(err: unknown): boolean {
  return err instanceof Error && /404/.test(err.message)
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="meta" style={{ marginRight: 10 }}>
      {label}: <b>{value}</b>
    </span>
  )
}

function VideoCard({ v, onOpen }: { v: SavedVideo; onOpen: () => void }) {
  const poster = v.drive_file_id ? driveThumbUrl(v.drive_file_id) : undefined
  return (
    <article className="card" style={{ cursor: 'pointer', overflow: 'hidden' }} onClick={onOpen}>
      {poster ? (
        <img referrerPolicy="no-referrer" src={poster} alt="" style={{ width: '100%', aspectRatio: '9 / 16', objectFit: 'cover', display: 'block', background: '#111' }} loading="lazy" />
      ) : (
        <div style={{ width: '100%', aspectRatio: '9 / 16', background: '#222', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>
          {v.platform === 'instagram' ? 'Instagram' : 'TikTok'}
        </div>
      )}
      <div style={{ padding: '8px 10px' }}>
        <p style={{ fontWeight: 700, margin: '0 0 4px', fontSize: 14 }}>{v.product || 'Chưa rõ sản phẩm'}</p>
        <p className="meta" style={{ margin: '0 0 6px' }}>
          {v.uploader || '—'} · {v.platform === 'instagram' ? 'Instagram' : 'TikTok'}
          {v.upload_date ? ` · ${v.upload_date}` : ''}
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <Stat label="View" value={fmtNum(v.views)} />
          <Stat label="Like" value={fmtNum(v.likes)} />
          <Stat label="Comment" value={fmtNum(v.comments)} />
        </p>
        <p style={{ margin: 0 }}>
          <Pill tone={FIT_TONE[v.fit_rating ?? 'none'] ?? 'idle'}>
            {STORE_FIT_LABEL[v.store_fit ?? 'none'] ?? v.store_fit} · {FIT_RATING_LABEL[v.fit_rating ?? 'none'] ?? v.fit_rating}
          </Pill>
        </p>
      </div>
    </article>
  )
}

function Detail({ v, onClose }: { v: SavedVideo; onClose: () => void }) {
  return (
    <Modal title={v.product || v.id} onClose={onClose} wide>
      {v.drive_file_id ? (
        <iframe
          title="Video đã lưu"
          src={drivePreviewUrl(v.drive_file_id)}
          style={{ width: '100%', aspectRatio: '9 / 16', maxHeight: '60vh', border: 0, background: '#111' }}
          allow="autoplay; encrypted-media"
          allowFullScreen
        />
      ) : (
        <p className="note">Video gốc chưa có trên Drive — xem ở link gốc bên dưới.</p>
      )}
      <p style={{ margin: '10px 0 4px' }}>
        <b>{v.uploader || '—'}</b> · {v.platform === 'instagram' ? 'Instagram' : 'TikTok'}
        {v.upload_date ? ` · đăng ${v.upload_date}` : ''}
        {v.duration_s ? ` · ${v.duration_s}s` : ''}
      </p>
      <p style={{ margin: '0 0 8px' }}>
        <Stat label="View" value={fmtNum(v.views)} />
        <Stat label="Like" value={fmtNum(v.likes)} />
        <Stat label="Comment" value={fmtNum(v.comments)} />
        <Stat label="Repost" value={fmtNum(v.reposts)} />
        <Stat label="Save" value={fmtNum(v.saves)} />
      </p>
      {v.caption ? <p className="note" style={{ whiteSpace: 'pre-wrap' }}>{v.caption}</p> : null}
      <h3 style={{ margin: '12px 0 4px' }}>Sản phẩm</h3>
      <p style={{ margin: '0 0 4px' }}>{v.product_desc || '—'}</p>
      <p style={{ margin: '0 0 4px' }}>
        <b>Giá:</b> {v.price || '—'}
        {v.price_source && v.price_source !== 'not verified' ? (
          <> · <a href={v.price_source} target="_blank" rel="noreferrer">nguồn giá</a></>
        ) : null}
      </p>
      <p style={{ margin: '0 0 4px' }}>
        <b>Shop:</b> {v.shop || '—'}
        {v.shop_source && v.shop_source !== 'not verified' ? (
          <> · <a href={v.shop_source} target="_blank" rel="noreferrer">nguồn shop</a></>
        ) : null}
      </p>
      <p style={{ margin: '0 0 4px' }}>
        <b>Bán từ:</b> {v.selling_since || '—'}
      </p>
      <p style={{ margin: '0 0 4px' }}>
        <b>Cạnh tranh:</b> {v.competition || '—'}
        {v.competition_source && v.competition_source !== 'not verified' ? (
          <> · <a href={v.competition_source} target="_blank" rel="noreferrer">nguồn</a></>
        ) : null}
      </p>
      <h3 style={{ margin: '12px 0 4px' }}>Hợp store</h3>
      <p style={{ margin: '0 0 8px' }}>
        <Pill tone={FIT_TONE[v.fit_rating ?? 'none'] ?? 'idle'}>
          {STORE_FIT_LABEL[v.store_fit ?? 'none'] ?? v.store_fit} · {FIT_RATING_LABEL[v.fit_rating ?? 'none'] ?? v.fit_rating}
        </Pill>
      </p>
      <p style={{ margin: '0 0 8px' }}>{v.fit_reason || '—'}</p>
      <p style={{ margin: 0 }}>
        {v.url ? <a href={v.url} target="_blank" rel="noreferrer">Mở bài gốc</a> : null}
        {v.drive_file_id ? (
          <> · <a href={driveFileUrl(v.drive_file_id)} target="_blank" rel="noreferrer">Mở video trên Drive</a></>
        ) : null}
      </p>
    </Modal>
  )
}

export function SavedVideos() {
  const [rows, setRows] = useState<SavedVideo[] | null>(null)
  const [err, setErr] = useState<Error | null>(null)
  const [fit, setFit] = useState<FitFilter>('all')
  const [platform, setPlatform] = useState<PlatformFilter>('all')
  const [sort, setSort] = useState<SortKey>('views')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    fetchSavedVideos()
      .then((r) => { if (live) setRows(r) })
      .catch((e: unknown) => { if (live) setErr(e instanceof Error ? e : new Error(String(e))) })
    return () => { live = false }
  }, [])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows?.length ?? 0 }
    for (const r of rows ?? []) c[r.store_fit ?? 'none'] = (c[r.store_fit ?? 'none'] ?? 0) + 1
    return c
  }, [rows])

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const out = (rows ?? []).filter((r) => {
      if (fit !== 'all' && (r.store_fit ?? 'none') !== fit) return false
      if (platform !== 'all' && r.platform !== platform) return false
      if (needle && !`${r.product ?? ''} ${r.uploader ?? ''} ${r.caption ?? ''}`.toLowerCase().includes(needle)) return false
      return true
    })
    const num = (n: number | null | undefined) => n ?? -1
    out.sort((a, b) => {
      if (sort === 'likes') return num(b.likes) - num(a.likes)
      if (sort === 'upload_date') return String(b.upload_date ?? '').localeCompare(String(a.upload_date ?? ''))
      return num(b.views) - num(a.views)
    })
    return out
  }, [rows, fit, platform, sort, q])

  const open = rows?.find((r) => r.id === openId) ?? null

  return (
    <div>
      <h1 style={{ margin: '0 0 4px' }}>Saved Videos</h1>
      <p className="note" style={{ margin: '0 0 12px' }}>
        Video TikTok / Instagram đã lưu (1/12/2026) + research sản phẩm + đánh giá hợp store.
        Video gốc lưu trên Google Drive, dữ liệu đọc live từ bảng Supabase <code>saved_videos</code>.
      </p>

      {err ? (
        <div className="card">
          <p><b>Không đọc được bảng saved_videos.</b> {err.message}</p>
          {isMissingTable(err) ? (
            <p className="note">
              Bảng chưa tồn tại. Chạy file <code>supabase/005-saved-videos.sql</code> trong Supabase Dashboard &gt; SQL Editor,
              rồi chèn 39 dòng từ <code>saved-videos/research.json</code> bằng connector sb.py. Trang này sẽ tự hiện dữ liệu sau đó.
            </p>
          ) : (
            <p className="note">Kiểm tra VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local rồi tải lại trang.</p>
          )}
        </div>
      ) : rows === null ? (
        <p className="note">Đang tải…</p>
      ) : rows.length === 0 ? (
        <div className="card">
          <p>Bảng <code>saved_videos</code> chưa có dữ liệu.</p>
          <p className="note">Chèn 39 dòng từ <code>saved-videos/research.json</code> bằng connector sb.py rồi tải lại trang.</p>
        </div>
      ) : (
        <>
          <p style={{ margin: '0 0 10px' }}>
            <b>{rows.length} video</b>
            {FIT_OPTIONS.filter(([k]) => k !== 'all').map(([k, label]) => (
              <span key={k} className="meta" style={{ marginLeft: 12 }}>{label}: <b>{counts[k] ?? 0}</b></span>
            ))}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12, alignItems: 'center' }}>
            <input
              className="search"
              type="search"
              placeholder="Tìm sản phẩm / tài khoản / caption…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ minWidth: 220 }}
            />
            <select value={fit} onChange={(e) => setFit(e.target.value as FitFilter)} aria-label="Lọc theo store">
              {FIT_OPTIONS.map(([k, label]) => <option key={k} value={k}>{label}{k !== 'all' ? ` (${counts[k] ?? 0})` : ''}</option>)}
            </select>
            <select value={platform} onChange={(e) => setPlatform(e.target.value as PlatformFilter)} aria-label="Lọc theo nền tảng">
              <option value="all">Tất cả nền tảng</option>
              <option value="tiktok">TikTok</option>
              <option value="instagram">Instagram</option>
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sắp xếp">
              <option value="views">View cao nhất</option>
              <option value="likes">Like cao nhất</option>
              <option value="upload_date">Mới đăng nhất</option>
            </select>
          </div>
          {list.length === 0 ? (
            <p className="note">Không có video nào khớp bộ lọc.</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
              {list.map((v) => <VideoCard key={v.id} v={v} onOpen={() => setOpenId(v.id)} />)}
            </div>
          )}
        </>
      )}
      {open ? <Detail v={open} onClose={() => setOpenId(null)} /> : null}
    </div>
  )
}
