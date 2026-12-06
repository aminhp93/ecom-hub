import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { groupTabs, latestVersion, nextVersionNo, previewUrl, versionsNewestFirst, type EvalVersion } from '../src/data/evalVersions.ts'

const row = (tab_key: string, v: number, tab_order = 0): EvalVersion => ({ id: v, tab_key, tab_label: tab_key.toUpperCase(), tab_order, v, evaluated_on: '2026-12-05', task_key: null, note: null, md_path: `d/${tab_key}/lan-${v}.md`, html_path: `d/${tab_key}/lan-${v}.html` })

test('groupTabs gom theo tab, xếp theo tab_order, giữ mọi version', () => {
  const tabs = groupTabs([row('b', 1, 2), row('a', 2, 1), row('a', 1, 1), row('c', 1, 3)])
  assert.deepEqual(tabs.map((t) => t.key), ['a', 'b', 'c'])
  assert.equal(tabs[0].versions.length, 2)
})
test('latest/next/newest-first không phụ thuộc thứ tự', () => {
  const [t] = groupTabs([row('a', 2), row('a', 3), row('a', 1)])
  assert.equal(latestVersion(t)?.v, 3)
  assert.equal(nextVersionNo(t), 4)
  assert.deepEqual(versionsNewestFirst(t).map((v) => v.v), [3, 2, 1])
  assert.equal(nextVersionNo({ key: 'y', name: 'Y', versions: [] }), 1)
})
test('previewUrl mã hóa từng đoạn đường dẫn Drive', () => {
  assert.equal(previewUrl('1-dropship/docs/a b/x.html'), '/preview/1-dropship/docs/a%20b/x.html')
})
test('không còn file đánh giá hardcode trong public/', () => {
  assert.equal(existsSync(new URL('../public/danh-gia', import.meta.url)), false)
})
