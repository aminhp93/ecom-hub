import { useState, useEffect } from 'react'
import { SOCIAL_NAV } from '../socialNav'
import type { Store } from '../data/types'
import { StoreForm } from '../components/StoreForm'
import { Modal } from '../components/Modal'
import { ProductInfoTable } from '../components/ProductInfoTable'
import { CreativeBoard } from '../components/CreativeBoard'
import { ChecklistPanel } from '../components/ChecklistPanel'
import { SocialChannels } from '../components/SocialChannels'
import { ShopifyPreviewTab } from '../components/ShopifyPreviewTab'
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
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)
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
        <div className="rowact">
          <button className="btn" onClick={() => setDialog('edit')}>Sửa store</button>
          <button className="btn dng" onClick={() => setDialog('delete')}>Xóa</button>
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
        {tab === 'product' && <ShopifyPreviewTab store={store} />}
        {tab === 'mrsp' && <StoreResearchProducts store={store} />}
        {tab === 'research' && <ResearchTab store={store} />}
        {tab === 'creative' && <CreativeBoard store={store} onChange={onSave} />}
        {tab === 'social' && <SocialChannels key={`${store.id}-${store.updated}`} store={store} onChange={onSave} />}
      </div>

      {dialog === 'edit' && (
        <StoreForm store={store} onClose={() => setDialog(null)} onSubmit={async (s) => { await onSave(s); setDialog(null) }} />
      )}
      {dialog === 'delete' && (
        <Modal title={`Xóa ${store.name}?`} onClose={() => setDialog(null)}>
          <p>Xóa luôn Product info, Creative và Social của store này. Không hoàn tác được.</p>
          <div className="rowact">
            <button className="btn dng" onClick={async () => { await onRemove(store.id); onBack() }}>Xóa store</button>
            <button className="btn" onClick={() => setDialog(null)}>Giữ lại</button>
          </div>
        </Modal>
      )}
    </>
  )
}
