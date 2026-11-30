// Kiểu dữ liệu Market Research (dữ liệu nằm ở Supabase, bảng mr_*; xem data/mrRepo.ts).
export interface FmVid { h: string; v: string; cap: string; dur: number; plays: number; likes: number; gmv: number; u: number; ad: boolean; pub: string }
export interface FmProd { id: string; ft: string | null; name: string; pid: string | null; price: string | null; tg: number | null; to: number | null; u28: number | null; u90: number | null; g28: number | null; g90: number | null; o28: number | null; o90: number | null; rating: number | null; rev: number | null; shop: string | null; lv: number | null; lc: number | null; vt: number | null; cost: number | null; sell: number | null; launch: string | null; vids: FmVid[]; note: string | null }
export interface AeItem { ae: string; vnd: number; sold?: string }
export interface Sourcing { q: string; items: AeItem[]; note?: string }
