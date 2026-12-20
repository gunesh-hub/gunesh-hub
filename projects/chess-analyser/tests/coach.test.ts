import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { assess, explain } from '../src/coach'
test('coaching is derived from board changes', () => {
  const b = new Chess()
  const info = explain(b.move('e4'))
  assert.match(info.why, /d5/)
  assert.match(info.why, /bishop on f1/)
  b.move('e5')
  const n = b.move('Nf3')
  assert.ok(explain(n).attacks.includes('e5'))
  assert.equal(assess({ cp: 19 }, { cp: 12 }, n, 'd2d4').grade, 'Excellent')
})
test('a mate allowed and a mate delivered are distinguished', () => {
  const b = new Chess()
  b.move('f3')
  b.move('e5')
  const m = b.move('g4')
  assert.equal(assess({ cp: 0 }, { mate: -1, cp: -99999 }, m, 'e2e4').grade, 'Blunder')
  assert.match(explain(b.move('Qh4#')).why, /checkmate/)
})
import { immediateDanger } from '../src/coach'
test('calculates a specific mate threat and verifies that a defense removes it', () => {
  const b = new Chess()
  b.move('f3')
  b.move('e5')
  assert.equal(immediateDanger(b.fen()), '') // g3 can still block the check
  b.loadPgn('1. e4 e5 2. Bc4 Nc6 3. Qh5')
  assert.match(immediateDanger(b.fen()), /Qxf7#/)
  b.move('g6')
  assert.equal(immediateDanger(b.fen()), '')
})
