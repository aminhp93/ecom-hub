/** Kiểu dữ liệu Task Management đọc từ Supabase (bảng tasks, task_links, worklog_events). Chỉ đọc. */
export type TaskStatus = 'Idea' | 'To Do' | 'In Progress' | 'In Review' | 'Done'
/** Thứ tự cột trạng thái giống bảng Jira. */
export const TASK_STATUS_ORDER: TaskStatus[] = ['Idea', 'To Do', 'In Progress', 'In Review', 'Done']

export interface Task {
  key: string
  /** Nhóm hiển thị trong DB (Dropship, KAN, Cá nhân, AI, DB, GEN); KHÔNG phải mã project Jira. Mã project = phần trước dấu "-" của key. */
  project: string | null
  title: string | null
  status: TaskStatus | string | null
  issue_type: string | null
  parent_key: string | null
  assignee: string | null
  due: string | null
  jira_url: string | null
  jira_updated_at: string | null
  synced_at: string | null
}

export interface TaskLink {
  id: number
  task_key: string
  slot: string | null
  label: string | null
  /** Link mở được (Drive); null nếu chưa có. */
  url: string | null
  path_rel: string | null
  drive_file_id: string | null
}

export interface WorklogEvent {
  item_id: string
  rev: number
  event: string
  task_key: string
  date: string
  session_id: string
  session_name: string | null
  section_id: string | null
  section_name: string | null
  actor: string
  action: string
  status: 'Còn lại' | 'Đang làm' | 'Chờ' | 'Đã xong'
  started_at: string | null
  updated_at: string | null
  ended_at: string | null
  evidence: unknown
  verify: string | null
  next_or_blocker: string | null
  source: string | null
}

export interface TaskDetail extends Task {
  /** Trường tóm tắt (group, notes, verify, requirements, statusVerifiedAt) lưu dạng JSON trong DB. */
  summary: Record<string, unknown> | null
  links: TaskLink[]
  /** Bản mới nhất (rev cao nhất) của mỗi item_id. */
  worklog: WorklogEvent[]
}
