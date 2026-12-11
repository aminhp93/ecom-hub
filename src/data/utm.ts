/** Gắn UTM vào link store trong caption khi đăng qua Zernio (Amin 11/12/2026).
 *  Mục đích: biết creative nào mang khách về store (Shopify đọc utm_campaign / utm_content).
 *  Chỉ đổi link tới domain store; link đã có utm_ thì giữ nguyên. Caption lưu trong Supabase KHÔNG đổi, chỉ bản gửi đi có UTM. */
export const STORE_HOSTS = ['nestboundhome.com']

export interface UtmTags { source: string; medium?: string; campaign: string; content?: string }

/** Link có https:// hoặc viết trần domain store (caption hay ghi "nestboundhome.com/products/..."). */
const URL_RE = /(?:https?:\/\/[^\s<>"')\]]+|\b(?:www\.)?nestboundhome\.com(?:\/[^\s<>"')\]]*)?)/gi
const abs = (m: string) => (/^https?:\/\//i.test(m) ? m : 'https://' + m)

const isStoreHost = (h: string) => STORE_HOSTS.some((s) => h === s || h.endsWith('.' + s) || h.endsWith('.myshopify.com'))

/** Thêm UTM vào một link store. Không phải link store, link hỏng, hoặc đã có utm_ thì trả về nguyên văn. */
export function tagUrl(raw: string, t: UtmTags): string {
  // Dấu câu cuối câu (. , ! ?) không thuộc link
  const trail = raw.match(/[.,!?;:]+$/)?.[0] ?? ''
  const link = trail ? raw.slice(0, -trail.length) : raw
  let u: URL
  try { u = new URL(abs(link)) } catch { return raw }
  if (!isStoreHost(u.hostname.toLowerCase())) return raw
  if ([...u.searchParams.keys()].some((k) => k.toLowerCase().startsWith('utm_'))) return raw
  u.searchParams.set('utm_source', t.source)
  u.searchParams.set('utm_medium', t.medium ?? 'social')
  u.searchParams.set('utm_campaign', t.campaign)
  if (t.content) u.searchParams.set('utm_content', t.content)
  return u.toString() + trail
}

/** Gắn UTM cho mọi link store trong đoạn văn. */
export const withUtm = (text: string, t: UtmTags): string => text.replace(URL_RE, (m) => tagUrl(m, t))

/** Đoạn văn có link store không (để nhắc khi caption không có link mua hàng). */
export const hasStoreLink = (text: string): boolean => (text.match(URL_RE) ?? []).some((m) => {
  try { return isStoreHost(new URL(abs(m.replace(/[.,!?;:]+$/, ''))).hostname.toLowerCase()) } catch { return false }
})
