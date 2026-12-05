import test from 'node:test'
import assert from 'node:assert/strict'
import { sortRows, nextSort, DEFAULT_SORT, sortText, type SortRow } from '../src/data/videoRefSort.ts'

const r = (ref_no: number, o: Partial<SortRow> = {}): SortRow => ({ ref_no, duration_s: null, views: null, likes: null, orders: null, gmv_usd: null, sales_28d: null, sales_90d: null, ...o })
const ids = (a: SortRow[]) => a.map((x) => x.ref_no)

test('ref_no tăng/giảm', () => {
  const rows = [r(3), r(1), r(2)]
  assert.deepEqual(ids(sortRows(rows, { key: 'ref_no', dir: 'asc' })), [1, 2, 3])
  assert.deepEqual(ids(sortRows(rows, { key: 'ref_no', dir: 'desc' })), [3, 2, 1])
})

test('thiếu giá trị luôn cuối ở cả hai chiều, 0 không phải thiếu', () => {
  const rows = [r(1), r(2, { views: 0 }), r(3, { views: 50 }), r(4, { views: NaN as unknown as number })]
  assert.deepEqual(ids(sortRows(rows, { key: 'views', dir: 'desc' })), [3, 2, 1, 4])
  assert.deepEqual(ids(sortRows(rows, { key: 'views', dir: 'asc' })), [2, 3, 1, 4])
})

test('thời lượng 0 coi là thiếu (hiển thị "—") nên xuống cuối', () => {
  const rows = [r(1, { duration_s: 0 }), r(2, { duration_s: 30 }), r(3, { duration_s: 10 }), r(4)]
  assert.deepEqual(ids(sortRows(rows, { key: 'duration_s', dir: 'asc' })), [3, 2, 1, 4])
  assert.deepEqual(ids(sortRows(rows, { key: 'duration_s', dir: 'desc' })), [2, 3, 1, 4])
})

test('mỗi metric sort đúng cột của nó', () => {
  const rows = [r(1, { likes: 5, orders: 9, gmv_usd: 1, sales_28d: 7, sales_90d: 1, duration_s: 30 }), r(2, { likes: 9, orders: 1, gmv_usd: 9, sales_28d: 1, sales_90d: 9, duration_s: 10 })]
  for (const [k, first] of [['likes', 2], ['orders', 1], ['gmv_usd', 2], ['sales_28d', 1], ['sales_90d', 2]] as const)
    assert.equal(sortRows(rows, { key: k, dir: 'desc' })[0].ref_no, first, k)
  assert.equal(sortRows(rows, { key: 'duration_s', dir: 'asc' })[0].ref_no, 2)
})

test('hoà thì theo ref_no tăng; không đổi mảng gốc', () => {
  const rows = [r(5, { views: 1 }), r(2, { views: 1 })]
  assert.deepEqual(ids(sortRows(rows, { key: 'views', dir: 'desc' })), [2, 5])
  assert.deepEqual(ids(rows), [5, 2])
})

test('unused_first: chưa dùng trước, view cao trước, thiếu view cuối', () => {
  const rows = [r(1, { views: 100 }), r(2, { views: 10 }), r(3), r(4, { views: 500 })]
  const used = new Set([1, 4])
  assert.deepEqual(ids(sortRows(rows, { key: 'unused_first', dir: 'desc' }, (x) => used.has(x.ref_no))), [2, 3, 4, 1])
})

test('nextSort: bấm lại đảo chiều, cột mới dùng chiều mặc định', () => {
  assert.deepEqual(nextSort(DEFAULT_SORT, 'ref_no'), { key: 'ref_no', dir: 'desc' })
  assert.deepEqual(nextSort(DEFAULT_SORT, 'views'), { key: 'views', dir: 'desc' })
  assert.deepEqual(nextSort({ key: 'views', dir: 'desc' }, 'views'), { key: 'views', dir: 'asc' })
  assert.deepEqual(nextSort({ key: 'views', dir: 'asc' }, 'duration_s'), { key: 'duration_s', dir: 'asc' })
  assert.deepEqual(nextSort({ key: 'unused_first', dir: 'desc' }, 'unused_first'), { key: 'unused_first', dir: 'desc' })
})

test('sortText', () => {
  assert.equal(sortText({ key: 'sales_90d', dir: 'asc' }), 'Bán 90 ngày ↑')
  assert.equal(sortText({ key: 'unused_first', dir: 'desc' }), 'Chưa dùng trước (view cao)')
})
