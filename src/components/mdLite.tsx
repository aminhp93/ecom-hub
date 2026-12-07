import type { ReactNode } from 'react'

// Render markdown nhẹ cho nội dung dài đọc từ database (vd hồ sơ đạo diễn
// trong stores.extra.director_profile): heading ###, quote >, bullet -,
// danh sách số, bảng |...|, **bold**, `code`, đoạn văn. Không dùng lib ngoài.
function inline(text: string, key: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**')) return <strong key={`${key}-${i}`}>{p.slice(2, -2)}</strong>
        if (p.startsWith('`') && p.endsWith('`')) return <code key={`${key}-${i}`}>{p.slice(1, -1)}</code>
        return <span key={`${key}-${i}`}>{p}</span>
      })}
    </>
  )
}

export function renderMd(text: string): ReactNode {
  const lines = text.split('\n')
  const out: ReactNode[] = []
  let i = 0
  let key = 0
  const flushPara = (buf: string[]) => {
    if (!buf.length) return
    out.push(<p key={`p-${key++}`} className="note full">{inline(buf.join(' '), `p-${key}`)}</p>)
  }
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    if (line.trim().startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cells = lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells)
        i++
      }
      if (rows.length) {
        const [head, ...body] = rows
        out.push(
          <div key={`t-${key++}`} className="scroll">
            <table className="rt">
              <thead><tr>{head.map((c, j) => <th key={j}>{inline(c, `th-${key}-${j}`)}</th>)}</tr></thead>
              <tbody>
                {body.map((r, ri) => (
                  <tr key={ri}>{r.map((c, j) => <td key={j}>{inline(c, `td-${key}-${ri}-${j}`)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>,
        )
      }
      continue
    }
    if (/^#{1,4}\s+/.test(line)) {
      out.push(<h3 key={`h-${key++}`}>{inline(line.replace(/^#{1,4}\s+/, ''), `h-${key}`)}</h3>)
      i++; continue
    }
    if (line.trim().startsWith('> ')) {
      out.push(<blockquote key={`q-${key++}`} className="note full">{inline(line.trim().slice(2), `q-${key}`)}</blockquote>)
      i++; continue
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, '')); i++ }
      out.push(<ul key={`u-${key++}`} className="dc-rules">{items.map((t, j) => <li key={j}>{inline(t, `u-${key}-${j}`)}</li>)}</ul>)
      continue
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+[.)]\s+/, '')); i++ }
      out.push(<ol key={`o-${key++}`} className="dc-rules">{items.map((t, j) => <li key={j}>{inline(t, `o-${key}-${j}`)}</li>)}</ol>)
      continue
    }
    const buf: string[] = []
    while (i < lines.length && lines[i].trim() && !/^#{1,4}\s+/.test(lines[i]) && !lines[i].trim().startsWith('|') && !/^\s*[-*]\s+/.test(lines[i]) && !/^\s*\d+[.)]\s+/.test(lines[i]) && !lines[i].trim().startsWith('> ')) {
      buf.push(lines[i].trim()); i++
    }
    flushPara(buf)
  }
  return <>{out}</>
}
