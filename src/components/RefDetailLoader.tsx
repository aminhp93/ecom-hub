import { useEffect, useState } from 'react'
import { Detail } from '../pages/VideoReference'
import { uiCreativeId, SLUG_OF_CODE } from '../creativeNav'
import type { VideoRef } from '../data/videoRefs'
import type { Store } from '../data/types'

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_ = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const sb = async <T,>(path: string): Promise<T[]> => {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: KEY_ ?? '', Authorization: `Bearer ${KEY_ ?? ''}` } })
  if (!r.ok) throw new Error(String(r.status))
  return (await r.json()) as T[]
}

/** Mở chi tiết 1 video reference (cùng popup của trang Video reference) từ bất kỳ đâu theo id video_refs. */
export function RefDetailLoader({ refId, store, onClose }: { refId: string; store: Store; onClose: () => void }) {
  const [d, setD] = useState<{ v: VideoRef; used: Array<{ id: string; sid: string }> } | null>(null)
  useEffect(() => {
    let live = true
    Promise.all([sb<VideoRef>(`video_refs?select=*&id=eq.${encodeURIComponent(refId)}`), sb<{ creative_id: string }>(`video_ref_uses?select=creative_id&ref_id=eq.${encodeURIComponent(refId)}`)])
      .then(([v, u]) => { if (live && v[0]) setD({ v: v[0], used: u.map((x) => ({ id: uiCreativeId(x.creative_id), sid: SLUG_OF_CODE[x.creative_id.slice(0, 2)] ?? store.id })) }) })
      .catch(() => live && onClose())
    return () => { live = false }
  }, [refId, store.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return d ? <Detail v={d.v} used={d.used} stores={[store]} onClose={onClose} /> : null
}
