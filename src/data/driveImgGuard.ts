/** Ảnh Drive (lh3.googleusercontent.com) bị Google giới hạn tốc độ khi tải nhiều cùng lúc (lỗi ngẫu nhiên từng ảnh).
 *  Bảo vệ toàn cục: (1) ảnh Drive chỉ tải khi gần vào màn hình (lazy), (2) ảnh lỗi tự thử lại tối đa 5 lần, giãn dần + ngẫu nhiên. */
const isDrive = (s: string | null) => !!s && s.includes('googleusercontent.com/d/')
const MAX = 5

function guard(img: HTMLImageElement) {
  if (img.dataset.dg || !isDrive(img.getAttribute('src'))) return
  img.dataset.dg = '1'
  if (!img.loading || img.loading === 'eager') img.loading = 'lazy'
  img.decoding = 'async'
  img.referrerPolicy = 'no-referrer' // lh3 từ chối ảnh khi có Referer là localhost/web (kiểm 10/12/2026)
}

export function installDriveImgGuard() {
  if (typeof document === 'undefined') return
  document.addEventListener('error', (ev) => {
    const img = ev.target
    if (!(img instanceof HTMLImageElement)) return
    const src = img.getAttribute('src')
    if (!isDrive(src)) return
    const n = Number(img.dataset.dgTry ?? '0')
    if (n >= MAX) return
    img.dataset.dgTry = String(n + 1)
    const wait = 600 * 2 ** n + Math.random() * 800
    window.setTimeout(() => { if (img.isConnected && img.getAttribute('src') === src) { img.removeAttribute('src'); img.setAttribute('src', src as string) } }, wait)
  }, true)
  const scan = (root: ParentNode) => root.querySelectorAll?.('img').forEach((i) => guard(i as HTMLImageElement))
  new MutationObserver((ms) => {
    for (const m of ms) {
      m.addedNodes.forEach((nd) => { if (nd instanceof HTMLImageElement) guard(nd); else if (nd instanceof HTMLElement) scan(nd) })
      if (m.type === 'attributes' && m.target instanceof HTMLImageElement) guard(m.target)
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] })
}
