import type { Store, Video, Post, ChannelKey, Channel, StoreProduct, AssetLedgerRow } from './types'

/**
 * Chuyển dòng các bảng Supabase (project ecom-hub) về đúng hình dạng `Store` mà UI đang dùng (giống store.json).
 * Hàm thuần, không gọi mạng, để dùng chung cho supabaseRepo và script so sánh với store.json.
 * Không đổi UI: mọi trường UI cần đều dựng lại ở đây. Ảnh/video giữ `path_rel` (đường dẫn tương đối từ thư mục working, UI nối `/media/`),
 * riêng ảnh chỉ có URL ngoài (CDN) thì lấy `drive_url`. Supabase không lưu file.
 */

type Row = Record<string, any>
export interface SupabaseRows {
  stores: Row[]
  store_info: Row[]
  products: Row[]
  media_assets: Row[]
  creatives: Row[]
  creative_reviews: Row[]
  social_channels: Row[]
  social_posts: Row[]
  /** Bảng product_sources (link nguồn AliExpress); không bắt buộc. */
  product_sources?: Row[]
}

const CHANNELS: ChannelKey[] = ['FB', 'IG', 'TT', 'YT']
const nn = <T>(v: T | null | undefined): T | undefined => (v === null || v === undefined ? undefined : v)
function clean<T extends Record<string, unknown>>(o: T): T {
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]
  return o
}
const group = (arr: Row[], k: string): Record<string, Row[]> => {
  const m: Record<string, Row[]> = {}
  for (const r of arr) (m[r[k]] ||= []).push(r)
  return m
}
const natural = new Intl.Collator('en', { numeric: true })
// Nếu bảng có cột `position` thì theo đó (ổn định); chưa có thì giữ thứ tự dòng nhận về.
const byPos = (a: Row, b: Row) => (a.position ?? Infinity) - (b.position ?? Infinity) || 0
const ord = (arr: Row[]) => (arr.some((r) => r.position != null) ? arr.slice().sort(byPos) : arr)

// Id trong Supabase đã đổi tiền tố store (heartbond-150-04 → HB-150-04). Dựng lại id cũ mà UI/dữ liệu khác đang tham chiếu.
const reId = (id: string, code: string, storeId: string, tail: RegExp): string => {
  const m = id.match(new RegExp('^' + code + '-(.+)$'))
  return m && tail.test(m[1]) ? `${storeId}-${m[1]}` : id
}
const creativeId = (id: string, code: string, storeId: string) => reId(id, code, storeId, /^\d+-\d+$/)
const postId = (id: string, code: string, storeId: string) => reId(id, code, storeId, /^\d+-\d+-.+$/)

export function buildStores(rows: SupabaseRows): Store[] {
  for (const k of ['products', 'creatives', 'social_posts', 'creative_reviews', 'media_assets'] as const) rows = { ...rows, [k]: ord(rows[k]) }
  const info = group(rows.store_info, 'store_id')
  const prods = group(rows.products, 'store_id')
  const cres = group(rows.creatives, 'store_id')
  const posts = group(rows.social_posts, 'store_id')
  const chans = group(rows.social_channels, 'store_id')
  const reviews = group(rows.creative_reviews, 'creative_id')
  const media: Record<string, Row[]> = {}
  for (const m of rows.media_assets) (media[m.owner_type + ':' + m.owner_id] ||= []).push(m)
  const prodById = new Map(rows.products.map((r) => [r.id, r]))
  const creById = new Map(rows.creatives.map((r) => [r.id, r]))
  const owned = (type: string, id: string) => (media[type + ':' + id] ?? []).slice().sort((a, b) => byPos(a, b) || natural.compare(a.path_rel ?? a.drive_url ?? '', b.path_rel ?? b.drive_url ?? ''))

  return rows.stores
    .slice()
    .sort((a, b) => (a.extra?.order ?? 0) - (b.extra?.order ?? 0))
    .map((s): Store => {
      const sid: string = s.legacy_id ?? s.id
      const cid = (id: string) => creativeId(id, s.code, sid)

      const mkCreative = (c: Row): Video => {
        const rv = (reviews[c.id] ?? []).map((r) => clean({ id: String(r.id).split(':').pop(), label: r.label, kind: r.kind, by: r.by, date: r.date, headline: r.headline, full: r.full_lines, file: r.file, note: nn(r.note) }))
        return clean({
          id: cid(c.id),
          title: c.title, status: c.status, gate: c.gate,
          statusEnum: nn(c.status_enum), statusNote: nn(c.status_note), kind: nn(c.kind), variantNote: nn(c.variant_note), approvedBy: nn(c.approved_by),
          angle: nn(c.angle), format: nn(c.format), hook: nn(c.hook), step: nn(c.step), note: nn(c.note),
          media: nn(c.media), last_updated: nn(c.last_updated),
          kit: nn(c.kit), flow: nn(c.flow), flowName: nn(c.flow_name), flowDesc: nn(c.flow_desc), flowNote: nn(c.flow_note), agent: nn(c.agent),
          gateChecks: nn(c.gate_checks), gates: nn(c.gates), flowChecks: nn(c.flow_checks),
          // Video.draft: bỏ trường thì UI tự suy từ việc chưa có video; DB chỉ có true/false nên false thì để trống
          draft: c.draft ? true : undefined,
          brief: nn(c.brief), inputs: nn(c.inputs), readiness: nn(c.readiness), evaluation: nn(c.evaluation), verdict: nn(c.verdict), cost: nn(c.cost),
          reviews: rv.length ? rv : undefined,
          ...(c.extra ?? {}),
        }) as unknown as Video
      }
      const all = cres[s.id] ?? []
      const creative = all.filter((c) => c.is_active).map(mkCreative)
      const archive = all.filter((c) => !c.is_active).map(mkCreative)

      const aliSrc = new Map<string, string>()
      for (const r of (rows.product_sources ?? []).slice().sort((a, b) => Number(!!a.is_primary) - Number(!!b.is_primary))) if (r.url && /aliexpress/i.test(`${r.platform ?? ''} ${r.url}`)) aliSrc.set(r.product_id, r.url)
      const cjSrc = new Map<string, string>()
      const amzSrc = new Map<string, string>()
      for (const r of rows.product_sources ?? []) {
        if (!r.url) continue
        if (/cjdropshipping/i.test(`${r.platform ?? ''} ${r.url}`)) cjSrc.set(r.product_id, r.url)
        else if (/amazon/i.test(`${r.platform ?? ''} ${r.url}`)) amzSrc.set(r.product_id, r.url)
      }
      const mkProduct = (p: Row): StoreProduct => {
        const ms = owned('product', p.id)
        const detail = ms.find((m) => m.kind === 'doc' && /\.html?$/i.test(m.path_rel ?? ''))
        const images = ms
          .filter((m) => m !== detail && m.role !== 'ref-competitor')
          .map((m) => ({ path: m.path_rel ?? m.drive_url, role: m.role, label: m.notes }))
        const refm = ms.find((m) => m.role === 'ref-competitor')
        const md = p.margin_detail ?? {}
        return clean({
          id: p.legacy_id ?? p.id, real_id: p.id, code: nn(p.legacy_code), name: p.name, slug: nn(p.slug), images,
          ref_image: refm ? { path: refm.path_rel ?? refm.drive_url, label: refm.notes } : undefined,
          price_sell_usd: nn(p.price_sell_usd), compare_at_usd: nn(p.compare_at_price_usd) == null ? undefined : Number(p.compare_at_price_usd),
          ali_link: nn(p.extra?.reference?.ali_url) || aliSrc.get(p.id), cj_link: cjSrc.get(p.id), amazon_link: amzSrc.get(p.id), cost_ref_usd: nn(p.cost_ref_usd), cost_note: nn(p.cost_note),
          margin: { usd: nn(p.margin_usd), pct: nn(p.margin_pct), ...md },
          summary: nn(p.summary), description: nn(p.description), audience: nn(p.audience), usage: nn(p.usage),
          claims_ok: nn(p.claims_ok), claims_no: nn(p.claims_no), specs: nn(p.specs),
          reference: nn(p.extra?.reference), risks: nn(p.risks), price_rationale: nn(p.price_rationale), image_status: nn(p.image_status),
          detail_path: nn(p.detail_path) ?? detail?.path_rel ?? undefined,
          hero: nn(p.extra?.hero), draft: p.is_draft ? true : undefined, draft_note: nn(p.extra?.draft_note),
          fit: nn(p.extra?.fit),
        }) as unknown as StoreProduct
      }

      const social = {} as Record<ChannelKey, Channel>
      for (const k of CHANNELS) {
        const ch = (chans[s.id] ?? []).find((c) => c.platform === k)
        const ps = (posts[s.id] ?? []).filter((p) => p.platform === k).map((p): Post => {
          const e = p.extra ?? {}
          // Link mua hàng của SP mà bài này bán: ưu tiên extra.buy_url (hardcode), không có thì ghép domain Shopify của store + handle SP (qua creative.product_id); thiếu thì để trống
          const prod = prodById.get(creById.get(p.creative_id)?.product_id)
          const handle = nn(prod?.slug) ?? nn(prod?.extra?.reference?.shopify_handle)
          const buyUrl = (e.buy_url || undefined) ?? (s.shopify_url && handle ? `${String(s.shopify_url).replace(/\/+$/, '')}/products/${handle}` : undefined)
          return clean({
            buyUrl, productName: nn(prod?.name),
            id: postId(p.id, s.code, sid), title: p.title, format: p.format, status: p.status, url: nn(p.url),
            date: (p.posted_at ?? p.scheduled_at ? String(p.posted_at ?? p.scheduled_at).slice(0, 10) : undefined) ?? e.date_raw ?? undefined, dbId: p.id, note: nn(p.note), file: nn(e.file), media: nn(e.media), caption: nn(p.caption), hashtags: nn(p.hashtags),
            creative: p.creative_id ? cid(p.creative_id) : nn(e.creative_old), ytTitle: nn(p.yt_title), zernioId: nn(p.zernio_id), kit: nn(p.kit),
            legacy_id: nn(e.legacy_id), draft: nn(e.draft),
          }) as unknown as Post
        })
        social[k] = clean({
          status: ch?.status ?? 'Chưa tạo', posts: ps, note: nn(ch?.note), name: nn(ch?.name), handle: nn(ch?.handle), url: nn(ch?.url),
          description: nn(ch?.description), email: nn(ch?.email), category: nn(ch?.category),
        }) as unknown as Channel
      }

      const ledger: AssetLedgerRow[] = owned('ledger', s.code).map((m) => clean({
        asset_id: m.extra?.asset_id ?? m.id, type: m.kind ?? 'asset', description: m.notes, file_path: nn(m.extra?.file_path ?? m.path_rel),
        source_type: m.source_type, source_ref: nn(m.source_ref), rights_status: m.rights_status, status: m.ledger_status,
        flow: nn(m.extra?.flow), used_in_video: nn(m.extra?.used_in_video), notes: nn(m.extra?.ledger_notes),
      }) as unknown as AssetLedgerRow)
      const refs = owned('store', s.code).filter((m) => m.role === 'product_ref').map((m) => ({ src: m.path_rel ?? m.drive_url, label: m.notes }))
      const avatar = s.extra?.avatar_path ?? owned('store', s.code).find((m) => m.role === 'avatar')?.path_rel

      return clean({
        id: sid, name: s.name, product: s.product ?? '', jira: s.jira_key ?? '', market: s.market, status: s.status, email: s.email ?? '', domain: s.domain ?? '',
        updated: s.extra?.updated ?? String(s.updated_at).slice(0, 10), seedRev: nn(s.seed_rev), note: s.note ?? '',
        positioning: nn(s.extra?.positioning), creative_theme: nn(s.extra?.creative_theme),
        director_profile: nn(s.extra?.director_profile),
        avatar: nn(avatar), productImages: refs.length ? refs : undefined,
        productInfo: (info[s.id] ?? []).slice().sort((a, b) => a.n - b.n).map((r) => ({ n: r.n, group: r.group_name, name: r.name, value: r.value, evidence: r.evidence ?? '', source: r.source ?? '', date: r.date ?? '' })),
        products: (prods[s.id] ?? []).map(mkProduct),
        creative, creativeArchive: archive.length ? archive : undefined,
        social, tasks: nn(s.extra?.tasks), assetLedger: ledger.length ? ledger : undefined,
      }) as unknown as Store
    })
}
