import type { Task, TaskDetail, TaskLink, WorklogEvent } from './taskTypesSupabase'

/**
 * BACKUP (Amin 2026-11-29: task dùng Jira, Supabase chỉ backup; KHÔNG dùng làm nguồn). Lớp API đọc Task Management từ Supabase (project ecom-hub), chỉ ĐỌC, qua REST + khóa công khai
 * (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local). Chưa nối vào UI.
 */
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const PAGE = 1000

async function get<T>(table: string, query = ''): Promise<T[]> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local')
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const r = await fetch(`${URL_}/rest/v1/${table}?${query}`, {
      headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}`, 'Range-Unit': 'items', Range: `${from}-${from + PAGE - 1}` },
    })
    if (!r.ok) throw new Error(`Supabase ${table}: ${r.status}`)
    const rows = (await r.json()) as T[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

const TASK_COLS = 'key,project,title,status,issue_type,parent_key,assignee,due,jira_url,jira_updated_at,synced_at'
const keyNo = (k: string) => Number(k.split('-')[1]) || 0

export const taskRepoSupabase = {
  /** Mọi task, xếp mới trước theo số trong key. UI tự nhóm theo `status` (xem TASK_STATUS_ORDER). */
  async listTasks(): Promise<Task[]> {
    const rows = await get<Task>('tasks', `select=${TASK_COLS}`)
    return rows.sort((a, b) => keyNo(b.key) - keyNo(a.key))
  },

  /** Một task kèm link tài liệu và worklog mới nhất của từng item (giữ dòng rev cao nhất mỗi item_id). */
  async getTask(key: string): Promise<TaskDetail | undefined> {
    const k = encodeURIComponent(key)
    const [t, links, events] = await Promise.all([
      get<Task & { summary: Record<string, unknown> | null }>('tasks', `select=${TASK_COLS},summary&key=eq.${k}`),
      get<TaskLink>('task_links', `select=id,task_key,slot,label,url,path_rel,drive_file_id&task_key=eq.${k}&order=id.asc`),
      get<WorklogEvent>('worklog_events', `select=*&task_key=eq.${k}&order=rev.desc`),
    ])
    if (!t[0]) return undefined
    const latest = new Map<string, WorklogEvent>()
    for (const e of events) if (!latest.has(e.item_id)) latest.set(e.item_id, e)
    const worklog = [...latest.values()].sort((a, b) => (b.updated_at ?? b.date).localeCompare(a.updated_at ?? a.date))
    return { ...t[0], links, worklog }
  },
}
