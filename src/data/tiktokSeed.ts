// Trang "TikTok Shop US" (theo format bảng theo dõi học viên của Huy Tim). Snapshot 2026-11-10 từ
// 2-tiktok/ và task-hub/KAN-86. Fact = có file; chỗ chưa có ghi CHƯA NHẬN / THIẾU. Không tự đồng bộ.
export type StepState = 'done' | 'doing' | 'almost' | 'todo'

export interface TkDoc {
  title: string
  /** Đường dẫn tính từ thư mục working (mở qua /drive-id/ khi dev). Trống = CHƯA NHẬN. */
  path?: string
  note?: string
}
export interface TkStep {
  n: number
  title: string
  state: StepState
  /** Chữ nhỏ cạnh tiêu đề, ví dụ "xong 16/10". */
  tag?: string
  here?: boolean
  summary: string[]
  missing?: string[]
  docs: TkDoc[]
  exercises: TkDoc[]
}
export interface TkGoal { t: string; state: 'done' | 'partial' | 'wait'; detail: string }
export interface TkFileGroup { label: string; note?: string; docs: TkDoc[] }
export interface TkNext { who: 'Amin' | 'Claude' | 'Huy'; t: string }

export interface TikTokData {
  snapshotAt: string
  title: string
  mentorProgress: { done: number; total: number; note?: string; [k: string]: unknown }
  task: { key: string; status: string; url: string; [k: string]: unknown }
  taskFiles: TkFileGroup[]
  goals: TkGoal[]
  next: TkNext[]
  steps: TkStep[]
}
