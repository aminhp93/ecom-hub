import { useEffect, useMemo, useState } from 'react'
import type { RefAnalysis, Store } from '../data/types'
import { Modal } from './Modal'
import { Field, Media } from './ui'
import { Thumb } from './CreativeBoard'
import { RefCriteria, REF_CRITERIA } from './RefAnalysis'
import { fetchVideoRefs, type VideoRef } from '../data/videoRefs'
import { drivePreviewUrl, driveFileUrl, fmtNum } from '../data/savedVideos'
import { createCreativeDraft, type NewCreativeDraft } from '../data/supabaseRepo'

// Mã store trong bảng video_refs (giống StoreDetail.tsx).
const CODE: Record<string, string> = { whiskerwall: 'WW', aquanest: 'AQ', heartbond: 'HB', gracecanvas: 'GC' }
const PAGE_SIZE = 10

// Bảng video_refs đọc một lần cho cả phiên (chỉ đọc), giống CreativeVideoRef.
let refsCache: Promise<VideoRef[]> | null = null
const loadRefs = () => (refsCache ??= fetchVideoRefs().catch((e) => { refsCache = null; throw e }))

const n = (v: number | null | undefined) => (v == null ? '—' : fmtNum(v))

/** Nguồn xem preview của 1 ref: ưu tiên path_rel (/media/), rồi Drive preview từ drive_file_id. */
function refPreviewSrc(r: VideoRef): string | undefined {
  if (r.path_rel) return r.path_rel
  if (r.drive_file_id) return drivePreviewUrl(r.drive_file_id)
  return undefined
}

/**
 * Tiêu chí phân tích của 1 ref (Andrew 07/12/2026) — cùng thứ tự ưu tiên với trang Video reference:
 * 1) video_refs.extra.analysis (khi đã ghi được vào kho ref);
 * 2) creative đã dùng ref này trong store (extra.ref_analysis / V0 analysis);
 * 3) không có thì undefined → UI hiện "chưa có dữ liệu", không bịa.
 * (UPDATE video_refs đang bị chặn nên đa số ref chỉ có dữ liệu ở nhánh 2.)
 */
function resolveAnalysis(ref: VideoRef, store: Store): { analysis?: RefAnalysis | null; source: 'video_refs' | 'creative' | 'none'; creativeId?: string } {
  const own = (ref.extra as { analysis?: RefAnalysis } | null)?.analysis
  if (own) return { analysis: own, source: 'video_refs' }
  const byVideo = store.creative.find((c) => String((c as unknown as Record<string, unknown>).ref_video_id ?? '') === String(ref.video_id ?? '') && ref.video_id)
  const byId = !byVideo ? store.creative.find((c) => String((c as unknown as Record<string, unknown>).reference_id ?? '') === ref.id) : undefined
  const cv = byVideo ?? byId
  const a = cv?.ref_analysis ?? cv?.versions?.find((e) => e.v === 0)?.analysis
  if (a && cv) return { analysis: a, source: 'creative', creativeId: cv.id }
  return { analysis: undefined, source: 'none' }
}

/** Tiêu chí duyệt suy ra từ phân tích: mỗi tiêu chí 1 câu hướng dẫn gen, user sửa được ở bước 3. */
function deriveCriteria(a?: RefAnalysis | null): Record<string, string> {
  const t = (v?: string | null) => (v == null || v === '' ? '' : v)
  const num = (v?: number | null) => (v == null ? '' : String(v))
  return {
    music: a?.music ? `Keep the mood: ${t(a.music)} — use only an approved track of the same mood, NEVER reuse the ref music.` : '',
    text_lines: a?.text_lines ? `Text follows the ref: ${t(a.text_lines)} — write fresh copy in the store theme, do not copy verbatim.` : '',
    scene: a?.scene ? `Scene follows the ref: ${t(a.scene)} — keep the natural setting, change only small details inside.` : '',
    imagery: a?.imagery ? `Imagery: ${t(a.imagery)} — use the store's real product/artwork, never the competitor artwork.` : '',
    duration_s: a?.duration_s ? `Ref is ${num(a.duration_s)}s → standard 15–20s.` : '',
    structure_beats: a?.structure_beats ? `Structure: ${t(a.structure_beats)}` : '',
    hook: a?.hook ? `Hook: ${t(a.hook)}` : '',
    cta: a?.cta ? `CTA: ${t(a.cta)} — no purchase CTA in the video; an interest CTA (if any) goes in the caption only.` : '',
    people: a?.people ? `People: ${t(a.people)}` : '',
    tone_mood: a?.tone_mood ? `Tone: ${t(a.tone_mood)}` : '',
  }
}

interface Props {
  store: Store
  onClose: () => void
  /** Nhận Store mới nhất (đã có Draft) để CreativeBoard hiện ngay trong list. */
  onCreated: (fresh: Store) => void | Promise<void>
}

type Step = 'pick' | 'review' | 'criteria'

export function CreateCreativeModal({ store, onClose, onCreated }: Props) {
  const code = CODE[store.id] ?? ''
  const [step, setStep] = useState<Step>('pick')
  const [refs, setRefs] = useState<VideoRef[] | null>(null)
  const [refsErr, setRefsErr] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<VideoRef | null>(null)
  const [analysis, setAnalysis] = useState<{ analysis?: RefAnalysis | null; source: 'video_refs' | 'creative' | 'none'; creativeId?: string }>({ source: 'none' })
  const [approved, setApproved] = useState<Record<string, boolean>>({})
  const [texts, setTexts] = useState<Record<string, string>>({})
  const [titleText, setTitleText] = useState('')
  const [videoType, setVideoType] = useState<'sales_video' | 'social_structure'>('social_structure')
  const [productId, setProductId] = useState('')
  const [creating, setCreating] = useState(false)
  const [createErr, setCreateErr] = useState('')

  useEffect(() => {
    let live = true
    loadRefs().then((r) => { if (live) setRefs(r.filter((x) => x.store_id === code)) }).catch((e: unknown) => { if (live) setRefsErr(String(e)) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const out = (refs ?? []).filter((r) => {
      if (!needle) return true
      return `${r.product_name ?? ''} ${r.creator ?? ''} ${r.caption ?? ''} ${r.url ?? ''} ${r.id} VR-${r.ref_no}`.toLowerCase().includes(needle)
    })
    return out.sort((a, b) => b.ref_no - a.ref_no)
  }, [refs, q])
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const cur = Math.min(page, pages)
  const shown = list.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE)

  const pick = (r: VideoRef) => {
    const res = resolveAnalysis(r, store)
    setSelected(r)
    setAnalysis(res)
    const derived = deriveCriteria(res.analysis)
    setTexts(derived)
    setApproved(Object.fromEntries(Object.entries(derived).map(([k, v]) => [k, v !== ''])))
    setTitleText([`Từ ref VR-${r.ref_no}`, r.creator].filter(Boolean).join(' — '))
    setVideoType('social_structure')
    setProductId(r.product_id && (store.products ?? []).some((p) => (p.real_id ?? p.id) === r.product_id) ? r.product_id : '')
    setCreateErr('')
    setStep('review')
  }

  const create = async () => {
    if (!selected) return
    setCreating(true)
    setCreateErr('')
    try {
      const approvedCriteria: Record<string, string> = {}
      for (const { key } of REF_CRITERIA) if (approved[key] && texts[key]?.trim()) approvedCriteria[key] = texts[key].trim()
      const prod = productId ? (store.products ?? []).find((p) => (p.real_id ?? p.id) === productId) : undefined
      const payload: NewCreativeDraft = {
        titleText,
        videoType,
        productId: productId || null,
        replacement: prod ? { id: prod.real_id ?? prod.id, name: prod.name, price: prod.price_sell_usd, reason: `Replacement product for ref VR-${selected.ref_no}.` } : null,
        ref: {
          id: selected.id, videoId: selected.video_id, refNo: selected.ref_no,
          label: `${selected.product_name ?? selected.creator ?? selected.id}${selected.url ? ` (${selected.url})` : ''}`,
          driveUrl: selected.drive_url, pathRel: selected.path_rel, creator: selected.creator,
        },
        analysis: analysis.analysis ?? null,
        approvedCriteria,
        criteriaSource: analysis.source === 'video_refs' ? 'video_refs.extra.analysis' : analysis.source === 'creative' ? `creative ${analysis.creativeId}` : 'none — no analysis in DB yet',
      }
      const fresh = await createCreativeDraft(store.id, payload)
      await onCreated(fresh)
    } catch (e: unknown) {
      setCreateErr(e instanceof Error ? e.message : String(e))
    } finally {
      setCreating(false)
    }
  }

  const stepLabel = step === 'pick' ? 'Step 1 of 3 — Select reference' : step === 'review' ? 'Step 2 of 3 — Reference breakdown' : 'Step 3 of 3 — Approve criteria'
  const refSrc = selected ? refPreviewSrc(selected) : undefined

  return (
    <div className="cc-pop">
      <Modal title={`Create creative · ${store.name}`} onClose={onClose} wide>
        <p className="note" style={{ marginTop: 0 }}>{stepLabel} · {store.name}</p>

        {step === 'pick' && (
          <>
            {refsErr ? <div className="card"><p><b>Cannot read the video_refs table.</b> {refsErr}</p></div>
              : refs === null ? <p className="note">Loading…</p> : (
              <>
                <input className="search" type="search" placeholder="Search VR no., product, creator, caption…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} style={{ minWidth: 240, width: '100%' }} />
                <p className="note">{list.length} reference videos for this store (newest first). A reference missing here must be registered in the video_refs table first — see the Video reference tab.</p>
                {list.length === 0 ? <p className="note">No reference video matches.</p> : (
                  <div className="ver-list">
                    {shown.map((r) => {
                      const src = refPreviewSrc(r)
                      return (
                        <div key={r.id} className="ver-row">
                          <div className="ver-thumb">{src ? <Thumb list={[src]} /> : <span className="note">No file</span>}</div>
                          <div className="ver-main">
                            <div><b>VR-{r.ref_no}</b> · {r.creator ?? '—'}{r.duration_s ? <span className="note"> · {r.duration_s}s</span> : null}</div>
                            <div className="note">{r.product_name ?? '—'}</div>
                            <div className="note">{n(r.views)} views · {n(r.likes)} likes · {n(r.orders)} orders</div>
                            <div>{r.drive_url ? <a href={r.drive_url} target="_blank" rel="noreferrer">Open on Drive</a> : <span className="note">No Drive file</span>}</div>
                          </div>
                          <div className="ver-status"><button type="button" className="btn pri" onClick={() => pick(r)}>Select</button></div>
                        </div>
                      )
                    })}
                  </div>
                )}
                {pages > 1 && (
                  <div className="bar" style={{ justifyContent: 'center', margin: '10px 0 0' }}>
                    <button className="btn" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>‹ Prev</button>
                    <span className="note">Page {cur}/{pages} · {(cur - 1) * PAGE_SIZE + 1}–{Math.min(cur * PAGE_SIZE, list.length)} / {list.length}</span>
                    <button className="btn" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>Next ›</button>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {step === 'review' && selected && (
          <>
            <h3 style={{ margin: '4px 0' }}>VR-{selected.ref_no} · {selected.creator ?? selected.product_name ?? selected.id}</h3>
            {selected.drive_file_id
              ? <iframe title="Reference video" src={drivePreviewUrl(selected.drive_file_id)} style={{ width: '100%', aspectRatio: '9 / 16', maxHeight: '55vh', border: 0, background: '#111' }} allow="autoplay; encrypted-media" allowFullScreen />
              : refSrc ? <Media src={refSrc} />
              : <p className="note">No video file on Drive for this reference (Gate 0: save to Drive before generating).</p>}
            <p className="note">
              {selected.drive_file_id && <>· <a href={driveFileUrl(selected.drive_file_id)} target="_blank" rel="noreferrer">Open on Drive</a></>}
              {selected.url && <> · <a href={selected.url} target="_blank" rel="noreferrer">Original link</a></>}
            </p>
            <h3 style={{ margin: '12px 0 4px' }}>Breakdown — 10 criteria</h3>
            <RefCriteria analysis={analysis.analysis} showMissing />
            {analysis.source === 'creative' && <p className="note">Analysis from creative {analysis.creativeId} — not yet written into the refs table (video_refs UPDATE is blocked, waiting for Amin's SQL).</p>}
            {analysis.source === 'none' && <p className="note">No analysis in the database for this reference yet — all 10 criteria show “chưa có dữ liệu”. You can still continue and type the criteria yourself in the next step.</p>}
            <div className="rowact">
              <button className="btn pri" onClick={() => setStep('criteria')}>Bắt đầu gen →</button>
              <button className="btn" onClick={() => setStep('pick')}>← Change reference</button>
              <button className="btn" onClick={onClose}>Cancel</button>
            </div>
          </>
        )}

        {step === 'criteria' && selected && (
          <>
            <p className="note">Approve the criteria below — they are derived from the reference analysis. Tick a criterion to include it; edit the text if needed. Nothing is generated yet: confirming creates a Draft with status “Đang chờ gen”, and the real video is generated by the agent afterwards.</p>
            <div className="grid2">
              <Field label="Title"><input value={titleText} onChange={(e) => setTitleText(e.target.value)} placeholder={`Từ ref VR-${selected.ref_no}`} /></Field>
              <Field label="Video type">
                <select value={videoType} onChange={(e) => setVideoType(e.target.value as 'sales_video' | 'social_structure')}>
                  <option value="social_structure">Social structure (traffic test, no purchase CTA)</option>
                  <option value="sales_video">Sales video</option>
                </select>
              </Field>
            </div>
            <Field label="Replacement product (optional)">
              <select value={productId} onChange={(e) => setProductId(e.target.value)}>
                <option value="">— Pick later at generation —</option>
                {(store.products ?? []).map((p) => (
                  <option key={p.real_id ?? p.id} value={p.real_id ?? p.id}>{p.real_id ?? p.id} · {p.name} · ${p.price_sell_usd}</option>
                ))}
              </select>
            </Field>
            <h3 style={{ margin: '12px 0 4px' }}>Criteria to approve</h3>
            <div className="ver-list">
              {REF_CRITERIA.map(({ key, label }) => {
                const val = analysis.analysis?.[key]
                const has = val != null && val !== ''
                const text = key === 'duration_s' && typeof val === 'number' ? `${val}s` : has ? String(val) : null
                return (
                  <div key={key} className="ver-row">
                    <div className="ver-main">
                      <div><b>{label}</b> <span className="note">· from analysis: {text ?? 'chưa có dữ liệu'}</span></div>
                      <textarea rows={2} value={texts[key] ?? ''} onChange={(e) => setTexts((cur) => ({ ...cur, [key]: e.target.value }))} placeholder={has ? '' : 'No data yet — type the criterion here'} />
                    </div>
                    <div className="ver-status">
                      <label className="note"><input type="checkbox" checked={!!approved[key]} onChange={(e) => setApproved((cur) => ({ ...cur, [key]: e.target.checked }))} /> Approve</label>
                    </div>
                  </div>
                )
              })}
            </div>
            {createErr && <div className="card"><p><b>Could not create the Draft.</b> {createErr}</p><p className="note">Nothing was created. If this mentions RLS / 42501 / 403, the publishable key has no INSERT policy on the creatives table yet — Amin needs to add it (same pattern as the video_refs web_insert policy), then retry.</p></div>}
            <div className="rowact">
              <button className="btn pri" disabled={creating} onClick={() => void create()}>{creating ? 'Creating…' : 'OK — Create Draft'}</button>
              <button className="btn" disabled={creating} onClick={() => setStep('review')}>← Back</button>
              <button className="btn" disabled={creating} onClick={onClose}>Cancel</button>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
