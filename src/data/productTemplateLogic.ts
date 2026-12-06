import type { ProductInfoItem } from './types'

// Hàm thuần cho mẫu Product info (dữ liệu từ Supabase product_info_template).
export interface TplRow { n: number; grp: string; name: string; required: boolean; required_label: string | null; covered_by_products: boolean }

export function rowsToTemplate(rows: TplRow[]) {
  return {
    required: rows.filter((r) => r.required).map((r): [number, string] => [r.n, r.required_label ?? r.name]),
    covered: new Set(rows.filter((r) => r.covered_by_products).map((r) => r.n)),
  }
}

export function emptyProductInfo(rows: TplRow[]): ProductInfoItem[] {
  return [...rows].sort((a, b) => a.n - b.n).map((r) => ({ n: r.n, group: r.grp, name: r.name, value: '', evidence: '', source: '', date: '' }))
}
