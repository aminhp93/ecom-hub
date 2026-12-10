/** Dữ liệu tab "Hôm nay": một file mỗi ngày 0-setup/dashboard-data/today/YYYY-MM-DD.json (nguồn ở Drive, không nằm trong repo). */
/** s = nhãn ngắn để nhắc (không có thì dùng t); kw = keyword chính; flow = chuỗi bước (nếu ý có luồng). */
export interface TodayItem { t: string; s?: string; key?: string }
export interface TodayIdea { /** st = trạng thái ý (Amin 10/12): new Chưa đánh giá, decide Cần quyết, moved Đã chuyển sang Plan/Task */ st?: 'new' | 'decide' | 'moved'; topic: string; t: string; kind: 'has-task' | 'no-task' | 'unverified'; keys: string[]; note?: string; s?: string; kw?: string[]; flow?: string[]; hl?: string[]; ev?: { v: 'task' | 'into' | 'later' | 'none' | 'check'; text: string; fit?: string } }
/** Đánh giá một ý Brainstorm với tình hình task hiện tại (Plan). */
export interface PlanEval { idea: number; verdict: 'first' | 'into-task' | 'new-task' | 'later' | 'done'; key?: string; state: string; today: 'yes' | 'wait' | 'no'; todayNote?: string; why: string }
/** Summary theo task (giống sidebar): mỗi task một dòng, bên trong là việc hôm qua đã làm + còn dở/chờ + vướng. */
export interface YTask { key?: string; title: string; state: 'done' | 'doing' | 'blocked' | 'idle'; did: string[]; left: string[]; block?: string[] }
/** Nhật ký phiên dạng phẳng (Amin 28/11): MỘT bảng 3 cột Task | Tình hình | Còn mở, bên dưới đề xuất/cập nhật chung. */
/** Một dòng checklist: s='ok' dấu tích xanh, 'no' dấu X đỏ, bỏ trống = chấm tròn thường. */
export interface JournalLine { t: string; s?: 'ok' | 'no' }
export interface JournalWork { a: string; t: string; s?: string; h?: string; k?: 'wl' | 'ev'; w?: string }
export interface DayJournal {
  tasks: { key: string; title: string; status: JournalLine[]; open: JournalLine[]; worklog?: JournalWork[] }[]
  general: { label?: string; t: string }[]
}
export interface TodayTop extends TodayItem { /** out = kết quả mong đợi; st = trạng thái việc */ /** warn = chú ý nếu có */ warn?: string; out?: string; st?: 'todo' | 'doing' | 'blocked' | 'done'; done?: boolean; topic?: string; note?: string[] }
export interface TodayDay {
  date: string
  status: 'draft' | 'published'
  yesterday: { done: TodayItem[]; open: TodayItem[]; blockers: TodayItem[]; tasks?: YTask[]; planImpact?: TodayItem[]; timelineImpact?: TodayItem[] }
  ideas: TodayIdea[]
  /** Nhật ký phiên của ngày (tuỳ chọn). Có thì thay danh sách worklog dạng thẻ. */
  journal?: DayJournal
  plan: { /** goal = mục tiêu hôm nay (hero) */ goal?: string; top: TodayTop[]; intoTasks: TodayItem[]; parking: TodayItem[]; rhythm?: string; eval?: PlanEval[] }
  /** Timeline tuần (Amin 10/12): dự báo T2–CN, linh hoạt, không phải lịch cam kết. */
  week?: { note?: string; days: WeekDay[] }
  /** Timeline (tổng quan, cập nhật theo ngày): các task đang chạy còn lại + task vừa xong. */
  timeline?: TodayTimeline
  /** Plan chung (preview, tuỳ chọn): 5 khối nhìn xuyên ngày. */
  overview?: { note?: string; todayPlan: TodayItem[]; activeSnapshot: TodayItem[]; catchup: TodayItem[]; weekly: TodayItem[]; recentlyDone: TodayItem[] }
}

export interface TimelineTask { key: string; s: string; kw: string; st?: string; prio?: boolean; state: 'doing' | 'waiting' | 'blocked' | 'todo' | 'parked'; done?: string[]; remaining: string[]; next?: string; due?: string; note?: string }
export interface TodayTimeline { note?: string; tasks: TimelineTask[]; recentlyDone: { key: string; s: string; kw?: string; date: string }[] }

/** Một ngày trong dự báo tuần: tối đa ~3 đầu việc chính; h = giờ ước tính; st: wait chờ người, blocked vướng, done đã làm; move = có thể dời. */
export interface WeekItem { key?: string; s: string; h?: number; st?: 'wait' | 'blocked' | 'done'; move?: boolean; note?: string }
export interface WeekDay { date: string; items: WeekItem[]; extra?: string }
