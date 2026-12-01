import { useEffect, useState } from 'react'
import type { Store } from '../data/types'
import { Modal } from './Modal'
import { Field } from './ui'

/** Form "Yêu cầu creative mới": task, doc, video ref, sản phẩm, store, video gốc. Ghi vào Drive (dev/local); Claude đọc rồi làm, form không tự gen. */
interface Req { id: string; task: string; doc: string; ref: string; product: string; store: string; flow: string; note: string; video: string | null; status: string; created_at: string }

export function CreativeRequestForm({ store, onClose }: { store: Store; onClose: () => void }) {
  const [task, setTask] = useState('')
  const [doc, setDoc] = useState('')
  const [ref, setRef] = useState('')
  const [product, setProduct] = useState('')
  const [flow, setFlow] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [list, setList] = useState<Req[]>([])
  const load = () => fetch('/creative-request').then((r) => r.json()).then((j) => setList((j.requests as Req[]).filter((x) => x.store === store.name))).catch(() => setList([]))
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    setErr(''); setBusy(true)
    try {
      const r = await fetch('/creative-request', { method: 'POST', body: JSON.stringify({ task, doc, ref, product, store: store.name, flow, note }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Lỗi')
      if (file) {
        const v = await fetch(`/creative-request/video?id=${j.id}&name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file })
        if (!v.ok) throw new Error('Đã lưu yêu cầu ' + j.id + ' nhưng tải video lỗi: ' + ((await v.json()).error || v.status))
      }
      setTask(''); setDoc(''); setRef(''); setProduct(''); setFlow(''); setNote(''); setFile(null)
      await load()
    } catch (e) { setErr(String((e as Error).message ?? e)) } finally { setBusy(false) }
  }
  const okTask = /^(KAN|GA|GEN)-\d+$/.test(task.trim())
  return (
    <Modal title={`Yêu cầu creative mới · ${store.name}`} onClose={onClose}>
      <div className="stack">
        <p className="note">Form chỉ ghi yêu cầu vào Drive (dashboard-data/creative-requests). Không gen, không đăng. Claude đọc rồi làm theo skill gen video.</p>
        <Field label="Task (vd KAN-151)"><input value={task} placeholder="KAN-151" onChange={(e) => setTask(e.target.value)} /></Field>
        <Field label="Tài liệu hướng dẫn (link Drive/Docs)"><input value={doc} placeholder="https://drive.google.com/…" onChange={(e) => setDoc(e.target.value)} /></Field>
        <Field label="Video ref nguồn (link TikTok…)"><input value={ref} placeholder="https://www.tiktok.com/@…/video/…" onChange={(e) => setRef(e.target.value)} /></Field>
        <Field label="Tên sản phẩm"><input value={product} placeholder="vd H. AS063 love double-layer name" onChange={(e) => setProduct(e.target.value)} /></Field>
        <Field label="Store"><input value={store.name} disabled /></Field>
        <Field label="Flow (tuỳ chọn)"><select value={flow} onChange={(e) => setFlow(e.target.value)}><option value="">Claude chọn</option><option>Flow 1</option><option>Flow 2</option><option>Flow 3</option></select></Field>
        <Field label="Video gốc (mp4/mov/webm, tuỳ chọn)"><input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
        <Field label="Ghi chú"><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {err && <p className="note" style={{ color: 'var(--bad, #c0392b)' }}>{err}</p>}
        <div className="rowact"><button className="btn pri" disabled={busy || !okTask || !product.trim()} onClick={submit}>{busy ? 'Đang lưu…' : 'Gửi yêu cầu'}</button><button className="btn" onClick={onClose}>Đóng</button></div>
        <h3>Đã gửi cho {store.name} ({list.length})</h3>
        {list.length === 0 ? <p className="note">Chưa có.</p> : (
          <ul className="sp-list">{list.map((x) => <li key={x.id}><b>{x.id}</b> · {x.task} · {x.product} · {x.status}{x.video ? ' · có video gốc' : ' · chưa có video gốc'}</li>)}</ul>
        )}
      </div>
    </Modal>
  )
}
