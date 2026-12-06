import { useMemo } from 'react'
import { useSb } from './sb'
import type { DocPage } from './docPagesLogic.ts'

export { pickDoc } from './docPagesLogic.ts'
export type { DocPage }

// Danh sách tài liệu chuẩn lấy từ Supabase `doc_pages`; file HTML/.md nằm ở Drive 1-dropship/docs/<folder>/.
export function useDocPages() {
  const s = useSb<DocPage>('doc_pages?select=*&order=position.asc')
  return useMemo(() => ({ loading: s.loading, error: s.error, pages: s.data }), [s.loading, s.error, s.data])
}
