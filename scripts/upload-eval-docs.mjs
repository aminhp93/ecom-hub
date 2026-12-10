// Nạp nội dung đánh giá (MD + HTML) từ thư mục Working trên Drive vào Supabase để web xem trực tiếp.
// Chạy 1 lần:  SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<service key> WORKING_DIR="/đường/dẫn/Working" node scripts/upload-eval-docs.mjs
// Không lưu key vào file. Bảng: eval_versions (md_content, html_content), niche_evaluations (md_content).
import fs from 'node:fs'
import path from 'node:path'
const { SUPABASE_URL: U, SUPABASE_SERVICE_ROLE_KEY: K, WORKING_DIR: W } = process.env
if (!U || !K || !W) { console.error('Thiếu SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / WORKING_DIR'); process.exit(1) }
const H = { apikey: K, Authorization: `Bearer ${K}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' }
const get = async (q) => (await fetch(`${U}/rest/v1/${q}`, { headers: H })).json()
const patch = async (t, id, body) => { const r = await fetch(`${U}/rest/v1/${t}?id=eq.${id}`, { method: 'PATCH', headers: H, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${t} ${id}: ${r.status} ${await r.text()}`) }
const read = (rel) => { const f = path.join(W, rel); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null }
let ok = 0, miss = []
for (const v of await get('eval_versions?select=id,md_path,html_path')) {
  const md = read(v.md_path), html = read(v.html_path)
  if (md == null && html == null) { miss.push(`eval_versions ${v.id}`); continue }
  await patch('eval_versions', v.id, { ...(md != null ? { md_content: md } : {}), ...(html != null ? { html_content: html } : {}) }); ok++
  if (md == null) miss.push(`eval_versions ${v.id} (thiếu .md)`); if (html == null) miss.push(`eval_versions ${v.id} (thiếu .html)`)
}
for (const n of await get('niche_evaluations?select=id,file_path')) {
  const md = n.file_path ? read(n.file_path) : null
  if (md == null) { miss.push(`niche_evaluations ${n.id}`); continue }
  await patch('niche_evaluations', n.id, { md_content: md }); ok++
}
console.log(`Đã nạp ${ok} dòng. Thiếu file:`, miss)
