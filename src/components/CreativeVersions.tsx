import { useState } from 'react'
import { Pill } from './ui'
import type { Video, CreativeVersion } from '../data/types'

/** Bảng Output theo version (KAN-165, Amin 07/12/2026): mỗi dòng một version v1, v2, ..., kèm thay đổi so với bản trước và các yếu tố chính của video (nhạc, chữ, cảnh, hình ảnh). Đọc từ creatives.extra.versions. */

type Elem = 'music' | 'text' | 'scene' | 'image'
interface State { music: string; text: string; scene: string; image: string }
const FIELD_ELEM: Record<string, Elem> = {
  audio_track: 'music', text_lines: 'text', end_text: 'text', scene_structure: 'scene',
  product: 'image', character_and_image_style: 'image', character_motion: 'image', details_changed_vs_gc20: 'image',
}
const FIELD_LABEL: Record<string, string> = {
  audio_track: 'Nhạc', text_lines: 'Chữ', end_text: 'Chữ cuối (CTA)', scene_structure: 'Cảnh', product: 'Sản phẩm / artwork',
  character_and_image_style: 'Nhân vật, hình ảnh', character_motion: 'Chuyển động', details_changed_vs_gc20: 'Chi tiết khác ref', duration: 'Thời lượng',
}
const fmtText = (t?: Record<string, string>) => t ? [t.hook && `Hook: ${t.hook}`, t.mid && `Giữa: ${t.mid}`, t.cta_interest && `CTA: ${t.cta_interest}`].filter(Boolean).join(' · ') : ''

/** Dựng "trạng thái" từng version bằng cách kế thừa từ version cha rồi áp change_set; trả kèm tập yếu tố bị đổi ở version đó. */
export function deriveVersions(vs: CreativeVersion[], rootText?: Record<string, string>): Array<{ ver: CreativeVersion; st: State; changed: Set<Elem> }> {
  const byOut = new Map(vs.map((x) => [x.output_id, x]))
  const firstFrom = (field: string) => vs.flatMap((x) => x.change_set ?? []).find((c) => c.field === field && c.from)?.from ?? ''
  const baseText = (() => { const t = { ...(rootText ?? {}) }; delete t.cta_interest; return fmtText(t) })()
  const memo = new Map<string, State>()
  const stateOf = (x: CreativeVersion): State => {
    const key = x.output_id ?? String(x.v)
    const hit = memo.get(key); if (hit) return hit
    const parent = x.parent ? byOut.get(x.parent) : undefined
    const st: State = parent ? { ...stateOf(parent) } : {
      music: firstFrom('audio_track'),
      text: (x.change_set ?? []).find((c) => c.field === 'text_lines')?.to ?? baseText,
      scene: firstFrom('scene_structure') || '',
      image: (x.change_set ?? []).find((c) => c.field === 'product')?.to ?? '',
    }
    if (parent) {
      for (const c of x.change_set ?? []) {
        const f = c.field; if (!f) continue
        const e = FIELD_ELEM[f]; if (!e || !c.to) continue
        st[e] = c.field === 'end_text' ? `${st.text} · CTA: ${c.to}` : c.to
      }
    }
    memo.set(key, st); return st
  }
  return vs.map((ver) => ({ ver, st: stateOf(ver), changed: new Set((ver.change_set ?? []).map((c) => (c.field ? FIELD_ELEM[c.field] : undefined)).filter(Boolean) as Elem[]) }))
}

export function Clamp({ t, n = 150 }: { t: string; n?: number }) {
  const [open, setOpen] = useState(false)
  if (!t) return <span className="note">—</span>
  if (t.length <= n) return <>{t}</>
  return <>{open ? t : `${t.slice(0, n)}…`} <button type="button" className="link" style={{ padding: 0, font: 'inherit' }} onClick={() => setOpen(!open)}>{open ? 'thu gọn' : 'xem đủ'}</button></>
}

const mediaUrl = (src: string) => /^https?:/.test(src) ? src : `/media/${src.split('/').map(encodeURIComponent).join('/')}`

function VideoCell({ ver, file }: { ver: CreativeVersion; file?: string }) {
  const drive = ver.drive_file_id ? `https://drive.google.com/file/d/${ver.drive_file_id}/view` : undefined
  return (
    <div className="cv-vid">
      {file ? <video className="cv-pv" src={`${mediaUrl(file)}#t=0.5`} controls preload="metadata" playsInline /> : drive ? <iframe className="cv-pv" src={drive.replace('/view', '/preview')} allow="autoplay; encrypted-media" allowFullScreen title={ver.output_id} /> : <span className="note">Chưa có video</span>}
      {drive ? <div className="note"><a href={drive} target="_blank" rel="noreferrer">Mở Drive</a></div> : null}
    </div>
  )
}

export function VersionTable({ v }: { v: Video }) {
  const vs = v.versions
  if (!vs?.length) return null
  const rows = deriveVersions(vs, v.text_lines)
  const files = v.media ? (Array.isArray(v.media) ? v.media : [v.media]) : []
  const byIndex = files.length === vs.length
  return (
    <div className="cv-wrap">
      <table className="cv-tbl">
        <thead><tr><th>Version</th><th>Video</th><th>Thay đổi so với bản trước</th><th>Nhạc</th><th>Chữ</th><th>Cảnh</th><th>Hình ảnh</th><th>Kiểm</th></tr></thead>
        <tbody>
          {rows.map(({ ver, st, changed }, i) => (
            <tr key={ver.output_id ?? ver.v}>
              <td className="cv-v"><b>v{ver.v}</b><div>{ver.form ? <Pill tone={ver.form === 'interest_cta' ? 'warn' : 'idle'}>{ver.form}</Pill> : null}</div><div className="note">{ver.version_type ?? ver.version ?? 'bản gốc (control)'}</div>{ver.parent ? <div className="note">từ {vs.find((x) => x.output_id === ver.parent) ? `v${vs.find((x) => x.output_id === ver.parent)!.v}` : '—'}</div> : null}</td>
              <td><VideoCell ver={ver} file={byIndex ? files[i] : undefined} /></td>
              <td className="cv-ch">
                {(ver.change_set ?? []).length ? <ul>{ver.change_set!.map((c, k) => <li key={k}><b>{FIELD_LABEL[c.field ?? ''] ?? c.field}</b>{c.from ? <div className="cv-from"><i>trước:</i> <Clamp t={c.from} n={90} /></div> : null}<div className="cv-to"><i>nay:</i> <Clamp t={c.to ?? ''} n={140} /></div></li>)}</ul> : <span className="note">—</span>}
                {ver.change_reason ? <details className="cv-why"><summary>Lý do</summary>{ver.change_reason}</details> : null}
              </td>
              <td className={changed.has('music') ? 'cv-chg' : ''}><Clamp t={ver.music?.track_name ? `${ver.music.track_name}${ver.music.artist ? ` — ${ver.music.artist}` : ''}` : st.music} n={100} /></td>
              <td className={changed.has('text') ? 'cv-chg' : ''}><Clamp t={st.text} n={140} /></td>
              <td className={changed.has('scene') ? 'cv-chg' : ''}><Clamp t={st.scene} n={140} /></td>
              <td className={changed.has('image') ? 'cv-chg' : ''}><Clamp t={st.image} n={140} /></td>
              <td className="note"><Clamp t={ver.verify_status ?? ver.verification_status ?? ''} n={80} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Video reference: preview lớn + bảng phân tích theo tiêu chí (nhạc, chữ, cảnh, hình ảnh). Dữ liệu ở extra.ref_analysis; thiếu thì ghi "Chưa phân tích". */
export function RefAnalysis({ v }: { v: Video }) {
  const path = v.ref_path_rel
  const driveId = v.ref_drive_url?.match(/drive\.google\.com\/file\/d\/([^/]+)/)?.[1]
  const a = v.ref_analysis
  const rows: Array<[string, string | undefined]> = [
    ['Nhạc', a?.music], ['Chữ', a?.text_lines], ['Cảnh', a?.scene], ['Hình ảnh', a?.imagery], ['Thời lượng', a?.duration_s != null ? `${a.duration_s}s` : undefined],
  ]
  return (
    <div className="ra">
      <div className="ra-pv">
        {path ? <video className="ra-v" src={`${mediaUrl(path)}#t=0.5`} controls preload="metadata" playsInline />
          : driveId ? <iframe className="ra-v" src={`https://drive.google.com/file/d/${driveId}/preview`} allow="autoplay; encrypted-media" allowFullScreen title="Video reference" />
          : <span className="note">No reference</span>}
        {v.ref_label ? <div className="note">{v.ref_label}</div> : null}
        {v.ref_drive_url ? <div><a href={v.ref_drive_url} target="_blank" rel="noreferrer">Mở Drive</a></div> : null}
      </div>
      <div className="ra-tb">
        <table className="cv-tbl">
          <thead><tr><th>Tiêu chí</th><th>Video reference</th></tr></thead>
          <tbody>{rows.map(([k, t]) => <tr key={k}><td><b>{k}</b></td><td>{t || <span className="note">Chưa phân tích</span>}</td></tr>)}</tbody>
        </table>
        <div className="note">{a ? `Phân tích ${a.date ?? ''} · ${a.source ?? ''}` : 'Chưa có phân tích ref. Cần xem/nghe ref rồi điền extra.ref_analysis.'}</div>
      </div>
    </div>
  )
}
