import type { Video, GenKit, Post, Store } from './types'

// Đầu vào của bài đăng: lấy từ chính bài (kit) nếu có, không thì từ creative cùng mã (WhiskerWall: A1 -> PT1-A1; AquaNest: video-04 -> R7-V04),
// (kit nằm ở Supabase: creatives.kit, social_posts.kit). Chỉ ghi điều có trong dữ liệu/nguồn; thiếu thì để trống để UI ghi "Chưa có".

export function findCreative(store: Store, post: Post): Video | undefined {
  if (post.creative) return store.creative.find((c) => c.id === post.creative)
  const suffix = post.id.split('-').pop()
  const num = /video-(\d+)/.exec(post.media ?? '')?.[1]
  return store.creative.find((c) => (num ? c.id === `R7-V${num}` : c.id.split('-').pop() === suffix))
}

export interface PostInput { kit: GenKit; creative?: Video; empty: boolean }

export function postInput(store: Store, post: Post): PostInput {
  const creative = findCreative(store, post)
  const base: GenKit = { ...(creative?.kit ?? {}), ...(post.kit ?? {}) }
  const kit: GenKit = { ...base }
  if (!kit.tool && creative?.note) {
    const m = /Nguồn: ([^;]+)/.exec(creative.note)
    if (m) kit.tool = m[1].trim()
    if (!kit.config) kit.config = creative.note.replace(/^Nguồn: [^;]+;?\s*/, '')
  }
  const empty = !kit.tool && !kit.config && !kit.prompt && !kit.referenceVideo?.length && !kit.character?.length && !kit.product?.length
  return { kit, creative, empty }
}
