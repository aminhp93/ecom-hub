import { useMemo } from 'react'
import { useSb } from './sb'
import { rowsToTemplate, type TplRow } from './productTemplateLogic.ts'

export type { TplRow }

/** Mẫu Product info lấy từ Supabase `product_info_template` (không hardcode). `ready=false` khi đang tải hoặc lỗi. */
export function useProductTemplate() {
  const s = useSb<TplRow>('product_info_template?select=*&order=n.asc')
  const rows = useMemo(() => s.data, [s.data])
  return { rows, ready: !s.loading && !s.error && rows.length > 0, loading: s.loading, error: s.error, ...rowsToTemplate(rows) }
}
