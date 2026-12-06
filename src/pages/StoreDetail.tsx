import { useState, useEffect } from 'react'
import { SOCIAL_NAV } from '../socialNav'
import { CREATIVE_NAV, hasPendingCreative } from '../creativeNav'
import type { Store } from '../data/types'
import { ProductInfoTable } from '../components/ProductInfoTable'
import { CreativeBoard } from '../components/CreativeBoard'
import { ChecklistPanel } from '../components/ChecklistPanel'
import { SocialChannels } from '../components/SocialChannels'
import { StoreResearchProducts, StoreResearch, type StoreId } from './StoreResearch'
import { VideoReference } from './VideoReference'
import { StoreEval } from './NicheEvals'

interface Props {
  store: Store
  stores: Store[]
  onSave: (s: Store) => Promise<void>
  onRemove: (id: string) => Promise<void>
}

type Tab = 'product' | 'mrsp' | 'creative' | 'social' | 'market' | 'vref' | 'eval'
// Mã store trong bảng video_refs
const CODE: Record<string, string> = { whiskerwall: 'WW', aquanest: 'AQ', heartbond: 'HB', gracecanvas: 'GC' }
const SLUG: Record<Tab, string> = { product: 'info', mrsp: 'san-pham', creative: 'creative', social: 'social', market: 'market-research', vref: 'video-reference', eval: 'danh-gia-chung' }
const tabFromHash = (): Tab | null => { const m = window.location.hash.match(/^#\/store\/[^/]+\/([a-z-]+)/); return (Object.keys(SLUG) as Tab[]).find((k) => SLUG[k] === m?.[1]) ?? null }

export function StoreDetail({ store, stores, onSave }: Props) {
  const [tab, setTabState] = useState<Tab>(() => tabFromHash() ?? (hasPendingCreative() ? 'creative' : 'product'))
  const setTab = (t: Tab) => { setTabState(t); window.history.replaceState(null, '', `#/store/${encodeURIComponent(store.id)}/${SLUG[t]}`) }
  useEffect(() => { const h = () => setTabState('social'); window.addEventListener(SOCIAL_NAV, h); return () => window.removeEventListener(SOCIAL_NAV, h) }, [])
  useEffect(() => { const h = () => setTabState('creative'); window.addEventListener(CREATIVE_NAV, h); return () => window.removeEventListener(CREATIVE_NAV, h) }, [])
  const tabs: Array<[Tab, string]> = [
    ['eval', '0. Đánh giá chung'],
    ['product', '1. Store info'],
    ['mrsp', '2. Sản phẩm'],
    ['creative', '3. Creative'],
    ['social', '4. Social'],
    ['market', '5. Market research'],
    ['vref', '6. Video reference'],
  ]

  return (
    <>
      <div className="head">
        <div className="grow">
          <h1>
            {store.name} <span className="sub">· {store.product}</span>
          </h1>
        </div>
      </div>
      <ChecklistPanel store={store} />
      <div className="tabs" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} className="tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="stack">
        {tab === 'eval' && <StoreEval storeId={store.id} />}
        {tab === 'product' && <ProductInfoTable store={store} onChange={onSave} />}
        {tab === 'mrsp' && <StoreResearchProducts store={store} />}
        {tab === 'creative' && <CreativeBoard store={store} onChange={onSave} />}
        {tab === 'market' && <StoreResearch id={store.id as StoreId} />}
        {tab === 'vref' && <VideoReference stores={stores} fixedStore={CODE[store.id]} />}
        {tab === 'social' && <SocialChannels key={`${store.id}-${store.updated}`} store={store} onChange={onSave} />}
      </div>
    </>
  )
}
