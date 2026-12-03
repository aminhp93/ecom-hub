import { useEffect, useState } from 'react'
import type { Video } from '../data/types'
import { fetchVideoRefs, SOURCE_LABEL, STORE_LABEL, type VideoRef } from '../data/videoRefs'
import { driveFileUrl, fmtNum } from '../data/savedVideos'

// Bảng video_refs đọc một lần cho cả phiên (chỉ đọc), dùng chung mọi popup chi tiết creative.
let cache: Promise<VideoRef[]> | null = null
const load = () => (cache ??= fetchVideoRefs().catch((e) => { cache = null; throw e }))

const n = (v: number | null | undefined) => (v == null ? '—' : fmtNum(v))

/** Mục "Video reference" trong chi tiết creative: nối extra.ref_video_id / video_refs.used_creative_id với bảng video_refs (KAN-157). */
export function CreativeVideoRef({ v }: { v: Video }) {
  const [rows, setRows] = useState<VideoRef[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    load().then((r) => { if (live) setRows(r) }).catch((e: unknown) => { if (live) setErr(String(e)) })
    return () => { live = false }
  }, [])

  const rec = v as unknown as Record<string, unknown>
  const refId = rec.ref_video_id != null ? String(rec.ref_video_id) : null
  if (err) return <p className="note">Không đọc được bảng video_refs: {err}</p>
  if (!rows) return <p className="note">Đang tải…</p>
  const ids = [v.id, v.legacy_id].filter(Boolean)
  const hit = rows.filter((r) => (refId && r.video_id === refId) || (r.used_creative_id && ids.includes(r.used_creative_id)))
  if (!hit.length) return <p className="note">{refId ? `Chưa có dòng video_refs cho video ${refId}.` : 'Creative này chưa gắn video ref.'}</p>
  return (
    <>
      {hit.map((r) => (
        <div key={r.id} style={{ marginBottom: 6 }}>
          <b>VR-{r.ref_no}</b> · {SOURCE_LABEL[r.source_type]} · {r.store_id ? STORE_LABEL[r.store_id] ?? r.store_id : 'chưa gắn store'}
          <div>Creator: {r.creator ?? '—'} · {r.duration_s ? `${r.duration_s}s` : '—'}</div>
          <div className="note">{n(r.views)} view · {n(r.likes)} like · {n(r.orders)} đơn{r.gmv_usd != null ? ` · GMV $${n(r.gmv_usd)}` : ''}</div>
          <div>
            {r.drive_file_id ? <a href={driveFileUrl(r.drive_file_id)} target="_blank" rel="noreferrer">Drive</a> : <span className="note">Chưa có file Drive</span>}
            {r.url && <> · <a href={r.url} target="_blank" rel="noreferrer">Link gốc</a></>}
            {' · '}<a href="#/video-reference">Bảng video ref</a>
          </div>
        </div>
      ))}
    </>
  )
}
