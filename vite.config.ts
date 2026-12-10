import { execFile, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import os from 'node:os'
import { createHash } from 'node:crypto'
// Thư mục Working trên Drive (WORKING_ROOT), chỉ dùng cho plugin dev/preview. Không có thì rỗng (build/CI không cần). Bản chụp working-data/ đã bỏ (Amin 03/12/2026).
function workingRoot(): string {
  const r = process.env.WORKING_ROOT || loadEnv('development', import.meta.dirname, '')['WORKING_ROOT']
  if (r && fs.existsSync(r)) return r
  return ''
}
// Supabase REST cho các plugin dev (nguồn dữ liệu duy nhất, không ghi JSON lên Drive).
async function sbFetch(pathq: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<any> {
  const env = loadEnv('development', import.meta.dirname, '')
  const U = env['VITE_SUPABASE_URL'] ?? '', K = env['VITE_SUPABASE_PUBLISHABLE_KEY'] ?? ''
  if (!U || !K) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY')
  const r = await fetch(`${U}/rest/v1/${pathq}`, { method: init.method ?? 'GET', headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json', Prefer: init.prefer ?? 'return=representation' }, body: init.body === undefined ? undefined : JSON.stringify(init.body) })
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return r.status === 204 ? null : r.json().catch(() => null)
}
const KEY_FILE = path.join(os.homedir(), '.config', 'store-hub', '.env.local')
// Mỗi store một key cố định: biến ZERNIO_API_KEY_<ID_STORE_VIẾT_HOA> (vd ZERNIO_API_KEY_AQUANEST, ZERNIO_API_KEY_HEARTBOND, ZERNIO_API_KEY_WHISKERWALL).
// Không có key chung để dự phòng, tránh đăng nhầm sang store khác. Đọc từ KEY_FILE rồi tới .env.local của project, chỉ ở phía server.
function zernioKey(storeId: string): string {
  const name = 'ZERNIO_API_KEY_' + storeId.toUpperCase().replace(/[^A-Z0-9]/g, '_')
  try { const m = fs.readFileSync(KEY_FILE, 'utf8').match(new RegExp('^' + name + '=(.*)$', 'm')); if (m) return m[1].trim() } catch {}
  return loadEnv('development', import.meta.dirname, '')[name] ?? ''
}

// Đóng luồng đọc file khi trình duyệt huỷ/đóng kết nối (tua/dừng video) để không rò rỉ file mở (lỗi spawn EBADF, 25/11/2026).
function sendFile(stream: fs.ReadStream, res: import('http').ServerResponse) {
  const done = () => stream.destroy()
  res.on('close', done)
  stream.on('error', () => { done(); if (!res.writableEnded) res.end() })
  return stream.pipe(res)
}
// Dev/preview only: phục vụ video và ảnh từ thư mục "working" (cha của 1-dropship) tại /media/<đường dẫn tương đối>.
// Chỉ đọc, chỉ video/ảnh, chặn ../ để không lộ file khác. Bản deploy thật sẽ dùng storage (Supabase) thay thế.
const TYPES: Record<string, string> = {
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
}
function mediaPlugin(): Plugin {
  const root = workingRoot()
  if (!root) return { name: 'store-hub-noop' }
  const handler = (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    if (req.url?.startsWith('/drive-id/')) {
      // Dev only: đọc ID file Google Drive (xattr của Drive for desktop) để dựng link mở trên Drive.
      let r: string
      try { r = decodeURIComponent(req.url.slice('/drive-id/'.length).split('?')[0]) } catch { res.statusCode = 400; return res.end() }
      const f = path.resolve(root, r)
      res.setHeader('Content-Type', 'application/json')
      if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { res.statusCode = 404; return res.end('{}') }
      return execFile('xattr', ['-p', 'com.google.drivefs.item-id#S', f], (err, out) => {
        const id = err ? '' : out.trim()
        res.end(JSON.stringify(id ? { url: `https://drive.google.com/file/d/${id}/view` } : {}))
      })
    }
    if (req.url?.startsWith('/preview/')) {
      // Dev only: xem trước file trong web. Chỉ đọc, chặn ../. pdf/ảnh: trả thẳng; md/txt/csv: văn bản; xlsx: đọc bằng python3+openpyxl (tối đa 150 dòng x 26 cột mỗi sheet).
      let r: string
      try { r = decodeURIComponent(req.url.slice('/preview/'.length).split('?')[0]) } catch { res.statusCode = 400; return res.end() }
      const f = path.resolve(root, r)
      const ext = path.extname(f).toLowerCase()
      if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.statusCode = 404; return res.end('not found') }
      const bin: Record<string, string> = { '.pdf': 'application/pdf', ...TYPES }
      if (bin[ext]) { res.setHeader('Content-Type', bin[ext]); res.setHeader('Content-Disposition', 'inline'); return sendFile(fs.createReadStream(f), res) }
      if (ext === '.html') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return sendFile(fs.createReadStream(f), res) }
      if (['.md', '.txt', '.csv', '.json'].includes(ext)) { res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end(fs.readFileSync(f, 'utf-8').slice(0, 400000)) }
      if (ext === '.xlsx') {
        const py = `
import sys,json,openpyxl

f=sys.argv[1]
wv=openpyxl.load_workbook(f,data_only=True); wf=openpyxl.load_workbook(f)
out=[]
for ws in wv:
    fs_=wf[ws.title]; rows=[]
    for r in range(1,min(ws.max_row,150)+1):
        row=[]
        for c in range(1,min(ws.max_column,26)+1):
            v=ws.cell(r,c).value
            if v is None:
                fv=fs_.cell(r,c).value
                v=fv if isinstance(fv,str) and fv.startswith('=') else ''
            row.append(str(v))
        rows.append(row)
    out.append({'name':ws.title,'rows':rows,'totalRows':ws.max_row,'totalCols':ws.max_column})
print(json.dumps(out,ensure_ascii=False))`
        return execFile('python3', ['-c', py, f], { maxBuffer: 20 * 1024 * 1024 }, (err, stdout) => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          if (err) { res.statusCode = 500; return res.end(JSON.stringify({ error: String(err) })) }
          res.end(stdout)
        })
      }
      res.statusCode = 415
      return res.end('unsupported')
    }
    if (req.url?.startsWith('/mockup/')) {
      // Dev only: phục vụ mockup HTML của store từ stores/<store>/4-shopify/mockup/ (html/css/js/ảnh/font). Chỉ đọc, store theo whitelist, chặn ../.
      const m = /^\/mockup\/([a-z0-9-]+)(\/[^?]*)?/.exec(req.url)
      if (!m) { res.statusCode = 404; return res.end('not found') }
      let sub: string
      try { sub = decodeURIComponent(m[2] ?? '/') } catch { res.statusCode = 400; return res.end() }
      if (!m[2]) { res.statusCode = 302; res.setHeader('Location', `/mockup/${m[1]}/`); return res.end() }
      if (sub.endsWith('/')) sub += 'index.html'
      const base = path.resolve(root, '1-dropship/stores', m[1], '4-shopify/mockup')
      const f = path.resolve(base, '.' + sub)
      const mt: Record<string, string> = { ...TYPES, '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon' }
      const t = mt[path.extname(f).toLowerCase()]
      if (!f.startsWith(base + path.sep) || !t || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.statusCode = 404; return res.end('not found') }
      res.setHeader('Content-Type', t)
      return sendFile(fs.createReadStream(f), res)
    }
    if (req.url?.startsWith('/open-refs') && req.method === 'POST') {
      // Dev only: gom các file ref (video/ảnh) vào ~/Downloads/store-hub-refs/<tên>/ rồi mở thư mục đó trong Finder để kéo thả lên Higgsfield/Flow.
      let b = ''
      req.on('data', (c) => { b += c })
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json')
        try {
          const j = JSON.parse(b) as { name?: string; paths?: string[] }
          const name = (j.name ?? 'refs').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 60) || 'refs'
          const files = (j.paths ?? []).map((r) => path.resolve(root, r))
          if (!files.length || files.some((f) => !f.startsWith(root + path.sep) || !TYPES[path.extname(f).toLowerCase()] || !fs.existsSync(f) || !fs.statSync(f).isFile())) { res.statusCode = 400; return res.end('{"error":"file không hợp lệ"}') }
          const dest = path.join(process.env.HOME ?? '', 'Downloads', 'store-hub-refs', name)
          fs.mkdirSync(dest, { recursive: true })
          files.forEach((f, i) => fs.copyFileSync(f, path.join(dest, `${i + 1}-${path.basename(f)}`)))
          execFile('open', [dest], () => {})
          res.end(JSON.stringify({ ok: true, dest }))
        } catch { res.statusCode = 400; res.end('{"error":"bad request"}') }
      })
      return
    }
    if (req.url?.startsWith('/ls/')) {
      // Dev only (KAN-129/UI-CREATIVE): liệt kê file (đệ quy tối đa 2 cấp) trong một thư mục dưới Working. Chỉ đọc, chặn ../.
      let r: string
      try { r = decodeURIComponent(req.url.slice('/ls/'.length).split('?')[0]) } catch { res.statusCode = 400; return res.end() }
      const d = path.resolve(root, r)
      res.setHeader('Content-Type', 'application/json')
      if (!d.startsWith(root + path.sep) || !fs.existsSync(d) || !fs.statSync(d).isDirectory()) { res.statusCode = 404; return res.end('[]') }
      const out: { path: string; size: number }[] = []
      const walk = (dir: string, depth: number) => { for (const n of fs.readdirSync(dir)) { if (n.startsWith('.')) continue; const f = path.join(dir, n); const st = fs.statSync(f); if (st.isDirectory()) { if (depth < 2) walk(f, depth + 1) } else out.push({ path: path.relative(root, f), size: st.size }) } }
      walk(d, 1)
      return res.end(JSON.stringify(out))
    }
    if (!req.url?.startsWith('/media/')) return next()
    let rel: string
    try { rel = decodeURIComponent(req.url.slice('/media/'.length).split('?')[0]) } catch { res.statusCode = 400; return res.end() }
    const file = path.resolve(root, rel)
    const type = TYPES[path.extname(file).toLowerCase()]
    if (!file.startsWith(root + path.sep) || !type || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.statusCode = 404
      return res.end('not found')
    }
    const size = fs.statSync(file).size
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '')
    res.setHeader('Content-Type', type)
    res.setHeader('Accept-Ranges', 'bytes')
    if (/[?&]download=1/.test(req.url ?? '')) res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(file))}`)
    if (range && (range[1] || range[2])) {
      const start = range[1] ? parseInt(range[1], 10) : Math.max(0, size - parseInt(range[2], 10))
      const end = range[1] && range[2] ? Math.min(parseInt(range[2], 10), size - 1) : size - 1
      if (start > end || start >= size) { res.statusCode = 416; return res.end() }
      res.statusCode = 206
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
      res.setHeader('Content-Length', end - start + 1)
      sendFile(fs.createReadStream(file, { start, end }), res)
    } else {
      res.setHeader('Content-Length', size)
      sendFile(fs.createReadStream(file), res)
    }
  }
  return {
    name: 'store-hub-media',
    configureServer(s) { s.middlewares.use(handler) },
    configurePreviewServer(s) { s.middlewares.use(handler) },
  }
}

// Dev/preview only: cầu nối tới Zernio (zernio.com/api/v1). Key đọc từ .env.local ở phía server, không đưa vào code trình duyệt.
// GET /zernio/accounts: danh sách kênh đã nối. POST /zernio/publish: upload video lên Zernio rồi tạo bài nháp hoặc hẹn giờ (mode now = đăng ngay, chỉ khi người dùng bấm nút Đăng ngay).
function zernioPlugin(): Plugin {
  const root = workingRoot()
  if (!root) return { name: 'store-hub-noop' }
  const API = 'https://zernio.com/api/v1'
  const json = (res: import('node:http').ServerResponse, code: number, body: unknown) => {
    res.statusCode = code
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(body))
  }
  const call = async (key: string, p: string, init: RequestInit = {}) => {
    const r = await fetch(API + p, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } })
    const text = await r.text()
    let data: unknown = text
    try { data = JSON.parse(text) } catch { /* giữ nguyên text */ }
    return { ok: r.ok, status: r.status, data }
  }
  const readBody = (req: import('node:http').IncomingMessage) => new Promise<string>((resolve) => {
    let b = ''
    req.on('data', (c) => { b += c })
    req.on('end', () => resolve(b))
  })
  const handler = async (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    const url = req.url?.split('?')[0]
    if (url !== '/zernio/accounts' && url !== '/zernio/publish' && url !== '/zernio/posts') return next()
    try {
      const qs = new URLSearchParams(req.url?.split('?')[1] ?? '')
      if (url === '/zernio/accounts' && req.method === 'GET') {
        const sid = qs.get('store') ?? ''
        const k = sid ? zernioKey(sid) : ''
        if (!k) return json(res, 500, { error: `Thiếu key Zernio của store "${sid}": đặt ZERNIO_API_KEY_${sid.toUpperCase().replace(/[^A-Z0-9]/g, '_')} trong .env.local` })
        const r = await call(k, '/accounts')
        return json(res, r.status, r.data)
      }
      // GET /zernio/posts?store=<id>&status=&limit=: chuyển nguyên danh sách bài của Zernio để web đồng bộ trạng thái (chỉ đọc).
      if (url === '/zernio/posts' && req.method === 'GET') {
        const sid = qs.get('store') ?? ''
        const k = sid ? zernioKey(sid) : ''
        if (!k) return json(res, 500, { error: `Thiếu key Zernio của store "${sid}"` })
        qs.delete('store')
        const q = qs.toString()
        const r = await call(k, '/posts' + (q ? '?' + q : ''))
        return json(res, r.status, r.data)
      }
      if (url === '/zernio/publish' && req.method === 'POST') {
        const b = JSON.parse(await readBody(req)) as { storeId?: string; mediaPath?: string | string[]; mediaDrive?: string[]; caption: string; platform: string; accountId: string; mode: 'draft' | 'schedule' | 'now'; scheduledFor?: string; timezone?: string; title?: string }
        const k = b.storeId ? zernioKey(b.storeId) : ''
        if (!k) return json(res, 500, { error: `Thiếu key Zernio của store "${b.storeId ?? ''}"` })
        if (!['draft', 'schedule', 'now'].includes(b.mode)) return json(res, 400, { error: 'mode phải là draft, schedule hoặc now' })
        if (b.mode === 'schedule' && !b.scheduledFor) return json(res, 400, { error: 'Thiếu giờ hẹn' })
        // mediaPath có thể là một đường dẫn hoặc danh sách (bài social copy từ video.media): xử lý từng file, giữ thứ tự
        const paths = (Array.isArray(b.mediaPath) ? b.mediaPath : b.mediaPath ? [b.mediaPath] : []).filter((x): x is string => typeof x === 'string' && !!x)
        let mediaItems: { type: string; url: string }[] | undefined
        for (const [pi, mp] of paths.entries()) {
          if (!/^https?:/.test(mp)) {
            const file = path.resolve(root, mp)
            const type = TYPES[path.extname(file).toLowerCase()]
            // File chưa đồng bộ về máy nhưng đã có link Drive công khai (Anyone with the link): đưa link cho Zernio tự tải
            const dl = b.mediaDrive?.[pi]
            if (type && !fs.existsSync(file) && dl && /^https:\/\/drive\.google\.com\/file\/d\//.test(dl)) { ;(mediaItems ??= []).push({ type: type.startsWith('video') ? 'video' : 'image', url: dl.replace(/\/(preview|edit)(\?.*)?$/, '/view') }); continue }
            if (!file.startsWith(root + path.sep) || !type || !fs.existsSync(file)) return json(res, 404, { error: 'Không thấy file video trên máy này (Drive for desktop chưa đồng bộ về, hoặc file chỉ có trên Drive cloud). Cách xử lý: mở Drive for desktop và đồng bộ/tải thư mục chứa file về máy rồi đăng lại; hoặc tự đặt file đó "Anyone with the link" trên Drive (Amin quyết, đây là chia sẻ công khai).', file: mp })
            const buf = fs.readFileSync(file)
            const pre = await call(k, '/media/presign', { method: 'POST', body: JSON.stringify({ filename: path.basename(file), contentType: type, size: buf.length }) })
            const pd = pre.data as { uploadUrl?: string; publicUrl?: string }
            if (!pre.ok || !pd.uploadUrl || !pd.publicUrl) return json(res, pre.status || 502, { step: 'presign', detail: pre.data })
            const up = await fetch(pd.uploadUrl, { method: 'PUT', headers: { 'Content-Type': type }, body: buf })
            if (!up.ok) return json(res, 502, { step: 'upload', detail: `PUT ${up.status}` })
            ;(mediaItems ??= []).push({ type: type.startsWith('video') ? 'video' : 'image', url: pd.publicUrl })
          } else {
            ;(mediaItems ??= []).push({ type: /\.(png|jpe?g|gif|webp)$/i.test(mp) ? 'image' : 'video', url: mp })
          }
        }
        const body: Record<string, unknown> = {
          content: b.caption,
          ...(b.title ? { title: b.title } : {}),
          ...(mediaItems ? { mediaItems } : {}),
          platforms: [{ platform: b.platform, accountId: b.accountId }],
          ...(b.mode === 'schedule' ? { scheduledFor: b.scheduledFor, timezone: b.timezone ?? 'Asia/Ho_Chi_Minh' } : b.mode === 'now' ? { publishNow: true } : { isDraft: true }),
        }
        const r = await call(k, '/posts', { method: 'POST', body: JSON.stringify(body), headers: { 'Idempotency-Key': crypto.randomUUID() } })
        return json(res, r.status, r.data)
      }
      return json(res, 405, { error: 'method not allowed' })
    } catch (e) {
      return json(res, 500, { error: String(e) })
    }
  }
  return {
    name: 'store-hub-zernio',
    configureServer(s) { s.middlewares.use(handler) },
    configurePreviewServer(s) { s.middlewares.use(handler) },
  }
}


// Dev/preview only: cầu nối đọc trạng thái task từ Jira (REST API v3). Thông tin đăng nhập đọc từ .env.local ở phía server
// (JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN), không đưa vào trình duyệt. Chỉ đọc, không ghi lên Jira.

// ADF (mô tả Jira) -> các mục theo tiêu đề: Input/Output là danh sách link, Progress/Next/Blocker/Mục tiêu là chữ.
type Adf = { type?: string; text?: string; content?: Adf[]; marks?: { type: string; attrs?: { href?: string } }[]; attrs?: { url?: string; level?: number } }
function adfLines(n: Adf, out: { text: string; links: { label: string; url: string }[]; head?: string }[]) {
  const plain = (x: Adf): string => (x.text ?? '') + (x.content ?? []).map(plain).join('')
  const links = (x: Adf, acc: { label: string; url: string }[]) => {
    const href = x.marks?.find((m) => m.type === 'link')?.attrs?.href
    if (href) acc.push({ label: x.text ?? href, url: href })
    if (x.type === 'inlineCard' && x.attrs?.url) acc.push({ label: x.attrs.url, url: x.attrs.url })
    ;(x.content ?? []).forEach((c) => links(c, acc))
  }
  for (const c of n.content ?? []) {
    if (c.type === 'heading') out.push({ text: plain(c), links: [], head: plain(c) })
    else if (c.type === 'bulletList' || c.type === 'orderedList') for (const li of c.content ?? []) { const l: { label: string; url: string }[] = []; links(li, l); out.push({ text: plain(li), links: l }) }
    else { const l: { label: string; url: string }[] = []; links(c, l); out.push({ text: plain(c), links: l }) }
  }
}
function jiraSections(desc: Adf | null | undefined) {
  const lines: Parameters<typeof adfLines>[1] = []
  if (desc) adfLines(desc, lines)
  const key = (h: string) => ({ input: 'input', output: 'output', progress: 'progress', next: 'next', blocker: 'blocker', 'mục tiêu': 'objective', 'mục tiêu / mô tả': 'objective', requirement: 'requirement', requirements: 'requirement', 'yêu cầu': 'requirement', verify: 'verify', 'kiểm tra': 'verify', done: 'done', 'đã xong': 'done' } as Record<string, string>)[h.replace(/\s*[(（].*$/, '').trim().toLowerCase()]
  const sec: Record<string, { text: string[]; links: { label: string; url: string }[] }> = {}
  let cur = ''
  for (const l of lines) {
    if (l.head !== undefined) { cur = key(l.head) ?? ''; if (cur) sec[cur] ??= { text: [], links: [] }; continue }
    if (!cur) continue
    if (l.text.trim()) sec[cur].text.push(l.text.trim())
    sec[cur].links.push(...l.links)
  }
  return Object.keys(sec).length ? sec : null
}

// Task Management đọc từ Jira (Amin 2026-11-29: task dùng Jira, Supabase chỉ backup). CHỈ ĐỌC, token đọc ở server.
//   GET /jira/all            -> mọi task KAN/GA/GEN (phân trang JQL đến hết): key, summary, status, assignee, issuetype, parent, updated, url
//   GET /jira/task?key=KAN-1 -> chi tiết: các mục mô tả theo heading, link Drive/ngoài, comment
const TASK_HEADS: Record<string, string> = {
  'mục tiêu': 'objective', 'mục tiêu / mô tả': 'objective', 'tình hình': 'status', 'còn mở': 'open', input: 'input', requirement: 'requirement', requirements: 'requirement', 'yêu cầu': 'requirement',
  progress: 'progress', output: 'output', verify: 'verify', 'kiểm tra': 'verify', worklog: 'worklog', next: 'next', blocker: 'blocker', done: 'done', 'đã xong': 'done',
}
function jiraTaskSections(desc: Adf | null | undefined) {
  const lines: Parameters<typeof adfLines>[1] = []
  if (desc) adfLines(desc, lines)
  const sec: Record<string, { head: string; text: string[]; links: { label: string; url: string }[] }> = {}
  const other: string[] = []
  let cur = ''
  for (const l of lines) {
    if (l.head !== undefined) { cur = TASK_HEADS[l.head.replace(/\s*[(（].*$/, '').trim().toLowerCase()] ?? ''; if (cur) sec[cur] ??= { head: l.head, text: [], links: [] }; else other.push(l.head); continue }
    if (!cur) { if (l.text.trim()) other.push(l.text.trim()); continue }
    if (l.text.trim()) sec[cur].text.push(l.text.trim())
    sec[cur].links.push(...l.links)
  }
  return { sections: sec, unparsed: other }
}
async function jiraTaskApi(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) {
  const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)) }
  const env = loadEnv('development', import.meta.dirname, '')
  const site = (env['JIRA_SITE'] ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '')
  const email = env['JIRA_EMAIL'] ?? '', token = env['JIRA_API_TOKEN'] ?? ''
  if (!site || !email || !token) return send(500, { error: 'Thiếu JIRA_SITE, JIRA_EMAIL hoặc JIRA_API_TOKEN trong .env.local' })
  const headers = { Authorization: 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64'), Accept: 'application/json' }
  const u = new URL(req.url ?? '', 'http://x')
  const get = async (url: string) => {
    for (let i = 0; ; i++) { // 429: chờ theo Retry-After rồi thử lại (tối đa 3 lần)
      const r = await fetch(url, { headers })
      if (r.status === 429 && i < 3) { await new Promise((ok) => setTimeout(ok, (Number(r.headers.get('retry-after')) || 2) * 1000)); continue }
      return { ok: r.ok, status: r.status, json: (await r.json().catch(() => ({}))) as any }
    }
  }
  const plain = (x: Adf): string => (x.text ?? '') + (x.content ?? []).map(plain).join('')
  const slim = (i: any) => ({ key: i.key, summary: i.fields.summary, status: i.fields.status?.name ?? null, statusCategory: i.fields.status?.statusCategory?.key ?? null, assignee: i.fields.assignee?.displayName ?? null, issuetype: i.fields.issuetype?.name ?? null, parent: i.fields.parent?.key ?? null, created: i.fields.created ?? null, updated: i.fields.updated ?? null, url: `https://${site}/browse/${i.key}` })
  try {
    if (u.pathname === '/jira/all') {
      const issues: ReturnType<typeof slim>[] = []
      let pageToken = '', pages = 0
      do {
        const q = new URLSearchParams({ jql: 'project in (KAN, GA, GEN) ORDER BY key ASC', fields: 'summary,status,assignee,issuetype,parent,created,updated', maxResults: '100' })
        if (pageToken) q.set('nextPageToken', pageToken)
        const r = await get(`https://${site}/rest/api/3/search/jql?${q}`)
        if (!r.ok) return send(r.status, { error: r.json.errorMessages?.join('; ') || `Jira trả ${r.status}` })
        issues.push(...(r.json.issues ?? []).map(slim))
        pageToken = r.json.nextPageToken ?? ''
        pages++
      } while (pageToken && pages < 30)
      return send(200, { issues, pages, truncated: !!pageToken, fetchedAt: new Date().toISOString() })
    }
    const key = u.searchParams.get('key') ?? ''
    if (!/^(KAN|GA|GEN)-\d+$/.test(key)) return send(400, { error: 'key không hợp lệ' })
    const r = await get(`https://${site}/rest/api/3/issue/${key}?fields=summary,status,assignee,issuetype,parent,created,updated,description`)
    if (!r.ok) return send(r.status, { error: r.json.errorMessages?.join('; ') || `Jira trả ${r.status}` })
    const c = await get(`https://${site}/rest/api/3/issue/${key}/comment?orderBy=-created&maxResults=100`)
    const comments = ((c.json.comments ?? []) as any[]).map((x) => ({ id: x.id, created: x.created, author: x.author?.displayName ?? '', text: x.body ? plain(x.body) : '', ...jiraTaskSections(x.body) }))
    const d = jiraTaskSections(r.json.fields.description)
    // Link: gom từ mục Input/Output/Worklog/Progress của mô tả và của comment (bản cũ nhất không trùng url được giữ)
    const links: { section: string; label: string; url: string; drive: boolean; from: string }[] = []
    const seen = new Set<string>()
    const add = (secs: typeof d.sections, from: string) => { for (const k of ['input', 'requirement', 'progress', 'output', 'verify', 'worklog']) for (const l of secs[k]?.links ?? []) if (!seen.has(k + l.url)) { seen.add(k + l.url); links.push({ section: k, label: l.label, url: l.url, drive: /drive\.google\.com|docs\.google\.com/.test(l.url), from }) } }
    add(d.sections, 'description')
    for (const x of comments) add(x.sections, `comment ${x.id}`)
    return send(200, { ...slim(r.json), sections: d.sections, unparsed: d.unparsed, links, comments: comments.map(({ id, created, author, text }) => ({ id, created, author, text: text.slice(0, 2000) })), commentTotal: c.json.total ?? comments.length, fetchedAt: new Date().toISOString() })
  } catch (e) { send(500, { error: String(e) }) }
}
function jiraPlugin(): Plugin {
  const handler = async (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    const route = req.url?.split('?')[0]
    if (route === '/jira/all' || route === '/jira/task') return jiraTaskApi(req, res)
    if (route !== '/jira/tasks') return next()
    const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)) }
    const env = loadEnv('development', import.meta.dirname, '')
    const site = (env['JIRA_SITE'] ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '')
    const email = env['JIRA_EMAIL'] ?? '', token = env['JIRA_API_TOKEN'] ?? ''
    if (!site || !email || !token) return send(500, { error: 'Thiếu JIRA_SITE, JIRA_EMAIL hoặc JIRA_API_TOKEN trong .env.local' })
    const auth = 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64')
    const jqls = ['project in (KAN, GA, GEN) AND statusCategory != Done ORDER BY key ASC', 'project in (KAN, GA, GEN) AND statusCategory = Done AND updated >= -14d ORDER BY key ASC']
    try {
      const issues: { key: string; t: string; status: string; sections?: ReturnType<typeof jiraSections> }[] = []
      for (const jql of jqls) {
        let pageToken = ''
        for (let i = 0; i < 5; i++) {
          const q = new URLSearchParams({ jql, fields: 'summary,status,description,comment', maxResults: '100' })
          if (pageToken) q.set('nextPageToken', pageToken)
          const r = await fetch(`https://${site}/rest/api/3/search/jql?${q}`, { headers: { Authorization: auth, Accept: 'application/json' } })
          const j = (await r.json()) as { issues?: { key: string; fields: { summary: string; status: { name: string }; description?: Adf | null; comment?: { comments?: { body?: Adf }[] } } }[]; nextPageToken?: string; errorMessages?: string[] }
          if (!r.ok) return send(r.status, { error: j.errorMessages?.join('; ') || `Jira trả ${r.status}` })
          for (const it of j.issues ?? []) issues.push({ key: it.key, t: it.fields.summary, status: it.fields.status.name, sections: (it.fields.comment?.comments ?? []).slice().reverse().map((c) => jiraSections(c.body)).find(Boolean) ?? jiraSections(it.fields.description) })
          if (!j.nextPageToken) break
          pageToken = j.nextPageToken
        }
      }
      send(200, { issues, fetchedAt: new Date().toISOString() })
    } catch (e) { send(500, { error: String(e) }) }
  }
  return {
    name: 'store-hub-jira',
    configureServer(s) { s.middlewares.use(handler) },
    configurePreviewServer(s) { s.middlewares.use(handler) },
  }
}


// Dev/preview only: danh sách tài liệu trong 1-dropship/docs kèm link Drive (đọc item-id Drive của từng file), để trang Tài liệu hiển thị.
function docsPlugin(): Plugin {
  const root = workingRoot()
  if (!root) return { name: 'store-hub-noop' }
  const base = path.join(root, '1-dropship', 'docs')
  let cache: { at: number; body: string } | null = null
  const driveId = (f: string): string => {
    try { return execFileSync('xattr', ['-p', 'com.google.drivefs.item-id#S', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' }
  }
  const walk = (dir: string, depth: number): { path: string; name: string; dir: boolean; size: number; mtime: number; url: string }[] => {
    const out: { path: string; name: string; dir: boolean; size: number; mtime: number; url: string }[] = []
    for (const n of fs.readdirSync(dir).sort()) {
      if (n.startsWith('.') || n.startsWith('~$')) continue
      const f = path.join(dir, n), st = fs.statSync(f), id = driveId(f)
      out.push({ path: path.relative(root, f), name: n, dir: st.isDirectory(), size: st.size, mtime: st.mtimeMs, url: id ? (st.isDirectory() ? 'https://drive.google.com/drive/folders/' : 'https://drive.google.com/file/d/') + id + (st.isDirectory() ? '' : '/view') : '' })
      if (st.isDirectory() && depth < 3) out.push(...walk(f, depth + 1))
    }
    return out
  }
  const handler = (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    const u = new URL(req.url ?? '', 'http://x')
    if (u.pathname === '/docs/file') {
      // chỉ đọc file .md trong docs/danh-gia-nganh (đánh giá chung)
      const rel = u.searchParams.get('path') ?? ''
      const f = path.resolve(root, rel), okDir = path.join(base, 'danh-gia-nganh') + path.sep
      if (!f.startsWith(okDir) || !f.endsWith('.md') || !fs.existsSync(f)) { res.statusCode = 404; return res.end('not found') }
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      return res.end(fs.readFileSync(f, 'utf8'))
    }
    if (u.pathname !== '/docs/tree') return next()
    res.setHeader('Content-Type', 'application/json')
    try {
      if (!cache || Date.now() - cache.at > 60000) cache = { at: Date.now(), body: JSON.stringify({ base: path.relative(root, base), items: walk(base, 1) }) }
      res.end(cache.body)
    } catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: String(e) })) }
  }
  return {
    name: 'store-hub-docs',
    configureServer(s) { s.middlewares.use(handler) },
    configurePreviewServer(s) { s.middlewares.use(handler) },
  }
}

// Dev/preview only: hoạt động của một task cho popup Bắt đầu/Kết thúc phiên làm việc (đồng hồ tập trung):
// comment Jira (log của các agent), file đã đổi trong task-hub/<KEY>/ (Drive) và đoạn cuối bàn giao.
function activityPlugin(): Plugin {
  const root = workingRoot()
  if (!root) return { name: 'store-hub-activity-noop' }
  const plainOf = (x: Adf): string => (x.text ?? '') + (x.content ?? []).map((c) => plainOf(c) + (c.type === 'paragraph' || c.type === 'heading' || c.type === 'listItem' ? '\n' : '')).join('')
  const walk = (dir: string, base: string, depth: number, out: { path: string; mtime: number; size: number }[]) => {
    let names: string[] = []
    try { names = fs.readdirSync(dir) } catch { return }
    for (const n of names) {
      if (n.startsWith('.') || n.startsWith('~$') || n === 'archive' || n === 'node_modules') continue
      const f = path.join(dir, n)
      let st: fs.Stats
      try { st = fs.statSync(f) } catch { continue }
      if (st.isDirectory()) { if (depth < 5 && out.length < 400) walk(f, base, depth + 1, out) } else out.push({ path: path.relative(base, f), mtime: st.mtimeMs, size: st.size })
    }
  }
  const handler = async (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    const u = new URL(req.url ?? '', 'http://x')
    if (u.pathname !== '/task/activity') return next()
    const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)) }
    const key = u.searchParams.get('key') ?? ''
    if (!/^[A-Z]{2,5}-\d+$/.test(key)) return send(400, { error: 'key không hợp lệ' })
    const hub = path.join(root, '0-setup', 'task-hub', key)
    const files: { path: string; mtime: number; size: number }[] = []
    walk(hub, hub, 0, files)
    files.sort((a, b) => b.mtime - a.mtime)
    let banGiao = ''
    try { const t = fs.readFileSync(path.join(hub, 'progress', 'ban-giao.md'), 'utf8'); banGiao = t.slice(-1500) } catch { /* chưa có */ }
    let jira: { status?: string; summary?: string; sections?: ReturnType<typeof jiraSections>; comments: { id: string; created: string; author: string; text: string }[]; error?: string } = { comments: [] }
    const env = loadEnv('development', import.meta.dirname, '')
    const site = (env['JIRA_SITE'] ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '')
    const email = env['JIRA_EMAIL'] ?? '', token = env['JIRA_API_TOKEN'] ?? ''
    if (site && email && token) {
      try {
        const r = await fetch(`https://${site}/rest/api/3/issue/${key}?fields=summary,status,description,comment`, { headers: { Authorization: 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64'), Accept: 'application/json' } })
        const j = (await r.json()) as { fields?: { summary: string; status: { name: string }; description?: Adf | null; comment?: { comments?: { id: string; created: string; author?: { displayName?: string }; body?: Adf }[] } }; errorMessages?: string[] }
        if (!r.ok || !j.fields) jira.error = j.errorMessages?.join('; ') || `Jira trả ${r.status}`
        else {
          const cs = j.fields.comment?.comments ?? []
          jira = { status: j.fields.status.name, summary: j.fields.summary, sections: cs.slice().reverse().map((c) => jiraSections(c.body)).find(Boolean) ?? jiraSections(j.fields.description), comments: cs.slice(-15).map((c) => ({ id: c.id, created: c.created, author: c.author?.displayName ?? '', text: c.body ? plainOf(c.body).replace(/\n{2,}/g, '\n').trim().slice(0, 1200) : '' })) }
        }
      } catch (e) { jira.error = String(e) }
    } else jira.error = 'Chưa cấu hình Jira cho web (đọc ở phía server)'
    send(200, { key, files: files.slice(0, 200), banGiao, jira, fetchedAt: Date.now() })
  }
  return {
    name: 'store-hub-activity',
    configureServer(s) { s.middlewares.use(handler) },
    configurePreviewServer(s) { s.middlewares.use(handler) },
  }
}

// Dev/preview only: trang Market Research đọc thẳng nguồn trong Drive, không chép tay.
//  - Chuẩn đã duyệt: 1-dropship/docs/1-market-research (Amin sở hữu).
//  - Đề xuất KAN-118: 0-setup/task-hub/KAN-118/output (chờ Amin duyệt; cờ duyệt đọc từ dòng "Amin duyệt tiêu chí:" của input/TIEU-CHI.md).
// /research/sources → JSON; /research/section?path=<tương đối từ working>&h=<tiêu đề> → Markdown của mục đó. Chỉ đọc, chỉ 2 thư mục trên.
function researchPlugin(): Plugin {
  const root = workingRoot()
  if (!root) return { name: 'store-hub-research-noop' }
  const STD = '1-dropship/docs/1-market-research'
  const PROP = '0-setup/task-hub/KAN-118/output'
  const CRIT = '0-setup/task-hub/KAN-118/input/TIEU-CHI.md'
  const driveId = (f: string): string => {
    try { return execFileSync('xattr', ['-p', 'com.google.drivefs.item-id#S', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' }
  }
  const allowed = (rel: string): string | null => {
    const f = path.resolve(root, rel)
    const ok = [STD, PROP].some((d) => f.startsWith(path.join(root, d) + path.sep)) && fs.existsSync(f) && fs.statSync(f).isFile()
    return ok ? f : null
  }
  const info = (dir: string, exts: string[]) => {
    const base = path.join(root, dir)
    let names: string[] = []
    try { names = fs.readdirSync(base).sort() } catch { return [] }
    return names.filter((n) => exts.includes(path.extname(n).toLowerCase())).map((n) => {
      const f = path.join(base, n), st = fs.statSync(f)
      let title = n, version = ''
      if (n.endsWith('.md')) {
        const head = fs.readFileSync(f, 'utf8').slice(0, 3000)
        title = head.match(/^#\s+(.+)$/m)?.[1].replace(/\\/g, '') ?? n
        version = head.match(/\*\*Version:\*\*\s*([^\s·]+)/)?.[1] ?? ''
      }
      const id = driveId(f)
      return { path: `${dir}/${n}`, name: n, title, version, mtime: st.mtimeMs, drive: id ? `https://drive.google.com/file/d/${id}/view` : '' }
    })
  }
  const section = (text: string, h: string): string => {
    const lines = text.replace(/\r/g, '').split('\n')
    const norm = (s: string) => s.toLowerCase().replace(/[`*]/g, '').trim()
    const i = lines.findIndex((l) => /^#{1,6}\s/.test(l) && norm(l.replace(/^#+\s*/, '')).startsWith(norm(h)))
    if (i < 0) return ''
    const lvl = lines[i].match(/^#+/)![0].length
    let j = i + 1
    while (j < lines.length && !(/^#{1,6}\s/.test(lines[j]) && lines[j].match(/^#+/)![0].length <= lvl)) j++
    return lines.slice(i, j).join('\n').trim()
  }
  const handler = (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    const u = new URL(req.url ?? '', 'http://x')
    if (!['/research/sources', '/research/section', '/research/file', '/research/runs'].includes(u.pathname)) return next()
    try {
      if (u.pathname === '/research/file') {
        const f = allowed(u.searchParams.get('path') ?? '')
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        if (!f) { res.statusCode = 404; return res.end('not found') }
        return res.end(fs.readFileSync(f, 'utf8'))
      }
      if (u.pathname === '/research/runs') {
        // File run Excel của vòng lặp Market Research (chỉ tên + ngày; web chưa đọc nội dung từng run)
        const dir = path.join(root, '1-dropship/research')
        let names: string[] = []
        try { names = fs.readdirSync(dir).filter((n) => /^MR-\d{8}-R\d+.*\.xlsx$/.test(n)).sort() } catch { /* chưa có thư mục */ }
        res.setHeader('Content-Type', 'application/json')
        return res.end(JSON.stringify({ dir: '1-dropship/research', runs: names.map((n) => ({ name: n, mtime: fs.statSync(path.join(dir, n)).mtimeMs })) }))
      }
      if (u.pathname === '/research/section') {
        const f = allowed(u.searchParams.get('path') ?? '')
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        if (!f) { res.statusCode = 404; return res.end('not found') }
        return res.end(section(fs.readFileSync(f, 'utf8'), u.searchParams.get('h') ?? ''))
      }
      let approved = false, approvalLine = 'Không đọc được input/TIEU-CHI.md'
      try {
        const t = fs.readFileSync(path.join(root, CRIT), 'utf8')
        const m = t.match(/Amin duyệt tiêu chí:\s*([^)\n]+)/)
        approvalLine = (t.split('\n')[0] ?? '').replace(/^#\s*/, '')
        approved = !!m && !/^\s*(CHƯA|chưa)/.test(m[1])
      } catch { /* giữ mặc định: chưa duyệt */ }
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({
        standard: { dir: STD, files: info(STD, ['.md']) },
        proposal: { dir: PROP, approved, approvalLine, criteria: CRIT, files: info(PROP, ['.md', '.csv']) },
      }))
    } catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: String(e) })) }
  }
  return {
    name: 'store-hub-research',
    configureServer(s) { s.middlewares.use(handler) },
    configurePreviewServer(s) { s.middlewares.use(handler) },
  }
}

// Dev/preview only: cầu nối CHỈ ĐỌC tới worklog chuẩn (worklog/1, KAN-97). Đọc Supabase (view v_worklog_latest), dựng đầu ra worklog-query/1 bằng queryState (port của worklog.py cũ, đã archive). Không ghi file, không tự lọc/suy thêm. GET /worklog/query?task=KAN-118[&section=A], GET /worklog/active.
function worklogPlugin(): Plugin {
  const root = workingRoot()
  if (!root) return { name: 'store-hub-noop' }
  // Nguồn worklog = Supabase (bảng worklog_events + view v_worklog_latest; ghi bằng hàm log_work). KHÔNG còn đọc/ghi worklog.jsonl hay gọi worklog.py (Amin 03/12/2026, KAN-159).
  const hub = path.join(root, '0-setup', 'task-hub')
  const env = loadEnv('development', import.meta.dirname, '')
  const SB = env['VITE_SUPABASE_URL'] ?? '', SBK = env['VITE_SUPABASE_PUBLISHABLE_KEY'] ?? ''
  const sbh = { apikey: SBK, Authorization: 'Bearer ' + SBK, 'Content-Type': 'application/json' }
  const sbGet = async (q: string): Promise<Record<string, any>[]> => {
    if (!SB || !SBK) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY')
    const out: Record<string, any>[] = []
    for (let off = 0; ; off += 1000) {
      const r = await fetch(`${SB}/rest/v1/${q}${q.includes('?') ? '&' : '?'}limit=1000&offset=${off}`, { headers: sbh })
      if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`)
      const j = (await r.json()) as Record<string, any>[]
      out.push(...j); if (j.length < 1000) break
    }
    return out
  }
  const sbLog = async (p: Record<string, unknown>) => {
    const r = await fetch(`${SB}/rest/v1/rpc/log_work`, { method: 'POST', headers: sbh, body: JSON.stringify(p) })
    if (!r.ok) throw new Error(`log_work ${r.status}: ${(await r.text()).slice(0, 300)}`)
  }
  const vn = (s: unknown) => (typeof s === 'string' && s ? new Date(new Date(s).getTime() + 7 * 3600000).toISOString().slice(0, 19) + '+07:00' : null)
  const norm = (r: Record<string, any>): Record<string, any> => ({ ...r, started_at: vn(r.started_at), updated_at: vn(r.updated_at), ended_at: vn(r.ended_at), evidence: r.evidence ?? [] })
  const latestOf = async (key: string) => (await sbGet(`v_worklog_latest?task_key=eq.${key}&order=id.asc`)).map(norm)
  const todayVN = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
  const send = (res: import('node:http').ServerResponse, code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)) }
  // Port của worklog.py query (worklog-query/1) sang dữ liệu Supabase: cùng hình dạng đầu ra cho các panel web.
  const STATUSES = ['Còn lại', 'Đang làm', 'Chờ', 'Đã xong']
  const itemView = (r: Record<string, any>) => {
    let t: unknown = null, kind = 'unknown'
    if (r.time_precision === 'second') {
      if (r.status === 'Đã xong') { t = r.ended_at; kind = 'ended' } else if (r.status === 'Chờ') { t = r.updated_at; kind = 'paused' } else if (r.status === 'Đang làm') { t = r.updated_at; kind = 'ongoing' }
    }
    return { ...r, span: { from: r.started_at, to: t, kind } }
  }
  const counts = (items: Record<string, any>[]) => Object.fromEntries(STATUSES.map((s) => [s, items.filter((i) => i.status === s).length]))
  const sessionState = (items: Record<string, any>[]) => {
    const st = items.map((i) => i.status)
    if (!items.length) return null
    if (st.includes('Đang làm')) return 'Đang làm'
    if (st.includes('Chờ')) return 'Chờ'
    if (st.every((s) => s === 'Đã xong')) return 'Đã xong'
    if (st.every((s) => s === 'Còn lại')) return 'Còn lại'
    return 'Chờ'
  }
  const queryState = (key: string, latest: Record<string, any>[], section?: string) => {
    const date = todayVN()
    const day = latest.filter((r) => r.date === date)
    const out: Record<string, any> = { schema: 'worklog-query/1', task_key: key, date, tz: 'Asia/Ho_Chi_Minh', generated_at: vn(new Date().toISOString()), source: `supabase:worklog_events/${key}`, filters: { session_id: null, section_id: section ?? null }, session: null, sections: [], columns: Object.fromEntries(STATUSES.map((s) => [s, [] as string[]])), items: [] as unknown[] }
    const timed = day.filter((r) => r.updated_at)
    const sid: string | null = timed.length ? timed.reduce((a, b) => (String(b.updated_at) > String(a.updated_at) ? b : a)).session_id : (day.length ? day[day.length - 1].session_id : null)
    out.filters.session_id = sid
    const sessItems = day.filter((r) => sid === null || r.session_id === sid)
    const sel = section ? sessItems.filter((r) => r.section_id === section) : sessItems
    if (sid !== null && sessItems.length) {
      const upd = sessItems.map((i) => i.updated_at).filter(Boolean).sort()
      const ended = sessItems.map((i) => i.ended_at).filter(Boolean).sort()
      const stt = sessItems.length ? sessionState(sessItems) : null
      const starts = sessItems.map((i) => i.started_at).filter(Boolean).sort()
      out.session = { id: sid, name: sessItems[0].session_name, state: stt, started_at: starts[0] ?? null, last_update_at: upd[upd.length - 1] ?? null, ended_at: stt === 'Đã xong' && ended.length ? ended[ended.length - 1] : null, actors: [...new Set(sessItems.map((i) => i.actor))].sort(), counts: counts(sessItems), time_known: upd.length > 0 }
    }
    const secs = new Map<string, Record<string, any>>()
    for (const r of sel) { if (!secs.has(r.section_id)) secs.set(r.section_id, { id: r.section_id, name: r.section_name, items: [] }); secs.get(r.section_id)!.items.push(itemView(r)) }
    for (const s of secs.values()) s.counts = counts(s.items)
    out.sections = [...secs.values()]
    for (const r of sel) { out.columns[r.status].push(r.item_id); out.items.push(itemView(r)) }
    return out
  }
  const one = async (key: string, section?: string) => {
    try { return { ok: true as const, data: queryState(key, await latestOf(key), section) } } catch (e) { return { ok: false as const, error: 'Không đọc được worklog từ Supabase', details: String(e).slice(0, 300) } }
  }
  // Tổng kết phiên (worklog-summary/1): dựng CHỈ từ worklog chuẩn (query --current-session, hôm nay, đúng một phiên), tách theo section, mỗi section chia Đã xong / Đang dở (Còn lại, Đang làm, Chờ).
  // Bản lưu là ảnh chụp để xem lại, nằm riêng ở 0-setup/dashboard-data/tong-ket/<KEY>/ (không đụng thư mục task, không phải nguồn trạng thái).
  type WItem = { item_id: string; actor: string; action: string; status: string; evidence: string[]; verify: string | null; next_or_blocker: string | null; span: unknown; section_id: string; section_name: string }
  const buildSummary = async (key: string) => {
    const r = await one(key)
    if (!r.ok) return r
    const q = r.data as { date: string; tz: string; session: Record<string, unknown> | null; items: WItem[]; sections: { id: string; name: string }[] }
    if (!q.session) return { ok: false as const, error: `Chưa có việc hôm nay (${q.date}) của ${key} trong worklog; không có gì để tổng kết`, details: '', empty: true }
    const lite = (i: WItem) => ({ item_id: i.item_id, actor: i.actor, action: i.action, status: i.status, evidence: i.evidence, verify: i.verify, next_or_blocker: i.next_or_blocker, span: i.span })
    const sections = q.sections.map((sec) => {
      const its = q.items.filter((i) => i.section_id === sec.id)
      return { id: sec.id, name: sec.name, done: its.filter((i) => i.status === 'Đã xong').map(lite), open: its.filter((i) => i.status !== 'Đã xong').map(lite) }
    })
    const sha = createHash('sha256').update(JSON.stringify(q.items)).digest('hex').slice(0, 16)
    return { ok: true as const, data: { schema: 'worklog-summary/1', task_key: key, date: q.date, tz: q.tz, generated_at: new Date().toISOString(), session: q.session, sections,
      totals: { done: sections.reduce((n, x) => n + x.done.length, 0), open: sections.reduce((n, x) => n + x.open.length, 0) },
      source: { file: `supabase:worklog_events/${key}`, sha256_16: sha, query: 'queryState (worklog-query/1, nguồn Supabase)' } } }
  }
  const readBody = (req: import('node:http').IncomingMessage) => new Promise<string>((resolve) => { let b = ''; req.on('data', (c) => { b += c }); req.on('end', () => resolve(b)) })
  const handler = async (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    const [url, qs] = (req.url ?? '').split('?')
    if (!['/worklog/query', '/worklog/active', '/worklog/task', '/worklog/summary', '/worklog/summaries', '/worklog/session', '/worklog/criteria', '/worklog/all'].includes(url)) return next()
    try {
      if (url === '/worklog/session') {
        // Nút Bắt đầu / Kết thúc của ô phiên: GHI THÊM dòng vào worklog_events bằng hàm log_work (append-only). Chỉ một phiên "Đang làm" cùng lúc.
        if (req.method !== 'POST') return send(res, 405, { error: 'chỉ POST' })
        let b: { task?: string; action?: string; plan_min?: number } = {}
        try { b = JSON.parse(await readBody(req) || '{}') } catch { return send(res, 400, { error: 'JSON hỏng' }) }
        const k = b.task ?? ''
        if (!/^(KAN|GA|GEN)-\d+$/.test(k) || !['start', 'end'].includes(b.action ?? '')) return send(res, 400, { error: 'task/action không hợp lệ' })
        const overAction = (r: Record<string, any>, plan: number) => {
          const st = typeof r.started_at === 'string' ? new Date(r.started_at).getTime() : NaN
          const el = Number.isFinite(st) ? Math.round((Date.now() - st) / 60000) : NaN
          if (!Number.isFinite(el)) return 'Kết thúc phiên từ nút trên web'
          return el > plan ? `Kết thúc phiên từ nút trên web (QUÁ GIỜ ${el - plan} phút: ${el}/${plan} phút, chưa trừ lúc tạm dừng)` : `Kết thúc phiên từ nút trên web (${el}/${plan} phút)`
        }
        const today = todayVN()
        const planMin = Number.isFinite(b.plan_min) && Number(b.plan_min) > 0 ? Number(b.plan_min) : 60
        const stopRows = async (rows: Record<string, any>[]) => {
          const n: string[] = []
          for (const r of rows) { await sbLog({ p_task_key: r.task_key, p_actor: 'Amin', p_event: 'pause', p_item_id: r.item_id, p_status: 'Chờ', p_action: overAction(r, planMin), p_next: 'Bấm Bắt đầu để tiếp tục', p_source: 'web store-hub' }); n.push(String(r.item_id)) }
          return n
        }
        const stopped: string[] = []
        const mine = await latestOf(k)
        if (b.action === 'end') { stopped.push(...await stopRows(mine.filter((x) => x.status === 'Đang làm'))); return send(res, 200, { ok: true, stopped }) }
        const cand = mine.filter((x) => x.status === 'Chờ' || x.status === 'Còn lại').sort((a, c) => String(c.updated_at ?? c.date).localeCompare(String(a.updated_at ?? a.date)))[0]
        const running = mine.find((x) => x.status === 'Đang làm')
        if (!cand && !running) return send(res, 409, { error: `Không có việc nào để bắt đầu ở ${k} (worklog hôm nay ${today})` })
        const others = (await sbGet('v_worklog_latest?status=eq.' + encodeURIComponent('Đang làm') + '&order=id.asc')).map(norm).filter((x) => x.task_key !== k)
        stopped.push(...await stopRows(others))
        if (cand && !running) await sbLog({ p_task_key: k, p_actor: 'Amin', p_event: 'resume', p_item_id: cand.item_id, p_status: 'Đang làm', p_action: 'Bắt đầu phiên từ nút trên web', p_source: 'web store-hub' })
        return send(res, 200, { ok: true, stopped, started: String((cand ?? running)!.item_id) })
      }
      if (url === '/worklog/summary' || url === '/worklog/summaries') {
        const k = new URLSearchParams(qs ?? '').get('task') ?? ''
        if (!/^(KAN|GA|GEN)-\d+$/.test(k)) return send(res, 400, { error: 'task không hợp lệ' })
        if (url === '/worklog/summaries') {
          const list = ((await sbFetch(`worklog_summaries?select=data&task_key=eq.${k}&order=created_at.desc`)) as { data: unknown }[]).map((x) => x.data)
          return send(res, 200, { summaries: list })
        }
        const b = await buildSummary(k)
        if (req.method === 'GET') return b.ok ? send(res, 200, b.data) : send(res, 'empty' in b ? 404 : 422, { error: b.error, details: b.details })
        if (req.method === 'POST') {
          if (!b.ok) return send(res, 'empty' in b ? 404 : 422, { error: b.error, details: b.details })
          let note = ''
          try { note = String((JSON.parse(await readBody(req)) as { note?: unknown }).note ?? '').slice(0, 2000) } catch { /* không có ghi chú */ }
          const now = new Date(Date.now() + 7 * 3600000).toISOString()
          const saved = { ...b.data, saved_at: now.slice(0, 19) + '+07:00', note: note.trim() || null }
          const sid = String((saved.session as { id: string }).id).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60)
          const file = `${saved.date}-${sid}-${now.slice(11, 19).replace(/:/g, '')}`
          const out = { ...saved, file: `supabase:worklog_summaries/${k}/${file}` }
          await sbFetch('worklog_summaries', { method: 'POST', body: { task_key: k, date: saved.date, file, data: out }, prefer: 'return=minimal' })
          return send(res, 200, out)
        }
        return send(res, 405, { error: 'method not allowed' })
      }
      if (url === '/worklog/criteria') {
        // Yêu cầu/tiêu chí của task (chỉ đọc input/TIEU-CHI.md: các dòng "- C<n>: ..."). Không chấm, không suy diễn.
        const k = new URLSearchParams(qs ?? '').get('task') ?? ''
        if (!/^(KAN|GA|GEN)-\d+$/.test(k)) return send(res, 400, { error: 'task không hợp lệ' })
        const f = path.join(hub, k, 'input', 'TIEU-CHI.md')
        if (!fs.existsSync(f)) return send(res, 200, { task_key: k, file: null, draft: false, criteria: [] })
        const txt = fs.readFileSync(f, 'utf8')
        const criteria = txt.split('\n').flatMap((l) => { const m = l.match(/^\s*[-*]\s*(C\d+)\s*:\s*(.+)$/); return m ? [{ id: m[1], text: m[2].trim() }] : [] })
        return send(res, 200, { task_key: k, file: `task-hub/${k}/input/TIEU-CHI.md`, draft: /NHÁP/i.test(txt.split('\n')[0] ?? ''), criteria })
      }
      if (url === '/worklog/task') {
        // Toàn bộ worklog của một task (mọi ngày, mọi phiên) từ Supabase, bản mới nhất của từng item.
        const k = new URLSearchParams(qs ?? '').get('task') ?? ''
        if (!/^(KAN|GA|GEN)-\d+$/.test(k)) return send(res, 400, { error: 'task không hợp lệ' })
        const items = (await latestOf(k)).map((r) => ({ item_id: r.item_id, rev: r.rev, date: r.date, session_name: r.session_name, section_id: r.section_id, section_name: r.section_name, actor: r.actor, action: r.action, status: r.status, started_at: r.started_at ?? null, updated_at: r.updated_at ?? null, evidence: r.evidence ?? [], verify: r.verify ?? null, next_or_blocker: r.next_or_blocker ?? null }))
          .sort((a, b) => String(b.started_at ?? b.date).localeCompare(String(a.started_at ?? a.date)))
        return send(res, 200, { task_key: k, items })
      }
      if (url === '/worklog/all') {
        // Mọi worklog của mọi task (bản mới nhất mỗi item) từ Supabase + cờ có summary/notebook trong progress/runs/<item_id>.
        const rows = (await sbGet('v_worklog_latest?order=id.asc')).map(norm).map((r) => {
          const rd = path.join(hub, String(r.task_key), 'progress', 'runs', String(r.item_id))
          return { key: r.task_key, item_id: r.item_id, date: r.date, section_id: r.section_id, section_name: r.section_name, actor: r.actor, action: r.action, status: r.status, started_at: r.started_at ?? null, evidence: r.evidence ?? [], next_or_blocker: r.next_or_blocker ?? null, has_summary: fs.existsSync(path.join(rd, 'summary.md')), has_notebook: fs.existsSync(path.join(rd, 'notebook.md')) }
        })
        return send(res, 200, { count: rows.length, items: rows })
      }
      if (url === '/worklog/active') {
        const day = (await sbGet(`v_worklog_latest?date=eq.${todayVN()}&order=id.asc`)).map(norm)
        const keys = [...new Set(day.map((r) => String(r.task_key)))].sort()
        const tasks = keys.map((k) => ({ key: k, ok: true, query: queryState(k, day.filter((r) => r.task_key === k)) })).filter((x) => x.query.session)
        return send(res, 200, { tasks })
      }
      const p = new URLSearchParams(qs ?? '')
      const key = p.get('task') ?? '', section = p.get('section') ?? ''
      if (!/^(KAN|GA|GEN)-\d+$/.test(key) || (section && !/^[A-Za-z0-9_-]{1,24}$/.test(section))) return send(res, 400, { error: 'task hoặc section không hợp lệ' })
      const r = await one(key, section || undefined)
      return r.ok ? send(res, 200, r.data) : send(res, 422, { error: r.error, details: r.details })
    } catch (e) { send(res, 500, { error: String(e) }) }
  }
  return {
    name: 'store-hub-worklog',
    configureServer(s) { s.middlewares.use(handler) },
    configurePreviewServer(s) { s.middlewares.use(handler) },
  }
}

// Form "Yêu cầu creative mới" ở tab Creative: metadata ghi bảng Supabase `creative_requests`; chỉ video gốc (file nặng) lưu Drive tại 1-dropship/kho-video-ref/yeu-cau-creative/<REQ>/. Chỉ dev/preview. Claude đọc bảng này để làm, không tự gen.
function creativeRequestPlugin(): Plugin {
  const root = workingRoot()
  const REL = '1-dropship/kho-video-ref/yeu-cau-creative'
  const dir = path.join(root, REL)
  const send = (res: import('node:http').ServerResponse, code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)) }
  const readBody = (req: import('node:http').IncomingMessage) => new Promise<string>((resolve) => { let b = ''; req.on('data', (c) => { b += c }); req.on('end', () => resolve(b)) })
  const handler = async (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    const [url, qs] = (req.url ?? '').split('?')
    if (url !== '/creative-request' && url !== '/creative-request/video') return next()
    try {
      if (url === '/creative-request' && req.method === 'GET') {
        const rows = (await sbFetch('creative_requests?select=data&order=id.desc')) as { data: unknown }[]
        return send(res, 200, { requests: rows.map((x) => x.data) })
      }
      if (url === '/creative-request' && req.method === 'POST') {
        const b = JSON.parse(await readBody(req)) as Record<string, unknown>
        const s = (k: string, n = 600) => String(b[k] ?? '').trim().slice(0, n)
        const r = { task: s('task', 20), doc: s('doc'), ref: s('ref'), product: s('product', 200), store: s('store', 40), flow: s('flow', 20), note: s('note', 2000) }
        if (!/^(KAN|GA|GEN)-\d+$/.test(r.task)) return send(res, 400, { error: 'Task phải dạng KAN-151' })
        if (!r.product || !r.store) return send(res, 400, { error: 'Thiếu tên sản phẩm hoặc store' })
        const day = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
        const same = (await sbFetch(`creative_requests?select=id&id=like.REQ-${day}-*`)) as { id: string }[]
        const id = `REQ-${day}-${String(same.length + 1).padStart(2, '0')}`
        const full = { id, ...r, video: null, status: 'Chờ Claude', created_at: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19) + '+07:00' }
        await sbFetch('creative_requests', { method: 'POST', body: { id, data: full }, prefer: 'return=minimal' })
        return send(res, 200, full)
      }
      if (url === '/creative-request/video' && req.method === 'POST') {
        if (!root) return send(res, 503, { error: 'Không có thư mục Working trên Drive (chỉ chạy được ở máy local).' })
        const q = new URLSearchParams(qs ?? '')
        const id = q.get('id') ?? ''
        const cur = /^REQ-\d{4}-\d{2}-\d{2}-\d+$/.test(id) ? ((await sbFetch(`creative_requests?select=data&id=eq.${id}`)) as { data: Record<string, unknown> }[])[0] : undefined
        if (!cur) return send(res, 404, { error: 'Không thấy yêu cầu' })
        const ext = (path.extname(q.get('name') ?? '').toLowerCase().match(/^\.(mp4|mov|webm|m4v)$/) ?? [])[0]
        if (!ext) return send(res, 400, { error: 'Chỉ nhận mp4, mov, webm, m4v' })
        fs.mkdirSync(path.join(dir, id), { recursive: true })
        const dest = path.join(dir, id, 'source' + ext)
        await new Promise<void>((ok, bad) => { const w = fs.createWriteStream(dest, { flags: 'wx' }); req.pipe(w); w.on('finish', () => ok()); w.on('error', bad); req.on('error', bad) })
        const j = { ...cur.data, video: `${REL}/${id}/source${ext}` }
        await sbFetch(`creative_requests?id=eq.${id}`, { method: 'PATCH', body: { data: j, video_path: j.video }, prefer: 'return=minimal' })
        return send(res, 200, j)
      }
      return send(res, 405, { error: 'method not allowed' })
    } catch (e) { send(res, 500, { error: String(e) }) }
  }
  return { name: 'store-hub-creative-request', configureServer(s) { s.middlewares.use(handler) }, configurePreviewServer(s) { s.middlewares.use(handler) } }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), mediaPlugin(), zernioPlugin(), jiraPlugin(), docsPlugin(), activityPlugin(), researchPlugin(), worklogPlugin(), creativeRequestPlugin()],
})
