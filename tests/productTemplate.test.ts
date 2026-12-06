import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rowsToTemplate, emptyProductInfo, type TplRow } from '../src/data/productTemplateLogic.ts'

const r = (n: number, extra: Partial<TplRow> = {}): TplRow => ({ n, grp: 'G', name: `m${n}`, required: false, required_label: null, covered_by_products: false, ...extra })
test('rowsToTemplate lấy mục bắt buộc (ưu tiên required_label) và mục tính theo SP', () => {
  const t = rowsToTemplate([r(1, { required: true, required_label: 'Tên' }), r(2), r(3, { required: true, covered_by_products: true })])
  assert.deepEqual(t.required, [[1, 'Tên'], [3, 'm3']])
  assert.deepEqual([...t.covered], [3])
})
test('emptyProductInfo sắp theo n và để trống giá trị', () => {
  const p = emptyProductInfo([r(2), r(1)])
  assert.deepEqual(p.map((x) => x.n), [1, 2]); assert.equal(p[0].value, ''); assert.equal(p[0].group, 'G')
})
