import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { groupCriteria, flowLabelMap, type CritRow } from '../src/data/criteriaLogic.ts'

const row = (item_set: CritRow['item_set'], id: string, position: number): CritRow => ({ item_set, id, position, name: id, how: null, src: null, source_doc: null, version: null })
test('groupCriteria chia theo set và sắp theo position', () => {
  const g = groupCriteria([row('ads', 'Q2', 2), row('gate', 'G1', 1), row('ads', 'Q1', 1), row('rule', 'R1', 1)])
  assert.deepEqual(g.ads.map((r) => r.id), ['Q1', 'Q2'])
  assert.equal(g.gate.length, 1); assert.equal(g.social.length, 0); assert.equal(g.rule.length, 1)
})
test('flowLabelMap', () => {
  assert.deepEqual(flowLabelMap([{ flow: 'A', label: 'x', legacy: false, position: 1 }]), { A: 'x' })
})
test('criteria.ts hardcode đã bị xóa', () => { assert.equal(existsSync(new URL('../src/data/criteria.ts', import.meta.url)), false) })

import { pickDoc, type DocPage } from '../src/data/docPagesLogic.ts'
const dp = (slug: string, position: number): DocPage => ({ slug, grp: 'g', title: slug, short: slug, folder: slug, description: null, open_items: [], position })
test('pickDoc chọn đúng slug, không có thì lấy trang đầu', () => {
  const ps = [dp('a', 1), dp('b', 2)]
  assert.equal(pickDoc(ps, 'b')?.slug, 'b'); assert.equal(pickDoc(ps, 'zzz')?.slug, 'a'); assert.equal(pickDoc([], 'a'), undefined)
})
