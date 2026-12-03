import { useEffect, useState } from 'react'
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
/** GET một truy vấn PostgREST (vd `tasks?select=key,title`). Nguồn dữ liệu duy nhất của web = Supabase (không hardcode/seed). */
export async function sbGet<T>(q: string): Promise<T[]> {
  if (!URL_ || !KEY_) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY trong .env.local')
  const r = await fetch(`${URL_}/rest/v1/${q}`, { headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}` } })
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return (await r.json()) as T[]
}
export function useSb<T>(q: string): { loading: boolean; data: T[]; error?: string } {
  const [s, setS] = useState<{ loading: boolean; data: T[]; error?: string }>({ loading: true, data: [] })
  useEffect(() => {
    let off = false
    sbGet<T>(q).then((data) => { if (!off) setS({ loading: false, data }) }).catch((e) => { if (!off) setS({ loading: false, data: [], error: String(e.message ?? e) }) })
    return () => { off = true }
  }, [q])
  return s
}
