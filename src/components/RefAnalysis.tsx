import type { RefAnalysis } from '../data/types'

/** 10 tiêu chí phân tích ref (Andrew 07/12/2026): nhạc, chữ, cảnh, hình ảnh, thời lượng, cấu trúc/nhịp, hook, CTA, nhân vật, tone. */
export const REF_CRITERIA: Array<{ key: keyof RefAnalysis; label: string }> = [
  { key: 'music', label: 'Nhạc' },
  { key: 'text_lines', label: 'Chữ' },
  { key: 'scene', label: 'Cảnh' },
  { key: 'imagery', label: 'Hình ảnh' },
  { key: 'duration_s', label: 'Thời lượng' },
  { key: 'structure_beats', label: 'Cấu trúc / nhịp' },
  { key: 'hook', label: 'Hook' },
  { key: 'cta', label: 'CTA' },
  { key: 'people', label: 'Nhân vật' },
  { key: 'tone_mood', label: 'Tone' },
]

/** Danh sách tiêu chí cô đọng: mỗi tiêu chí 1–2 dòng. Ref chưa phân tích thì hiện "chưa phân tích", không bịa.
 * showMissing: hiện đủ 10 dòng, tiêu chí nào chưa có dữ liệu thì ghi "chưa có dữ liệu" (dùng cho nội dung từng video). */
export function RefCriteria({ analysis, showMissing }: { analysis?: RefAnalysis | null; showMissing?: boolean }) {
  const has = analysis && REF_CRITERIA.some((c) => {
    const val = analysis[c.key]
    return val != null && val !== ''
  })
  if (!has && !showMissing) return <p className="note">Chưa phân tích</p>
  return (
    <dl className="ref-criteria">
      {REF_CRITERIA.map(({ key, label }) => {
        const val = analysis?.[key]
        if ((val == null || val === '') && !showMissing) return null
        const text = val == null || val === '' ? null : key === 'duration_s' ? `${val}s` : String(val)
        return <div key={key}><dt>{label}</dt><dd>{text ?? <span className="note">chưa có dữ liệu</span>}</dd></div>
      })}
    </dl>
  )
}
