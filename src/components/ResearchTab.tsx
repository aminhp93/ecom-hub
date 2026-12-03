import { useState } from 'react'
import type { Store } from '../data/types'
import { useSb } from '../data/sb'
import type { Research } from '../data/research'
import { Pill } from './ui'
import { CriteriaTables } from './CriteriaTables'
import { StatusSummary } from './StatusSummary'

const TONE = { 'nguồn': 'ok', 'suy luận': 'warn', 'chưa có': 'bad' } as const

// Tab "Nghiên cứu" (KAN-115 Bước 0, 0A): chân dung khách + tiêu chí video của store, dùng để đánh giá creative.
export function ResearchTab({ store }: { store: Store }) {
  const [sub, setSub] = useState<'status' | 'persona' | 'criteria'>('status')
  // store_research khóa theo mã store (AQ/HB/WW); web dùng id cũ (aquanest...) = stores.legacy_id.
  const st = useSb<{ id: string }>(`stores?select=id&legacy_id=eq.${store.id}`)
  const code = st.data[0]?.id ?? '__none__'
  const sr = useSb<{ section: string; content: unknown }>(`store_research?select=section,content&store_id=eq.${code}`)
  const r = sr.data.length ? (Object.fromEntries(sr.data.map((x) => [x.section, x.content])) as unknown as Research) : undefined
  const none = <p className="note">Store này chưa có hồ sơ nghiên cứu.</p>
  const rows = (items: NonNullable<typeof r>['persona']['who']) => (
    <ul className="dc-rules">{items.map((f) => (
      <li key={f.t}>{f.t} <Pill tone={TONE[f.level]}>{f.level}</Pill> <span className="note">({f.src})</span></li>
    ))}</ul>
  )
  return (
    <>
      <div className="tabs" role="tablist" aria-label="Nghiên cứu & insight">
        {([['status', 'Hiện trạng'], ['persona', 'Chân dung khách hàng'], ['criteria', 'Tiêu chí video của store']] as const).map(([k, l]) => (
          <button key={k} className="tab" role="tab" aria-selected={sub === k} onClick={() => setSub(k)}>{l}</button>
        ))}
      </div>
      {sub === 'status' && <StatusSummary store={store} />}
      {sub === 'persona' && (!r ? none : <div className="card stack">
        <h2>Chân dung khách hàng</h2>
        <p className="note">Chỉ ghi điều có nguồn. "Suy luận" = rút từ angle và creative, chưa kiểm bằng dữ liệu khách thật. Store chưa bán nên chưa có số liệu khách.</p>
        <div className="dc-two">
          <div><p className="db-sec">Ai</p>{rows(r.persona.who)}</div>
          <div><p className="db-sec">Vấn đề họ gặp</p>{rows(r.persona.pains)}</div>
          <div><p className="db-sec">Mua và giá</p>{rows(r.persona.buy)}</div>
          <div><p className="db-sec">Chưa biết</p><ul className="dc-rules">{r.persona.unknown.map((x) => <li key={x}>{x}</li>)}</ul></div>
        </div>
      </div>)}

      {sub === 'criteria' && (!r ? none : <>
      <div className="card stack">
        <h2>Tiêu chí video của store</h2>
        <p className="banner">Sản phẩm đúng hình (Product Truth): {r.truth}</p>
        <div className="scroll">
          <table className="rt">
            <thead><tr><th>Video cần có</th><th>Gắn với tiêu chí</th><th>Ghi chú</th></tr></thead>
            <tbody>
              {r.must.map((m) => (
                <tr key={m.c}>
                  <td data-label="Video cần có">{m.c}</td>
                  <td data-label="Gắn với"><b>{m.map}</b></td>
                  <td data-label="Ghi chú" className="note">{m.note ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="dc-two">
          <div><p className="db-sec">Không được nói, không hiển thị</p><ul className="dc-rules">{r.forbid.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div>
            <p className="db-sec">Định dạng</p><p className="note">{r.format}</p>
            <p className="db-sec">Quyền asset</p><p className="note">{r.rights}</p>
            <p className="db-sec">Đối thủ đã ghi nhận</p><ul className="dc-rules">{r.competitors.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </div>
        <p className="note">Bảng 0B (đánh giá từng video ads đối thủ) chưa dựng: KAN-116.</p>
      </div>

      <details className="card stack">
        <summary><b>Thang chấm video (dùng cho mọi store)</b> <span className="note">bấm để mở</span></summary>
        <CriteriaTables />
      </details>
      </>)}
    </>
  )
}
