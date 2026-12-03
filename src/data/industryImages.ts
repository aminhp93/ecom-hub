// Ảnh nền cho thẻ ngành ở tab "Ngành đang đề xuất" (Market Research).
// Nguồn: Unsplash (Unsplash License: dùng miễn phí cả thương mại, không bắt buộc ghi nguồn; ghi nguồn để truy vết). Đã kiểm trang ảnh 2026-11-18,
// mỗi ảnh là "Free Photo" (không phải Unsplash+). Ảnh nhúng trực tiếp từ images.unsplash.com, không lưu trong repo.
// Khớp theo tên ngành lấy từ tài liệu canonical (5-insight-nhu-cau-lap-lai.md).
import { useEffect, useState } from 'react'
import { sbGet } from './sb'
export interface IndustryImage { match: RegExp; photo: string; page: string; by: string; alt: string }

/** Danh sách ảnh ngành từ bảng Supabase `industry_images` (không hardcode). Nạp một lần, dùng chung. */
let LIST: IndustryImage[] = []
let loading: Promise<void> | null = null
const load = () => (loading ??= sbGet<{ match_pattern: string; flags: string; photo: string; page: string; by_name: string; alt: string }>('industry_images?select=*&order=position.asc')
  .then((rows) => { LIST = rows.map((r) => ({ match: new RegExp(r.match_pattern, r.flags), photo: r.photo, page: r.page, by: r.by_name, alt: r.alt })) })
  .catch(() => { loading = null }))
/** Gọi trong component dùng imageFor để render lại khi ảnh đã nạp. */
export function useIndustryImages(): void {
  const [, set] = useState(0)
  useEffect(() => { void load().then(() => set((n) => n + 1)) }, [])
}
export const imageFor = (name: string): IndustryImage | undefined => LIST.find((i) => i.match.test(name))
export const imageUrl = (i: IndustryImage, w: number): string => `https://images.unsplash.com/${i.photo}?auto=format&fit=crop&w=${w}&q=70`
