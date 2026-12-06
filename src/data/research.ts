// Tab "Nghiên cứu" (KAN-115 Bước 0, 0A): chân dung khách và tiêu chí video của từng store.
// Nguồn: Product Information (store.json), 3-creative/*/brief.md, 1-info/REFERENCE.md, competitor-notes.md. Chỗ nào không có nguồn ghi rõ "chưa có" hoặc "suy luận".
export interface Fact { t: string; src: string; level: 'nguồn' | 'suy luận' | 'chưa có' }
export interface Crit { c: string; map: string; note?: string }
export interface Research {
  persona: { who: Fact[]; pains: Fact[]; buy: Fact[]; unknown: string[] }
  truth: string
  must: Crit[]
  forbid: string[]
  format: string
  rights: string
  competitors: string[]
}

export const COMMON: Crit[] = [
  { c: 'Không watermark hiển thị (✦ của Flow, chữ "Veo")', map: 'G5' },
  { c: 'Không footage, chữ, logo, nhạc của đối thủ', map: 'G3' },
  { c: 'Có dòng ledger cho asset dùng trong video', map: 'G4' },
  { c: 'Nhân vật AI có nhãn AI; không đóng vai khách thật', map: 'G6, S3, S4' },
  { c: 'Không lỗi AI rõ (tay, mặt, vật xuyên nhau)', map: 'G7' },
  { c: '9:16, từ 720p', map: 'Q7' },
]

