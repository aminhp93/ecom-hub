import { useState, useEffect } from 'react'
import { SOCIAL_NAV } from '../socialNav'
import { CREATIVE_NAV, hasPendingCreative } from '../creativeNav'
import type { Store } from '../data/types'
import { ProductInfoTable } from '../components/ProductInfoTable'
import { CreativeBoard } from '../components/CreativeBoard'
import { ChecklistPanel } from '../components/ChecklistPanel'
import { SocialChannels } from '../components/SocialChannels'
import { StoreResearchProducts } from './StoreResearch'

interface Props {
  store: Store
  onBack: () => void
  onSave: (s: Store) => Promise<void>
  onRemove: (id: string) => Promise<void>
}

type Tab = 'product' | 'mrsp' | 'creative' | 'social'

export function StoreDetail({ store, onBack, onSave }: Props) {
  const [tab, setTab] = useState<Tab>(() => (hasPendingCreative() ? 'creative' : 'product'))
  useEffect(() => { const h = () => setTab('social'); window.addEventListener(SOCIAL_NAV, h); return () => window.removeEventListener(SOCIAL_NAV, h) }, [])
  useEffect(() => { const h = () => setTab('creative'); window.addEventListener(CREATIVE_NAV, h); return () => window.removeEventListener(CREATIVE_NAV, h) }, [])
  const tabs: Array<[Tab, string]> = [
    ['product', '1. Store info'],
    ['mrsp', '2. Sản phẩm'],
    ['creative', '3. Creative'],
    ['social', '4. Social'],
  ]

  return (
    <>
      <div className="crumb">
        <button className="link" onClick={onBack}>Store</button>
        <span>›</span>
        <span>{store.name}</span>
      </div>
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
        {tab === 'product' && <ProductInfoTable store={store} onChange={onSave} />}
        {tab === 'mrsp' && <StoreResearchProducts store={store} />}
        {tab === 'creative' && <CreativeBoard store={store} onChange={onSave} />}
        {tab === 'social' && <SocialChannels key={`${store.id}-${store.updated}`} store={store} onChange={onSave} />}
      </div>
    </>
  )
}
