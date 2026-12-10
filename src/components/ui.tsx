import { useEffect, useState, type ReactNode } from 'react'
import type { StoreStatus } from '../data/types'

export function Pill({ tone = 'idle', children }: { tone?: string; children: ReactNode }) {
  return <span className={`pill ${tone}`}>{children}</span>
}

export function StatusPill({ status }: { status: StoreStatus }) {
  return <Pill tone={status === 'Đang làm' ? 'ok' : status === 'Tạm dừng' ? 'warn' : 'idle'}>{status}</Pill>
}

export function Meter({ value, max }: { value: number; max: number }) {
  const pct = max ? Math.round((value * 100) / max) : 0
  return (
    <span className="meter">
      <i>
        <b style={{ width: `${pct}%` }} />
      </i>
      {value}/{max}
    </span>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label>
      {label}
      {children}
    </label>
  )
}

// Phát video/ảnh: đường dẫn tương đối được phục vụ qua /media/ (dev); URL https dùng trực tiếp.
export function DriveLink({ src }: { src: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (/^https?:/.test(src)) { setUrl(src); return }
    let live = true
    fetch(`/drive-id/${src.split('/').map(encodeURIComponent).join('/')}`).then((r) => r.json()).then((j) => { if (live && j.url) setUrl(j.url) }).catch(() => {})
    return () => { live = false }
  }, [src])
  return url ? <a href={url} target="_blank" rel="noreferrer">Mở trên Google Drive</a> : <span className="note">Chưa có link Drive</span>
}

export function Media({ src: raw, drive }: { src?: string | string[]; drive?: boolean }) {
  // media có thể là một đường dẫn hoặc danh sách (bài social copy từ video.media): danh sách thì hiện từng file
  if (Array.isArray(raw)) return <>{raw.filter((x) => typeof x === 'string' && x).map((x) => <Media key={x} src={x} drive={drive} />)}</>
  return typeof raw === 'string' ? <MediaOne src={raw} drive={drive} /> : null
}

function MediaOne({ src, drive }: { src: string; drive?: boolean }) {
  const [bad, setBad] = useState(false)
  if (!src) return null
  const url = /^https?:/.test(src) ? src : `/media/${src.split('/').map(encodeURIComponent).join('/')}`
  // Google Drive: link download trực tiếp trả về Content-Disposition: attachment nên thẻ <video> không phát được; dùng link preview (/file/d/<id>/preview) nhúng bằng iframe.
  const drivePreview = /drive\.google\.com\/file\/d\/[^/]+\/preview/.test(src)
  const el = bad ? <p className="note">Không mở được file: {src}</p>
    : drivePreview ? <iframe src={url} allow="autoplay; encrypted-media" allowFullScreen title={src.split('/').pop()} style={{ display: 'block', margin: '0 auto', height: 'min(72vh, 640px)', aspectRatio: '9 / 16', maxWidth: '100%', border: 0, background: '#111' }} />
    : /(\.(png|jpe?g|gif|webp)$|googleusercontent\.com\/d\/)/i.test(src) ? <img referrerPolicy="no-referrer" loading="lazy" className="media" src={url} alt="" onError={() => setBad(true)} />
    : <video className="media" src={url} controls preload="metadata" playsInline onError={() => setBad(true)} />
  const dlId = src.match(/drive\.google\.com\/file\/d\/([^/?]+)/)?.[1]
  const dl = dlId ? <a className="btn" href={`https://drive.google.com/uc?export=download&id=${dlId}`} target="_blank" rel="noreferrer" style={{ display: 'block', width: 'fit-content', margin: '6px auto' }}>⬇ Tải video về máy</a> : null
  if (!drive) return dl ? <>{el}{dl}</> : el
  return <div className="mdrive">{el}{dl}<p className="note full">{src.split('/').pop()} · <DriveLink src={src} /></p></div>
}
