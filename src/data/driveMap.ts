/**
 * Web không đọc file từ máy local (Amin 10/12/2026): mọi video/ảnh đi qua Drive.
 * Registry path_rel → drive_file_id dựng từ Supabase (media_assets, creative_files, video_refs, creatives.extra.versions).
 * Máy local chỉ dùng để Drive đồng bộ cho người xem; Hub KHÔNG phục vụ /media/.
 */
const map = new Map<string, string>()
const rev = new Map<string, string>()
export const registerDrive = (path?: string | null, id?: string | null): void => { if (path && id) { map.set(path, id); if (!rev.has(id)) rev.set(id, path) } }
/** Link Drive (/file/d/<id>/...) → đường dẫn gốc trong Working/ (chỉ dùng khi ĐĂNG bài: cầu Zernio cần đọc byte file để tải lên Zernio). */
export const pathOfDrive = (src: string): string => { const id = src.match(/drive\.google\.com\/file\/d\/([^/?]+)/)?.[1]; return (id && rev.get(id)) || src }
export const driveIdOf = (path: string): string | undefined => map.get(path) ?? path.match(/drive\.google\.com\/file\/d\/([^/?]+)/)?.[1]

const VIDEO = /\.(mp4|mov|m4v|webm)(\?|#|$)/i
const IMAGE = /\.(png|jpe?g|gif|webp|avif)(\?|#|$)/i
export const drivePreview = (id: string) => `https://drive.google.com/file/d/${id}/preview`
export const driveImage = (id: string, w = 1000) => `https://lh3.googleusercontent.com/d/${id}=w${w}`

/** Đường dẫn trong Working/ hoặc link http → nguồn hiển thị qua Drive. Không có id Drive thì trả '' (UI hiện "Chưa có link Drive"), không bao giờ trả /media/. */
export function viaDrive(src: string | undefined | null, imgW = 1000): string {
  if (!src) return ''
  if (/^https?:/.test(src)) return src
  const id = map.get(src)
  if (!id) return ''
  return IMAGE.test(src) && !VIDEO.test(src) ? driveImage(id, imgW) : drivePreview(id)
}
