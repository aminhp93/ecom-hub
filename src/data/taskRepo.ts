import type { Task, TaskDetail, WorklogItem } from './taskTypes'

/**
 * Lớp API Task Management, nguồn là JIRA (Amin 2026-11-29). Chỉ ĐỌC, qua cầu nối server (dev/preview) trong vite.config.ts:
 * /jira/all, /jira/task, và /worklog/task (worklog.jsonl ở Drive). Token Jira ở .env.local phía server. Chưa nối vào UI.
 * Bản Supabase giữ làm backup ở taskRepoSupabase.ts, không dùng làm nguồn.
 */
async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: string }).error ?? `${url}: ${r.status}`)
  return j as T
}
const keyNo = (k: string) => Number(k.split('-')[1]) || 0

export const taskRepo = {
  /** Mọi task KAN/GA/GEN, mới trước. UI tự nhóm theo `status` (xem TASK_STATUS_ORDER). */
  async listTasks(): Promise<Task[]> {
    const j = await getJson<{ issues: Task[]; truncated: boolean }>('/jira/all')
    if (j.truncated) throw new Error('Danh sách task Jira bị cắt do quá nhiều trang')
    return j.issues.sort((a, b) => keyNo(b.key) - keyNo(a.key))
  },

  /** Một task: mô tả đã tách theo heading, link, comment, kèm worklog chi tiết. */
  async getTask(key: string): Promise<TaskDetail> {
    const k = encodeURIComponent(key)
    const [t, w] = await Promise.all([
      getJson<Omit<TaskDetail, 'worklog'>>(`/jira/task?key=${k}`),
      getJson<{ items: WorklogItem[] }>(`/worklog/task?task=${k}`).catch(() => ({ items: [] as WorklogItem[] })),
    ])
    return { ...t, worklog: w.items }
  },
}
