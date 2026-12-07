import { useCallback, useEffect, useState } from 'react'
import { sbGet } from '../data/sb'

/** Trang Agent (KAN-149): giao việc cho agent, xem hàng đợi, duyệt/hủy. Web chỉ ghi vào Supabase agent_jobs; bên nhận (Claude Code hoặc người chuyển tay cho Muse/ChatGPT) đọc hàng đợi và cập nhật kết quả. */
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const H = { apikey: KEY_ ?? '', Authorization: `Bearer ${KEY_ ?? ''}`, 'Content-Type': 'application/json' }

interface Agent { agent_id: string; label: string; runner: string; health: string; allowed_risk: string[] }
interface Job { job_id: string; task_key: string; owner_agent: string; title: string; input: { prompt?: string }; risk: string; status: string; result_summary: string | null; result_ref: string | null; error_detail: string | null; created_at: string; updated_at: string; approval_expires_at: string | null }

const ST: Record<string, string> = { queued: 'Chờ nhận', running: 'Đang chạy', waiting_approval: 'Chờ duyệt', done: 'Xong', failed: 'Lỗi', timeout: 'Hết hạn', cancelled: 'Đã hủy' }
const RISK: Record<string, string> = { read: 'Chỉ đọc', write: 'Ghi file/dữ liệu', external: 'Ra ngoài (cần duyệt)' }
const RUNNER: Record<string, string> = { claude_code: 'Claude Code tự nhận', manual: 'Chuyển tay', telegram: 'Telegram' }
const fmt = (s: string) => new Date(s).toLocaleString('vi-VN', { hour12: false, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

const pickupPrompt = (id: string) => `Bạn là ${id}. Đọc Working/AGENTS.md trước. Rồi dùng Supabase connector (project ecom-hub, fugurxqoawaatdlelema) chạy:
select * from public.claim_agent_job('${id}');
- Không có dòng nào: trả lời "Không có việc chờ".
- Có dòng: làm đúng việc trong cột title và input->>'prompt' (không đọc/nhập mật khẩu, token, cookie; không chi tiền, không đăng, không liên hệ nhà cung cấp). Xong chạy:
select public.complete_agent_job('<job_id>', '${id}', 'done', '<tóm tắt kết quả ngắn>', '<đường dẫn file kết quả nếu có>');
Lỗi/không làm được thì dùng 'failed' và ghi lý do. Ghi log_work theo luật 14.`
const copy = (t: string) => { void navigator.clipboard.writeText(t).then(() => alert('Đã copy lệnh. Dán vào chat của agent đó.')) }

export function Agents() {
  const [agents, setAgents] = useState<Agent[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [err, setErr] = useState('')
  const [f, setF] = useState({ agent: 'claude', task: '', title: '', prompt: '', risk: 'read' })
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    Promise.all([sbGet<Agent>('agent_registry?select=agent_id,label,runner,health,allowed_risk&order=agent_id'), sbGet<Job>('agent_jobs?select=*&order=created_at.desc&limit=100')])
      .then(([a, j]) => { setAgents(a); setJobs(j); setErr('') }).catch((e) => setErr(String((e as Error).message ?? e)))
  }, [])
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t) }, [load])

  const ag = agents.find((a) => a.agent_id === f.agent)
  const create = async () => {
    if (!f.task.trim() || !f.title.trim()) { alert('Cần mã task (vd KAN-149) và tiêu đề việc.'); return }
    setBusy(true)
    try {
      const r = await fetch(`${URL_}/rest/v1/agent_jobs`, { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ task_key: f.task.trim().toUpperCase(), owner_agent: f.agent, title: f.title.trim(), risk: f.risk, input: { prompt: f.prompt.trim() } }) })
      if (!r.ok) throw new Error((await r.text()).slice(0, 200))
      setF({ ...f, title: '', prompt: '' }); load()
    } catch (e) { alert(`Chưa giao được việc: ${(e as Error).message}`) } finally { setBusy(false) }
  }
  const rpc = async (fn: 'approve_agent_job' | 'cancel_agent_job', id: string) => {
    const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify({ p_job_id: id }) })
    if (!r.ok) alert((await r.text()).slice(0, 200)); load()
  }

  return (
    <div className="stack">
      <div className="db-top"><div><h1>Agent</h1><p className="note">Giao việc cho agent và theo dõi. Trang này chỉ ghi lại việc giao; Claude Code tự nhận việc, Muse/ChatGPT cần người chuyển tay (xem cột “Cách nhận”).</p></div></div>
      {err ? <p className="note" style={{ color: 'var(--bad)' }}>Lỗi tải: {err}</p> : null}

      <section className="card">
        <h3>Giao việc mới</h3>
        <div className="vl-dgrid">
          <label>Agent<select value={f.agent} onChange={(e) => setF({ ...f, agent: e.target.value, risk: 'read' })}>{agents.map((a) => <option key={a.agent_id} value={a.agent_id}>{a.label} · {RUNNER[a.runner] ?? a.runner}</option>)}</select></label>
          <label>Mã task<input value={f.task} placeholder="KAN-149" onChange={(e) => setF({ ...f, task: e.target.value })} /></label>
          <label>Mức rủi ro<select value={f.risk} onChange={(e) => setF({ ...f, risk: e.target.value })}>{(ag?.allowed_risk ?? ['read']).concat(f.risk === 'external' && !(ag?.allowed_risk ?? []).includes('external') ? [] : []).map((r) => <option key={r} value={r}>{RISK[r]}</option>)}</select></label>
          <label className="wide">Tiêu đề việc<input style={{ width: '100%' }} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label className="wide">Chi tiết / yêu cầu<textarea rows={4} style={{ width: '100%' }} value={f.prompt} onChange={(e) => setF({ ...f, prompt: e.target.value })} /></label>
        </div>
        <div className="bar"><span className="note">Không dán mật khẩu, token, cookie. Việc “ra ngoài” sẽ chờ bạn duyệt (24 giờ).</span><span className="sp" /><button className="btn pri" disabled={busy} onClick={() => void create()}>Giao việc</button></div>
      </section>

      <section className="card">
        <h3>Cho agent nhận việc</h3>
        <p className="note">Agent không tự biết có việc mới. Với Muse/ChatGPT: bấm copy rồi dán vào chat của đúng agent; agent sẽ nhận việc từ hàng đợi và ghi kết quả về đây. Claude Code: nói “nhận việc” trong session.</p>
        <div className="bar">{agents.filter((a) => a.runner !== 'claude_code').map((a) => <button key={a.agent_id} className="btn" onClick={() => copy(pickupPrompt(a.agent_id))}>Copy lệnh · {a.label}</button>)}</div>
      </section>

      <section>
        <h3>Hàng đợi · {jobs.length} job gần nhất <button className="link" onClick={load}>Tải lại</button></h3>
        {jobs.length === 0 ? <p className="note">Chưa có việc nào.</p> : (
          <div className="cv-wrap"><table className="cv-tbl">
            <thead><tr><th>Trạng thái</th><th>Task</th><th>Agent</th><th>Việc</th><th>Rủi ro</th><th>Kết quả</th><th>Cập nhật</th><th></th></tr></thead>
            <tbody>{jobs.map((j) => {
              const a = agents.find((x) => x.agent_id === j.owner_agent)
              return (
                <tr key={j.job_id}>
                  <td><b>{ST[j.status] ?? j.status}</b></td>
                  <td>{j.task_key}</td>
                  <td>{a?.label ?? j.owner_agent}<div className="note">{RUNNER[a?.runner ?? ''] ?? ''}</div></td>
                  <td><b>{j.title}</b>{j.input?.prompt ? <div className="note" style={{ whiteSpace: 'pre-wrap' }}>{j.input.prompt}</div> : null}</td>
                  <td>{RISK[j.risk] ?? j.risk}</td>
                  <td>{j.result_summary ?? j.error_detail ?? <span className="note">—</span>}{j.result_ref ? <div className="note">{j.result_ref}</div> : null}</td>
                  <td className="note">{fmt(j.updated_at)}</td>
                  <td>{j.status === 'waiting_approval' ? <button className="btn pri" onClick={() => void rpc('approve_agent_job', j.job_id)}>Duyệt</button> : null}{j.status === 'queued' || j.status === 'waiting_approval' ? <button className="link bad" onClick={() => void rpc('cancel_agent_job', j.job_id)}>Hủy</button> : null}</td>
                </tr>
              )
            })}</tbody>
          </table></div>
        )}
      </section>
    </div>
  )
}
