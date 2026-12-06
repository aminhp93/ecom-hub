import type { ChannelKey, Channel, Store } from './types'
import { emptyProductInfo, type TplRow } from './productTemplateLogic.ts'

export function emptySocial(): Record<ChannelKey, Channel> {
  return {
    FB: { status: 'Chưa tạo', posts: [] },
    IG: { status: 'Chưa tạo', posts: [] },
    TT: { status: 'Chưa tạo', posts: [] },
    YT: { status: 'Chưa tạo', posts: [] },
  }
}

export const today = (): string => new Date().toISOString().slice(0, 10)

export const slugify = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

// tpl = mẫu Product info đọc từ Supabase (useProductTemplate)
export function newStore(input: Pick<Store, 'name' | 'product' | 'jira' | 'market' | 'status'>, tpl: TplRow[]): Store {
  return {
    ...input,
    id: slugify(input.name) || `store-${Date.now()}`,
    email: '',
    domain: '',
    updated: today(),
    productInfo: emptyProductInfo(tpl),
    creative: [],
    social: emptySocial(),
  }
}

export const uid = (): string => Math.random().toString(36).slice(2, 10)
