import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'
import { importGame, fresh, position } from '../src/game'
import { Engine, parsePV } from '../src/engine'
import { DEFAULT_POSITION } from 'chess.js'

export function nodeEngine() {
  return new Engine((full) => {
    const worker: any = { onmessage: null, onerror: null }
    const child = spawn(process.execPath, [
      'node_modules/stockfish/bin/stockfish-19-' + (full ? '' : 'lite-') + 'single.js',
    ])
    createInterface({ input: child.stdout }).on('line', (data) => worker.onmessage?.({ data }))
    child.stdin.on('error', (e) => worker.onerror?.(e))
    worker.postMessage = (s: string) => child.stdin.write(s + '\n')
    worker.terminate = () => child.kill()
    return worker
  })
}
const opts = { depth: 10, time: 1500, pv: 3, full: false }
test('bad PV is rejected', () => {
  assert.equal(parsePV('info depth 9 multipv 1 score cp 38 pv e2e4 e7e3', DEFAULT_POSITION), null)
})
for (const full of [false, true])
  test(
    'real Stockfish ' +
      (full ? 'full' : 'quick') +
      ' finds mate, validates variations and white viewpoint',
    async () => {
      const e = nodeEngine()
      const g = importGame('1. f3 e5 2. g4')
      try {
        const r = await e.search(g, { ...opts, full })
        assert.equal(r.best, 'd8h4')
        assert.equal(r.lines[0].moves[0].san, 'Qh4#')
        assert.equal(r.lines[0].mate, -1)
        assert.equal(r.lines.length, 3)
        const a = await e.search(fresh(), { ...opts, full })
        assert.equal(new Set(a.lines.map((l) => l.moves[0].lan)).size, 3)
        for (const line of a.lines) {
          const b = position(fresh())
          for (const m of line.moves) assert.equal(b.move(m.lan).san, m.san)
        }
        console.log(
          'verified',
          full,
          a.lines.map((l) => [l.depth, l.cp, l.moves[0].san]),
        )
      } finally {
        e.close()
      }
    },
  )
test('a replacement job rejects the original search', async () => {
  const e = nodeEngine()
  const pending = e.search(fresh(), opts)
  const second = e.search(importGame('1. Nf3'), opts)
  await assert.rejects(pending, { name: 'AbortError' })
  assert.match((await second).fen, / b /)
  e.close()
})
test('low difficulty still plays a legal move independently of analysis', async () => {
  const e = nodeEngine(),
    g = importGame('1. e4')
  try {
    const r = await e.search(g, { ...opts, skill: 0, depth: 4, pv: 1 })
    assert.ok(position(g).move(r.best))
  } finally {
    e.close()
  }
})
