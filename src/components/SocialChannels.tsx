import { useEffect, useRef, useState } from 'react'
import type { ChannelKey, Post, PostFormat, PostStatus, Store } from '../data/types'
import { CHANNELS } from '../data/types'
import { uid } from '../data/template'
import { Modal } from './Modal'
import { Field, Media, Pill } from './ui'
import { Kit } from './CreativeBoard'
import { driveImage, driveIdOf, pathOfDrive } from '../data/driveMap'
import { postInput } from '../data/postInputs'
import { takePendingPost } from '../socialNav'
import { hasStoreLink, withUtm } from '../data/utm'


interface Props {
  store: Store
  onChange: (s: Store) => void
}

// Nhớ kênh đang xem theo store: SocialChannels bị mount lại mỗi lần lưu (key theo store.updated), nên state cục bộ sẽ về FB
const lastFilter: Record<string, ChannelKey | 'all'> = {}
export function SocialChannels({ store, onChange }: Props) {
  const [adding, setAdding] = useState<ChannelKey | null>(null)
  const [filter, setFilterRaw] = useState<ChannelKey | 'all'>(lastFilter[store.id] ?? 'FB')
  const [page, setPage] = useState(1)
  const PAGE = 10
  const setFilter = (f: ChannelKey | 'all') => { lastFilter[store.id] = f; setFilterRaw(f); setPage(1) }
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => { const t = takePendingPost(); if (t) { setFilterRaw(t.k as ChannelKey); setOpenId(t.k + t.id) } }, [])
  const [more, setMore] = useState<Record<string, boolean>>({})
  const [syncMsg, setSyncMsg] = useState('')
  const [q, setQ] = useState('')
  const [sortKey, setSortKey] = useState<'id' | 'date' | 'status' | 'title'>('id')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [stF, setStF] = useState<PostStatus | 'all'>('all')
  const [dateF, setDateF] = useState<'all' | 'nodate' | 'hasdate'>('all')
  const [crF, setCrF] = useState<'all' | 'draft' | 'official'>('all')

  const allPosts = (Object.keys(CHANNELS) as ChannelKey[]).flatMap((k) => store.social[k].posts.map((p) => [k, p] as const))

  // Đồng bộ các bài "Đã lên lịch" với Zernio: bài Zernio báo published thì chuyển "Đã đăng" + link + ngày thật. Chỉ đọc từ Zernio, không gửi/đăng gì.
  const syncZernio = async (quiet = false) => {
    const pending = allPosts.filter(([, p]) => p.status === 'Đã lên lịch')
    if (pending.length === 0) { if (!quiet) setSyncMsg('Không có bài nào đang "Đã lên lịch".'); return }
    try {
      if (!quiet) setSyncMsg('Đang hỏi Zernio…')
      const r = await fetch(`/zernio/posts?store=${encodeURIComponent(store.id)}&limit=100`)
      const j = await r.json()
      if (!r.ok) { if (!quiet) setSyncMsg(`Zernio lỗi ${r.status}: ${JSON.stringify(j).slice(0, 200)}`); return }
      const zs = ((j.posts ?? []) as ZPost[])
      const norm = (t?: string) => (t ?? '').replace(/\s+/g, ' ').trim()
      const social = { ...store.social }
      let done = 0, failed = 0, waiting = 0
      for (const [k, p] of pending) {
        // Bài gửi từ 11/12/2026 có UTM trong link: so khớp cả bản gốc lẫn bản đã gắn UTM
        const texts = [norm([p.caption, p.hashtags].filter(Boolean).join('\n\n')), norm(postText(p, k))]
        const cands = zs.filter((z) => (p.zernioId ? z._id === p.zernioId : texts.includes(norm(z.content))) && (z.platforms ?? []).some((x) => x.platform === PLATFORM[k]))
        const byFile = p.file ? cands.filter((z) => (z.mediaItems ?? []).some((m) => m.url.endsWith(p.file as string))) : []
        const pool = byFile.length ? byFile : cands
        const plats = pool.flatMap((z) => (z.platforms ?? []).filter((x) => x.platform === PLATFORM[k]).map((x) => ({ z, x })))
        const pub = plats.find(({ x }) => x.status === 'published' && x.platformPostUrl)
        let patch: Partial<Post> | null = null
        if (pub) { patch = { status: 'Đã đăng', url: pub.x.platformPostUrl ?? p.url, date: pub.x.publishedAt ? new Date(pub.x.publishedAt).toLocaleDateString('en-CA') : today, zernioId: pub.z._id }; done++ }
        else if (plats.some(({ x }) => x.status === 'failed')) { failed++ }
        else waiting++
        if (patch) social[k] = { ...social[k], posts: social[k].posts.map((x) => (x.id === p.id ? { ...x, ...patch } : x)) }
      }
      if (done) onChange({ ...store, social })
      setSyncMsg(`Zernio: ${done} bài đã chuyển "Đã đăng"${waiting ? `, ${waiting} còn chờ giờ đăng` : ''}${failed ? `, ${failed} báo lỗi (kiểm trên Zernio)` : ''}.`)
    } catch (e) { if (!quiet) setSyncMsg(String(e)) }
  }

  const setChannel = (k: ChannelKey, patch: Partial<Store['social'][ChannelKey]>) =>
    onChange({ ...store, social: { ...store.social, [k]: { ...store.social[k], ...patch } } })

  const addPost = (k: ChannelKey, p: Post) => {
    setChannel(k, { posts: [...store.social[k].posts, p] })
    setAdding(null)
  }

  // Sắp xếp/lọc do người dùng chọn (mặc định: ID creative giảm dần = mới nhất lên đầu; bài chưa gắn creative nằm cuối)
  const keyOf = (c?: string) => { const m = c?.match(/(\d+)(?:-(\d+))?$/); return m ? Number(m[1]) * 100 + Number(m[2] ?? 0) : -1 }
  const dateOf = (d?: string) => { if (!d) return NaN; const m = d.match(/(\d{4})-(\d{2})-(\d{2})/) ?? d.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (!m) return NaN; return /^\d{4}/.test(m[0]) ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : Date.UTC(+m[3], +m[2] - 1, +m[1]) }
  const STATUS_ORDER: PostStatus[] = ['Chưa đăng', 'Đã tạo', 'Đã lên lịch', 'Đã đăng']
  const base = (c: readonly [ChannelKey, Post], d: readonly [ChannelKey, Post]): number => {
    if (sortKey === 'id') return keyOf(c[1].creative) - keyOf(d[1].creative)
    if (sortKey === 'status') return STATUS_ORDER.indexOf(c[1].status) - STATUS_ORDER.indexOf(d[1].status)
    if (sortKey === 'title') return c[1].title.localeCompare(d[1].title, 'vi', { numeric: true })
    return dateOf(c[1].date) - dateOf(d[1].date)
  }
  // Creative nháp (Draft, vd AQ-C98…C109) lấy theo bảng Creative; khi sắp theo ID thì Draft lên trước, rồi tới ID giảm dần
  const crById = new Map(store.creative.map((v) => [v.id, v]))
  const isDraftPost = (c?: string) => { const v = c ? crById.get(c) : undefined; return v ? (v.draft ?? !v.media) : false }
  const dirMul = sortDir === 'asc' ? 1 : -1
  const filtered = (filter === 'all' ? allPosts : allPosts.filter(([k]) => k === filter))
    .filter(([, p]) => (stF === 'all' || p.status === stF) && (crF === 'all' || (crF === 'draft') === isDraftPost(p.creative)) && (dateF === 'all' || (dateF === 'nodate' ? !p.date : !!p.date)))
    .slice().sort((x, y) => {
      if (sortKey === 'date') { const nx = isNaN(dateOf(x[1].date)), ny = isNaN(dateOf(y[1].date)); if (nx !== ny) return nx ? 1 : -1 } // chưa có ngày luôn nằm cuối
      if (sortKey === 'id') { const dx = isDraftPost(x[1].creative), dy = isDraftPost(y[1].creative); if (dx !== dy) return dx ? -1 : 1 }
      return base(x, y) * dirMul || keyOf(y[1].creative) - keyOf(x[1].creative)
    })
  const clickSort = (k: typeof sortKey) => { if (sortKey === k) setSortDir(sortDir === 'asc' ? 'desc' : 'asc'); else { setSortKey(k); setSortDir(k === 'title' ? 'asc' : 'desc') }; setPage(1) }
  const sortTh = (k: typeof sortKey, label: string) => <th aria-sort={sortKey === k ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" className="link" style={{ padding: 0, font: 'inherit', fontWeight: 700 }} title="Bấm để sắp xếp" onClick={() => clickSort(k)}>{label}{sortKey === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}</button></th>
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE))
  const cur = Math.min(page, pages)
  const shown = filtered.slice((cur - 1) * PAGE, cur * PAGE)
  const pager = filtered.length > PAGE ? (
    <div className="bar" style={{ justifyContent: 'center', margin: '10px 0' }}>
      <button className="btn" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>‹ Trước</button>
      <span className="note">Trang {cur}/{pages} · {(cur - 1) * PAGE + 1}–{Math.min(cur * PAGE, filtered.length)} / {filtered.length}</span>
      <button className="btn" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>Sau ›</button>
    </div>
  ) : null
  // Tìm ngược: dán link bài đã đăng / mã creative / link SP / tên bài -> ra các bài khớp và link sản phẩm mua hàng
  const normUrl = (u: string) => u.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '')
  const qn = normUrl(q)
  const found = qn.length < 3 ? [] : allPosts.filter(([, p]) => {
    const hay = [p.url && normUrl(p.url), p.buyUrl && normUrl(p.buyUrl), p.creative, p.title, p.productName].filter(Boolean).map((x) => String(x).toLowerCase())
    return hay.some((h) => h.includes(qn) || (p.url ? qn.includes(normUrl(p.url)) : false) || (p.buyUrl ? qn.includes(normUrl(p.buyUrl)) : false))
  })
  const opened = openId ? allPosts.find(([k, p]) => k + p.id === openId) : undefined
  const patchPost = (k: ChannelKey, id: string, patch: Partial<Post>) =>
    setChannel(k, { posts: store.social[k].posts.map((x) => (x.id === id ? { ...x, ...patch } : x)) })

  // Ngày mặc định là hôm nay: mở chi tiết bài chưa có ngày thì tự điền ngày hôm nay
  const today = new Date().toLocaleDateString('en-CA')
  useEffect(() => {
    if (!opened) return
    const [k, p] = opened
    if (!p.date) patchPost(k, p.id, { date: today })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId])

  // Mở tab Social: tự đồng bộ các bài đang "Đã lên lịch" với Zernio
  // Sau khi bấm Đăng ngay: hỏi lại Zernio sau vài giây (dùng bản syncZernio mới nhất, không dùng store cũ) để bài chuyển "Đã đăng" + link mà không phải bấm tay.
  const syncRef = useRef(syncZernio)
  syncRef.current = syncZernio
  const afterSend = () => { for (const ms of [4000, 12000, 30000]) setTimeout(() => { void syncRef.current(true) }, ms) }
  useEffect(() => { void syncZernio(true) }, [store.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const channelCard = (k: ChannelKey) => {
    const c = store.social[k]
    const open = !!more[k]
    return (
              <div className="ch">
                <header>
                  <b>{CHANNELS[k]}</b>
                </header>
                {c.url
                  ? <p><a href={c.url} target="_blank" rel="noreferrer">{c.url}</a></p>
                  : <p className="note">Chưa có link kênh.</p>}
                <div><button className="btn" aria-expanded={open} onClick={() => setMore({ ...more, [k]: !open })}>{open ? 'Thu gọn' : 'Xem thêm'}</button></div>
                {open && <>
                <div className="grid2 chinfo">
                  {([['name', 'Tên kênh'], ['handle', 'Handle / ID'], ['url', 'Link kênh'], ['email', 'Email'], ['category', 'Danh mục']] as const).map(([f, label]) => (
                    <Field key={k + f} label={label}>
                      <input aria-label={`${label} ${CHANNELS[k]}`} defaultValue={c[f] ?? ''} placeholder="Chưa có"
                        onBlur={(e) => { if (e.target.value.trim() !== (c[f] ?? '')) setChannel(k, { [f]: e.target.value.trim() }) }} />
                    </Field>
                  ))}
                </div>
                <Field label="Mô tả / bio">
                  <textarea key={k + 'description'} rows={2} aria-label={`Mô tả ${CHANNELS[k]}`} defaultValue={c.description ?? ''} placeholder="Chưa có"
                    onBlur={(e) => { if (e.target.value.trim() !== (c.description ?? '')) setChannel(k, { description: e.target.value.trim() }) }} />
                </Field>
                {c.note && <p className="note full">{c.note}</p>}
                </>}
              </div>
    )
  }

  return (
    <>
      <div className="card">
        <h2>Tổng hợp bài ({filtered.length}{filter !== 'all' ? `/${allPosts.length}` : ''})</h2>
        <div className="chips" role="group" aria-label="Lọc theo kênh">
          {(Object.keys(CHANNELS) as ChannelKey[]).map((k) => (
            <button key={k} className={'chip' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>
              {CHANNELS[k]} ({store.social[k].posts.length})
            </button>
          ))}
          <button className={'chip' + (filter === 'all' ? ' on' : '')} onClick={() => setFilter('all')}>Tất cả ({allPosts.length})</button>
          <button className="btn" onClick={() => void syncZernio()}>Đồng bộ trạng thái Zernio</button>
        </div>
        <div className="bar" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '6px 0' }}>
          <label>Sắp xếp <select value={sortKey} onChange={(e) => { setSortKey(e.target.value as typeof sortKey); setPage(1) }}>
            <option value="id">ID creative (Draft lên trước)</option><option value="date">Ngày đăng / dự kiến</option><option value="status">Trạng thái</option><option value="title">Tên bài</option>
          </select></label>
          <button className="btn" onClick={() => { setSortDir(sortDir === 'asc' ? 'desc' : 'asc'); setPage(1) }} title="Đổi chiều sắp xếp">{sortDir === 'asc' ? '▲ Tăng dần' : '▼ Giảm dần'}</button>
          <label>Trạng thái <select value={stF} onChange={(e) => { setStF(e.target.value as PostStatus | 'all'); setPage(1) }}>
            <option value="all">Tất cả</option>{STATUS_ORDER.map((x) => <option key={x} value={x}>{x}</option>)}
          </select></label>
          <label>Creative <select value={crF} onChange={(e) => { setCrF(e.target.value as typeof crF); setPage(1) }}>
            <option value="all">Tất cả</option><option value="draft">Draft</option><option value="official">Chính thức</option>
          </select></label>
          <label>Ngày <select value={dateF} onChange={(e) => { setDateF(e.target.value as typeof dateF); setPage(1) }}>
            <option value="all">Tất cả</option><option value="hasdate">Đã có ngày</option><option value="nodate">Chưa có ngày</option>
          </select></label>
          {(stF !== 'all' || crF !== 'all' || dateF !== 'all' || sortKey !== 'id' || sortDir !== 'desc') && <button className="btn" onClick={() => { setStF('all'); setCrF('all'); setDateF('all'); setSortKey('id'); setSortDir('desc'); setPage(1) }}>Đặt lại</button>}
        </div>
        {syncMsg && <p className="note" role="status">{syncMsg}</p>}
        <div className="card" style={{ margin: '8px 0' }}>
          <input aria-label="Tìm bài theo link bài đã đăng, creative hoặc link sản phẩm" placeholder="Dán link bài đã đăng / mã creative / link sản phẩm để tìm bài và link mua hàng…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%' }} />
          {qn.length >= 3 && (found.length === 0 ? <p className="note">Không có bài nào khớp (chỉ tìm trong store này; bài chưa có link đã đăng thì tìm theo mã creative hoặc tên bài).</p> : (
            <table className="sp"><thead><tr><th>Bài</th><th>Kênh</th><th>Link bài đã đăng</th><th>Link sản phẩm mua hàng</th></tr></thead><tbody>
              {found.slice(0, 20).map(([k, p]) => (
                <tr key={'f' + k + p.id}>
                  <td><button className="btn" onClick={() => setOpenId(k + p.id)}>{p.creative ?? p.title}</button></td>
                  <td>{CHANNELS[k]}</td>
                  <td>{p.url ? <a href={p.url} target="_blank" rel="noreferrer">{p.url}</a> : <span className="note">—</span>}</td>
                  <td>{p.buyUrl ? <a href={p.buyUrl} target="_blank" rel="noreferrer">{p.buyUrl}</a> : <span className="note">Chưa có</span>}</td>
                </tr>
              ))}
            </tbody></table>
          ))}
        </div>
        {filter !== 'all' && channelCard(filter)}
        {filtered.length === 0 ? <p className="note">Chưa có bài nào.</p> : (
          <div className="scroll">
            <p className="sp-sum"><b>{filtered.filter(([, p]) => p.status === 'Đã đăng').length}</b> / {filtered.length} bài đã đăng</p>
            <table className="sp">
              <thead><tr>{sortTh('id', 'Bài (ID)')}{filter === 'all' && <th>Kênh</th>}{sortTh('status', 'Trạng thái')}{sortTh('date', 'Ngày đăng / dự kiến')}<th>Thao tác</th></tr></thead>
              <tbody>
                {shown.map(([k, p]) => (
                  <tr key={k + p.id} className={p.status === 'Đã đăng' ? 'posted' : ''}>
                    <td data-label="Bài">
                      <div className="sp-post">
                        <Thumb src={p.media} />
                        <div className="sp-txt">
                          <b>{p.title}{isDraftPost(p.creative) && <> <Pill tone="warn">Draft</Pill></>}</b>
                          {p.caption && <span className="sp-cap">{p.caption.replace(/\s+/g, ' ')}</span>}
                        </div>
                      </div>
                    </td>
                    {filter === 'all' && <td data-label="Kênh">{CHANNELS[k]}</td>}
                    <td data-label="Trạng thái">{p.status === 'Đã đăng' ? <span className="sp-done">✓ Đã đăng</span> : <Pill tone={p.status === 'Đã lên lịch' ? 'warn' : 'idle'}>{p.status}</Pill>}</td>
                    <td className="note" data-label="Ngày" style={{ whiteSpace: 'nowrap' }}>{p.date ? (p.status === 'Đã đăng' ? p.date : `dự kiến ${p.date}`) : 'chưa có ngày'}</td>
                    <td data-label="Thao tác">
                      <div className="sp-act">
                        <button className="ib" title="Làm việc với bài này (input, output, đăng)" aria-label={`Mở bài ${p.title}`} onClick={() => setOpenId(k + p.id)}>
                          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                        </button>
                        {p.url && <a className="ib" title="Mở bài đã đăng" aria-label="Mở bài đã đăng" href={p.url} target="_blank" rel="noreferrer">
                          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>
                        </a>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pager}
          </div>
        )}
      </div>
      {opened && (() => {
        const [k, p] = opened
        const inp = postInput(store, p)
        const posted = p.status === 'Đã đăng'
        const tone = p.status === 'Đã đăng' ? 'ok' : p.status === 'Đã lên lịch' ? 'warn' : 'idle'
        const edit = (f: 'title' | 'ytTitle' | 'caption' | 'hashtags' | 'note' | 'url' | 'date' | 'file', v: string) => {
          if (v.trim() !== ((p[f] as string | undefined) ?? '')) patchPost(k, p.id, { [f]: v.trim() })
        }
        const copy = (t?: string) => { try { void navigator.clipboard.writeText(t ?? '') } catch { /* bỏ qua */ } }
        return (
          <Modal wide title={`${CHANNELS[k]} · ${p.title}`} onClose={() => setOpenId(null)}>
            <div className="pd-head">
              <span className="note">{CHANNELS[k]} · {p.format}</span>
              {posted ? <span className="sp-done">✓ Đã đăng</span> : <Pill tone={tone}>{p.status}</Pill>}
              <button className="btn" onClick={() => setOpenId(null)}>Đóng</button>
            </div>
            {posted && (
              <div className="pd-posted" role="status">
                <b>✓ Đã đăng{p.date ? ` ngày ${p.date.split('-').reverse().join('/')}` : ''}</b>
                {p.url ? <a href={p.url} target="_blank" rel="noreferrer">Mở bài đã đăng ↗</a> : <span>Chưa có link bài, dán vào ô "Link bài đã đăng" bên dưới.</span>}
              </div>
            )}
            <div className="pd" key={k + p.id}>
              <section className="pd-col">
                <h3>1 · Input <span className="note">đầu vào dùng để làm bài</span></h3>
                <Field label="Tên bài"><input defaultValue={p.title} onBlur={(e) => edit('title', e.target.value)} /></Field>
                {inp.creative && <p className="note full">Creative nguồn: <b>{inp.creative.id}</b> · {inp.creative.status} · cổng {inp.creative.gate}{inp.creative.step ? ` · ${inp.creative.step}` : ''}{inp.creative.flowName ? ` · Flow: ${inp.creative.flowName}` : ''}{inp.creative.agent ? ` · Agent gen: ${inp.creative.agent}` : ''}</p>}
                {inp.empty
                  ? <p className="note">Chưa có dữ liệu nguồn tạo, config, prompt hay reference cho bài này trong store hub.</p>
                  : <Kit kit={inp.kit} />}
                <Field label="File gốc (đường dẫn)"><input defaultValue={p.file ?? ''} placeholder="Chưa có" onBlur={(e) => edit('file', e.target.value)} /></Field>
                <Field label="Ghi chú nguồn"><textarea rows={5} defaultValue={p.note ?? ''} placeholder="Chưa có" onBlur={(e) => edit('note', e.target.value)} /></Field>
              </section>
              <section className="pd-col">
                <h3>2 · Output <span className="note">nội dung sẽ đăng</span></h3>
                {p.media ? <Media src={p.media} drive /> : <p className="note">Chưa có video.</p>}
                {k === 'YT' && <Field label="Title YouTube (tối đa 100 ký tự)"><input maxLength={100} defaultValue={p.ytTitle ?? ''} placeholder="Chưa có" onBlur={(e) => edit('ytTitle', e.target.value)} /></Field>}
                <Field label="Caption + hashtag">
                  <textarea rows={12} defaultValue={[p.caption, p.hashtags].filter(Boolean).join('\n\n')} placeholder="Chưa có"
                    onBlur={(e) => { const v = e.target.value.trim(); if (v !== [p.caption, p.hashtags].filter(Boolean).join('\n\n')) patchPost(k, p.id, { caption: v, hashtags: '' }) }} />
                </Field>
              </section>
              <section className={`pd-col${posted ? ' posted' : ''}`}>
                <h3>3 · Action <span className="note">đăng và quản lý</span></h3>
                <Field label="Trạng thái">
                  <select value={p.status} onChange={(e) => patchPost(k, p.id, { status: e.target.value as PostStatus })}>
                    <option>Chưa đăng</option><option>Đã tạo</option><option>Đã lên lịch</option><option>Đã đăng</option>
                  </select>
                </Field>
                <Field label="Ngày (đăng hoặc dự kiến)"><input key={`d-${p.date ?? ''}`} type="date" defaultValue={p.date ?? ''} onBlur={(e) => edit('date', e.target.value)} /></Field>
                <Field label="Link bài đã đăng"><input key={`u-${p.url ?? ''}`} defaultValue={p.url} placeholder="https://" onBlur={(e) => edit('url', e.target.value)} /></Field>
                <Field label={`Link sản phẩm mua hàng${p.productName ? ` · ${p.productName}` : ''}`}>
                  {p.buyUrl ? <a href={p.buyUrl} target="_blank" rel="noreferrer">{p.buyUrl}</a> : <span className="note">Chưa có (trống nếu chưa gắn sản phẩm hoặc store chưa có domain Shopify)</span>}
                </Field>
                <div className="pd-actions">
                  {(() => {
                    const z = <ZernioSend channel={k} post={p} store={store} onSent={(url, zid) => patchPost(k, p.id, { ...(url ? { url } : {}), ...(zid ? { zernioId: zid } : {}), status: 'Đã lên lịch' })} onPosted={(url, zid) => patchPost(k, p.id, { url, ...(zid ? { zernioId: zid } : {}), status: 'Đã đăng', date: new Date().toISOString().slice(0, 10) })} onAfter={afterSend} />
                    // Đã đăng: gập khu gửi Zernio lại để tránh bấm đăng lần hai
                    return posted ? <details className="more"><summary>Đăng lại lên Zernio (bài đã đăng rồi)</summary>{z}</details> : z
                  })()}
                  {p.url && <a className="btn" href={p.url} target="_blank" rel="noreferrer">Mở bài đã đăng</a>}
                  <button className="btn" onClick={() => copy([p.caption, p.hashtags].filter(Boolean).join('\n\n'))}>Sao chép caption + hashtag</button>
                  <button className="btn bad" onClick={() => { if (window.confirm(`Xóa bài "${p.title}"?`)) { setChannel(k, { posts: store.social[k].posts.filter((x) => x.id !== p.id) }); setOpenId(null) } }}>Xóa bài</button>
                </div>
                <p className="note">Sửa ô nào xong bấm ra ngoài là lưu.</p>
              </section>
            </div>
          </Modal>
        )
      })()}
      {adding && <PostForm channel={adding} onSave={(p) => addPost(adding, p)} onClose={() => setAdding(null)} />}
    </>
  )
}

function Thumb({ src: raw }: { src?: string | string[] }) {
  // media của bài có thể là một đường dẫn hoặc danh sách (copy từ video.media); lấy phần tử đầu
  const src = Array.isArray(raw) ? raw.find((x) => typeof x === 'string' && x) : typeof raw === 'string' ? raw : undefined
  const [dur, setDur] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [posterBad, setPosterBad] = useState(false)
  if (!src) return <div className="sp-thumb none">Chưa có</div>
  const url = src
  const dId = src.match(/drive\.google\.com\/file\/d\/([^/?]+)/)?.[1] ?? driveIdOf(src)
  if (dId && /drive\.google\.com\/file\/d\//.test(src)) return (
    <>
      <div className="sp-thumb" onClick={() => setPlaying(true)} title="Bấm để xem video (tỉ lệ 9:16)">
        {!posterBad ? <img referrerPolicy="no-referrer" loading="lazy" src={driveImage(dId, 240)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} onError={() => setPosterBad(true)} /> : null}
        <span className="play" aria-hidden>▶</span>
      </div>
      {playing && <Modal title="Video" onClose={() => setPlaying(false)}>
        <iframe title="Video trên Drive" src={src} allow="autoplay; encrypted-media" allowFullScreen style={{ display: 'block', margin: '0 auto', height: 'min(72vh, 640px)', aspectRatio: '9 / 16', maxWidth: '100%', border: 0, background: '#111' }} />
        <div className="rowact"><a className="btn" href={`https://drive.google.com/uc?export=download&id=${dId}`} target="_blank" rel="noreferrer">⬇ Tải video về máy</a><a className="btn" href={`https://drive.google.com/file/d/${dId}/view`} target="_blank" rel="noreferrer">Mở trên Drive</a><button className="btn" onClick={() => setPlaying(false)}>Đóng</button></div>
      </Modal>}
    </>
  )
  const fmt = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(Math.round(n % 60)).padStart(2, '0')}`
  return (
    <div className="sp-thumb" onClick={(e) => { const v = e.currentTarget.querySelector('video'); if (!v) return; if (v.paused) void v.play(); else v.pause() }}>
      <video src={`${url}#t=0.1`} muted playsInline preload="metadata" onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
      {dur > 0 && <i>{fmt(dur)}</i>}
      {!playing && <span className="play" aria-hidden>▶</span>}
    </div>
  )
}

function PostForm({ channel, onSave, onClose }: { channel: ChannelKey; onSave: (p: Post) => void; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [format, setFormat] = useState<PostFormat>('Video ngắn')
  const [status, setStatus] = useState<PostStatus>('Chưa đăng')
  const [url, setUrl] = useState('')

  return (
    <Modal title={`Thêm bài · ${CHANNELS[channel]}`} onClose={onClose}>
      <Field label="Tên bài"><input id="p-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: KAN80-FB-01" /></Field>
      <div className="grid2">
        <Field label="Định dạng">
          <select id="p-format" value={format} onChange={(e) => setFormat(e.target.value as PostFormat)}>
            <option>Video ngắn</option><option>Video dài</option><option>Ảnh</option><option>Bài viết</option>
          </select>
        </Field>
        <Field label="Trạng thái">
          <select id="p-status" value={status} onChange={(e) => setStatus(e.target.value as PostStatus)}>
            <option>Chưa đăng</option><option>Đã tạo</option><option>Đã lên lịch</option><option>Đã đăng</option>
          </select>
        </Field>
      </div>
      <Field label="Link bài (nếu đã đăng)"><input id="p-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" /></Field>
      <div className="rowact">
        <button className="btn pri" onClick={() => onSave({ id: uid(), title: title.trim() || '(chưa đặt tên)', format, status, url: url.trim() })}>Thêm</button>
        <button className="btn" onClick={onClose}>Hủy</button>
      </div>
    </Modal>
  )
}

interface ZPost { _id: string; content?: string; mediaItems?: { url: string }[]; platforms?: { platform: string; status?: string; platformPostUrl?: string; publishedAt?: string }[] }
const PLATFORM: Record<ChannelKey, string> = { FB: 'facebook', IG: 'instagram', TT: 'tiktok', YT: 'youtube' }
/** Caption + hashtag gửi lên Zernio: link store có UTM (utm_source = kênh, utm_campaign = mã creative, utm_content = id bài). */
const postText = (p: Post, k: ChannelKey) => withUtm([p.caption, p.hashtags].filter(Boolean).join('\n\n'), { source: PLATFORM[k], campaign: p.creative || p.id, content: p.dbId || p.id })
interface ZAccount { _id: string; platform: string; username?: string; displayName?: string }

const norm = (t?: string) => (t ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
// Tài khoản Zernio thuộc store này: tên/username chứa tên store hoặc handle của kênh (không fallback sang store khác)
function belongsToStore(a: ZAccount, store: Store, channel: ChannelKey): boolean {
  const names = [norm(store.name), norm(store.social[channel].handle?.replace(/^@/, '').split(/\s/)[0])].filter((x) => x.length >= 4)
  const have = [norm(a.displayName), norm(a.username)]
  return names.some((n) => have.some((h) => h && (h.includes(n) || n.includes(h))))
}

function ZernioSend({ channel, post, store, onSent, onPosted, onAfter }: { channel: ChannelKey; post: Post; store: Store; onSent: (url?: string, zernioId?: string) => void; onPosted: (url: string, zernioId?: string) => void; onAfter?: () => void }) {
  const [accounts, setAccounts] = useState<ZAccount[] | null>(null)
  const [err, setErr] = useState('')
  const [accountId, setAccountId] = useState('')
  const [mode, setMode] = useState<'draft' | 'schedule' | 'now'>('now')
  const [when, setWhen] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    let live = true
    fetch(`/zernio/accounts?store=${encodeURIComponent(store.id)}`).then((r) => r.json()).then((j) => {
      if (!live) return
      if (j.error) { setErr(typeof j.error === 'string' ? j.error : JSON.stringify(j.error)); return }
      const list = ((j.accounts ?? []) as ZAccount[]).filter((a) => a.platform === PLATFORM[channel] && belongsToStore(a, store, channel))
      setAccounts(list)
      if (list[0]) setAccountId(list[0]._id)
    }).catch((e) => live && setErr(String(e)))
    return () => { live = false }
  }, [channel, store])

  const send = async () => {
    const acc = accounts?.find((a) => a._id === accountId)
    // Link store trong caption được gắn UTM theo kênh + mã creative (Amin 11/12/2026); caption lưu trong DB giữ nguyên.
    const text = postText(post, channel)
    const noLink = !hasStoreLink(text) ? '\n\n⚠ Caption không có link store: khách không bấm được vào trang mua, và không đo được bài này mang về bao nhiêu khách.' : ''
    const label = mode === 'draft' ? 'lưu NHÁP (chưa đăng)' : mode === 'now' ? 'ĐĂNG NGAY, CÔNG KHAI, không hoàn tác được từ đây' : `HẸN GIỜ ${when}`
    if (!text.trim() && !post.media) { setMsg('Bài chưa có caption hay video.'); return }
    if (mode === 'schedule' && !when) { setMsg('Chọn giờ hẹn.'); return }
    if (!window.confirm(`Gửi lên Zernio (${acc?.displayName ?? acc?.username ?? accountId}, ${CHANNELS[channel]}): ${label}\n\nVideo: ${post.media ?? 'không có'}\n\nCaption (đã gắn UTM):\n${text}${noLink}`)) return
    setBusy(true); setMsg('')
    try {
      const r = await fetch('/zernio/publish', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeId: store.id, mediaPath: Array.isArray(post.media) ? post.media.map(pathOfDrive) : post.media ? pathOfDrive(post.media) : post.media, mediaDrive: (Array.isArray(post.media) ? post.media : post.media ? [post.media] : []).map((m) => (m.match(/drive\.google\.com\/file\/d\/([^/?]+)/)?.[1] ?? driveIdOf(m)) ?? '').map((id) => (id ? `https://drive.google.com/file/d/${id}/view` : '')), caption: text, title: (channel === 'YT' && post.ytTitle ? post.ytTitle : post.title).slice(0, 100), platform: PLATFORM[channel], accountId, mode, scheduledFor: when || undefined, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      })
      const j = await r.json()
      if (!r.ok) { setMsg(`Lỗi ${r.status}: ${JSON.stringify(j).slice(0, 400)}`); return }
      if (mode === 'now') {
        const post = (j.post ?? {}) as { status?: string; platforms?: { platformPostUrl?: string; status?: string }[] }
        const link = post.platforms?.find((x) => x.platformPostUrl)?.platformPostUrl ?? (j as { platformPostUrl?: string }).platformPostUrl
        if (r.status === 207 || post.status === 'failed' || post.status === 'partial') { setMsg(`Zernio báo đăng chưa trọn vẹn (${r.status}): ${JSON.stringify(j).slice(0, 400)}`); return }
        setMsg(link ? `Zernio báo đã đăng: ${link}. Hãy mở link kiểm lại.` : `Zernio nhận lệnh đăng (trạng thái ${post.status ?? '?'}), chưa có link. Kiểm trên Page rồi dán link vào ô bên trên.`)
        // Ghi lại NGAY khi Zernio đã nhận lệnh: có link + published thì "Đã đăng"; chưa có link (đang xử lý) thì "Đã lên lịch" kèm zernioId để đồng bộ tự nâng lên "Đã đăng" khi Zernio báo xong. Trước đây chỉ ghi khi đã có link nên phần UI phía trên không đổi.
        const zid = (j as { post?: { _id?: string } }).post?._id
        if (post.status === 'published' && link) onPosted(link, zid)
        else { onSent(link, zid); onAfter?.() }
        return
      }
      setMsg(mode === 'draft' ? 'Đã lưu nháp trên Zernio. Vào dashboard Zernio để xem và đăng.' : 'Đã hẹn giờ trên Zernio.')
      if (mode === 'schedule') onSent(undefined, ((j as { post?: { _id?: string } }).post?._id) ?? undefined)
    } catch (e) { setMsg(String(e)) } finally { setBusy(false) }
  }

  if (err) return <p className="note">Zernio chưa dùng được: {err}</p>
  if (!accounts) return <p className="note">Đang hỏi Zernio…</p>
  if (accounts.length === 0) return <p className="note">Chưa có kênh {CHANNELS[channel]} của store {store.name} trên Zernio (tài khoản phải có tên khớp store). <a href="https://zernio.com/dashboard/connections" target="_blank" rel="noreferrer">Nối kênh</a> rồi mở lại popup.</p>
  return (
    <div className="zsend">
      <Field label="Tài khoản Zernio">
        <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => <option key={a._id} value={a._id}>{a.displayName ?? a.username ?? a._id}</option>)}
        </select>
      </Field>
      <Field label="Cách gửi">
        <select value={mode} onChange={(e) => setMode(e.target.value as 'draft' | 'schedule' | 'now')}>
          <option value="draft">Lưu nháp (an toàn, chưa đăng)</option>
          <option value="schedule">Hẹn giờ đăng</option>
          <option value="now">Đăng ngay (công khai)</option>
        </select>
      </Field>
      {mode === 'schedule' && <Field label="Giờ đăng"><input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>}
      <button className="btn pri" disabled={busy} onClick={send}>{busy ? 'Đang gửi…' : mode === 'now' ? 'Đăng ngay lên Zernio' : 'Gửi lên Zernio'}</button>
      {msg && <p className="note full">{msg}</p>}
    </div>
  )
}
