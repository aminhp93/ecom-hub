// Kiểu và hàm thuần cho trang Tài liệu (dữ liệu từ Supabase doc_pages).
export interface DocPage { slug: string; grp: string; title: string; short: string; folder: string; description: string | null; open_items: string[]; position: number }

export function pickDoc(pages: DocPage[], slug: string): DocPage | undefined {
  return pages.find((p) => p.slug === slug) ?? pages[0]
}
