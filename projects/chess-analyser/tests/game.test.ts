import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import {
  importGame,
  assertPosition,
  position,
  append,
  exportPgn,
  setupFen,
  fenSetup,
  result,
} from '../src/game'
test('start board, editor, legal count', () => {
  assert.equal(setupFen(fenSetup(DEFAULT_POSITION), 'w', 'KQkq'), DEFAULT_POSITION)
  assert.equal(new Chess().perft(3), 8902)
  assert.throws(() => assertPosition('8/8/8/8/2kK4/8/8/8 w - - 0 1'))
  assert.throws(() => assertPosition('8/8/8/8/2k5/8/8/4K3 w K - 0 1'))
})
test('castling and en passant', () => {
  const c = assertPosition('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
  c.move('O-O')
  c.move('O-O-O')
  assert.equal(c.get('d8')?.type, 'r')
  assert.equal(c.get('f1')?.type, 'r')
  const ep = position(importGame('1. e4 a6 2. e5 d5'))
  ep.move('exd6')
  assert.equal(ep.get('d5'), undefined)
})
test('underpromotion, mate and draws', () => {
  const b = assertPosition('4k3/P7/8/8/8/8/8/4K3 w - - 0 1')
  b.move('a7a8n')
  assert.ok(b.isInsufficientMaterial())
  assert.match(result(position(importGame('1. f3 e5 2. g4 Qh4#'))), /checkmate/)
  assert.ok(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').isStalemate())
  assert.ok(position(importGame('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8')).isThreefoldRepetition())
  assert.ok(new Chess('r6k/8/6K1/8/8/8/8/8 b - - 100 70').isDrawByFiftyMoves())
})
test('PGN roundtrip and branches', () => {
  const g = importGame('1. e4 c5 2. Nf3')
  assert.equal(position(importGame(exportPgn(g))).fen(), position(g).fen())
  const h = append({ ...g, at: 1 }, 'e7e5')
  assert.deepEqual(h.branches[0], g.moves)
  assert.equal(position(h).history().join(' '), 'e4 e5')
})
test('custom black-to-move position preserves its full move number in PGN', () => {
  const g = importGame('4k3/8/8/8/8/8/4P3/4K3 b - - 0 31')
  const moved = append(g, 'e8d7')
  assert.equal(position(importGame(exportPgn(moved))).fen(), position(moved).fen())
})
