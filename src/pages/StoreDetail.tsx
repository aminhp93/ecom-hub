import { useState, useEffect } from 'react'
import { SOCIAL_NAV } from '../socialNav'
import type { Store } from '../data/types'
import { ProductInfoTable } from '../components/ProductInfoTable'
import { CreativeBoard } from '../components/CreativeBoard'
import { ChecklistPanel } from '../components/ChecklistPanel'
import { SocialChannels } from '../components/SocialChannels'
import { ResearchTab } from '../components/ResearchTab'
import { StoreResearchProducts } from './StoreResearch'

interface Props {
  store: Store
  onBack: () => void
  onSave: (s: Store) => Promise<void>
  onRemove: (id: string) => Promise<void>
}

type Tab = 'product' | 'mrsp' | 'creative' | 'social' | 'research'

export function StoreDetail({ store, onBack, onSave, onRemove }: Props) {
  const [tab, setTab] = useState<Tab>('product')
  useEffect(() => { const h = () => setTab('social'); window.addEventListener(SOCIAL_NAV, h); return () => window.removeEventListener(SOCIAL_NAV, h) }, [])
  const tabs: Array<[Tab, string]> = [
    ['product', '1. Store info'],
    ['mrsp', '2. Sản phẩm'],
    ['creative', '3. Creative'],
    ['social', '4. Social'],
    ['research', '5. Nghiên cứu & insight'],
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
        {tab === 'research' && <ResearchTab store={store} />}
        {tab === 'creative' && <CreativeBoard store={store} onChange={onSave} />}
        {tab === 'social' && <SocialChannels key={`${store.id}-${store.updated}`} store={store} onChange={onSave} />}
      </div>
    </>
  )
}
