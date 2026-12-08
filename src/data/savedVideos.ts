/**
 * Đọc bảng saved_videos từ Supabase (project ecom-hub) bằng khóa công khai, qua REST.
 * Theo đúng mẫu của supabaseRepo.ts: VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY
 * trong .env.local. Web CHỈ ĐỌC bảng này; ghi dữ liệu làm qua connector sb.py.
 * Bảng tạo bằng supabase/005-saved-videos.sql (chạy tay trong Dashboard SQL Editor).
 */

export interface SavedVideo {
  id: string
  platform: string | null
  url: string | null
  uploader: string | null
  caption: string | null
  duration_s: number | null
  upload_date: string | null
  views: number | null
  likes: number | null
  comments: number | null
  reposts: number | null
  saves: number | null
  video_file: string | null
  thumbnail_file: string | null
  product: string | null
  product_desc: string | null
  price: string | null
  price_source: string | null
  shop: string | null
  shop_source: string | null
  selling_since: string | null
  competition: string | null
  competition_source: string | null
  store_fit: string | null
  fit_rating: string | null
  fit_reason: string | null
  drive_file_id: string | null
  drive_url: string | null
  created_at?: string | null
  updated_at?: string | null
}

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const PAGE = 1000

export const STORE_FIT_LABEL: Record<string, string> = {
  WW: 'WhiskerWall',
  AN: 'AquaNest',
  HB: 'HeartBond',
  GC: 'GraceCanvas',
  none: 'Không hợp store nào',
}

export const FIT_RATING_LABEL: Record<string, string> = {
  strong: 'Hợp mạnh',
  medium: 'Hợp vừa',
  weak: 'Hợp yếu',
  none: 'Không hợp',
}

/** Link xem trước video trên Google Drive (iframe player của Drive). */
export function drivePreviewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId}/preview`
}

/** Link mở file trên Google Drive. */
export function driveFileUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId}/view`
}

/** Link tải trực tiếp file trên Google Drive (mở tab mới; Drive tự trả file về). */
export function driveDownloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${fileId}`
}

/** Ảnh thumbnail do Drive tự sinh cho file video. */
export function driveThumbUrl(fileId: string, size = 400): string {
  // lh3 tải được khi đã đăng nhập Google; drive.google.com/thumbnail trả 403 (kiểm 08/12/2026)
  return `https://lh3.googleusercontent.com/d/${fileId}=w${size}`
}

export function fmtNum(n: number | null | undefined): string {
  if (n == null) return '—'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  return String(n)
}

export async function fetchSavedVideos(): Promise<SavedVideo[]> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local')
  const out: SavedVideo[] = []
  for (let from = 0; ; from += PAGE) {
    const r = await fetch(`${URL_}/rest/v1/saved_videos?select=*&order=views.desc.nullslast`, {
      headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}`, 'Range-Unit': 'items', Range: `${from}-${from + PAGE - 1}` },
    })
    if (!r.ok) throw new Error(`Supabase saved_videos: ${r.status}`)
    const rows = (await r.json()) as SavedVideo[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}
