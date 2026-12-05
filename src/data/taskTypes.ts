/** Task Management lấy từ Jira (Amin 2026-11-29). Dữ liệu qua cầu nối server trong vite.config.ts; token Jira không xuống trình duyệt. */
export type TaskStatus = 'Idea' | 'To Do' | 'In Progress' | 'In Review' | 'Done'
/** Thứ tự cột trạng thái giống bảng Jira. */
export const TASK_STATUS_ORDER: TaskStatus[] = ['Idea', 'To Do', 'In Progress', 'In Review', 'Done']

export interface Task {
  key: string
  summary: string
  status: TaskStatus | string | null
  statusCategory: string | null
  assignee: string | null
  issuetype: string | null
  parent: string | null
  created: string | null
  updated: string | null
  url: string
}

export interface TaskSection { head: string; text: string[]; links: { label: string; url: string }[] }
/** Mục theo heading của mô tả: objective(Mục tiêu), status(Tình hình), open(Còn mở), input, requirement, progress, output, verify, worklog, next, blocker, done. */
export type TaskSections = Partial<Record<'objective' | 'status' | 'open' | 'input' | 'requirement' | 'progress' | 'output' | 'verify' | 'worklog' | 'next' | 'blocker' | 'done', TaskSection>>

export interface TaskLink { section: string; label: string; url: string; /** true nếu là link Google Drive/Docs */ drive: boolean; from: string }
export interface TaskComment { id: string; created: string; author: string; text: string }

export interface WorklogItem {
  item_id: string; rev: number; date: string; session_name: string | null; section_id: string | null; section_name: string | null
  actor: string; action: string; status: string; started_at: string | null; updated_at: string | null
  evidence: unknown[]; verify: string | null; next_or_blocker: string | null
}

export interface TaskDetail extends Task {
  sections: TaskSections
  /** Phần mô tả không nằm dưới heading nhận diện được. */
  unparsed: string[]
  links: TaskLink[]
  comments: TaskComment[]
  commentTotal: number
  /** Worklog chi tiết đọc từ Supabase worklog_events (view v_worklog_latest) (bản rev cao nhất mỗi item); rỗng nếu task chưa có worklog. */
  worklog: WorklogItem[]
}
