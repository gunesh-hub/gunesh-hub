import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { grandmaster } from '../src/grandmaster'
import { upgradePrefs, defaults } from '../src/settings'
import { facts } from '../src/coach'
import { readFileSync } from 'node:fs'

test('Grandmaster upgrade preserves browser preferences and subsequent coach choices', () => {
  const prefs = upgradePrefs({ level: 'Beginner', theme: 'ocean', auto: false, time: 20000 })
  assert.equal(prefs.level, 'Grandmaster')
  assert.equal(prefs.theme, 'ocean')
  assert.equal(prefs.auto, false)
  assert.equal(prefs.time, 20000)
  assert.equal(upgradePrefs({ ...prefs, level: 'Intermediate' }).level, 'Intermediate')
  assert.equal(defaults.auto, true)
  assert.equal(defaults.practiceHints, false)
})
test('White and Black candidate comparisons respect the player perspective', () => {
  for (const white of [true, false]) {
    const b = new Chess()
    if (!white) b.move('e4')
    const fen = b.fen()
    const lines = (white ? ['e4', 'd4'] : ['e5', 'c5']).map((m, i) => ({
      cp: (35 - 15 * i) * (white ? 1 : -1),
      depth: 18,
      moves: [new Chess(fen).move(m)],
    }))
    const a = {
      fen,
      lines,
      ms: 234,
      limitReached: false,
      best: lines[0].moves[0].lan,
      depth: 18,
      full: true,
    }
    const report = grandmaster(a)
    assert.equal(report.considered[1].delta, 15)
    assert.match(report.considered[1].label, /Close/)
    assert.equal(report.replyCount, new Chess(lines[0].moves[0].after).moves().length)
    assert.equal(facts(a, 'Grandmaster').calculation?.who, white ? 'White' : 'Black')
    assert.equal(facts(a, 'Advanced').calculation, undefined)
  }
})
test('A mating continuation reports no legal replies and avoids a fictitious cp gap', () => {
  const b = new Chess()
  b.loadPgn('1. f3 e5 2. g4')
  const fen = b.fen()
  const line = { cp: -99999, mate: -1, depth: 15, moves: [b.move('Qh4#')] }
  const report = grandmaster({
    fen,
    lines: [line],
    ms: 237,
    limitReached: false,
    best: 'd8h4',
    depth: 15,
    full: false,
  })
  assert.match(report.balance, /checkmate/)
  assert.equal(report.replyCount, 0)
  assert.deepEqual(report.detail, [])
  assert.equal(report.considered[0].delta, undefined)
})
test('The app manifest and icons are served as same-origin assets', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
  assert.equal(manifest.start_url, '/')
  assert.equal(manifest.display, 'standalone')
  for (const size of [192, 512]) {
    const path = manifest.icons.find((i: { sizes: string }) => i.sizes === size + 'x' + size).src
    const icon = readFileSync('public' + path)
    assert.equal(icon.readUInt32BE(16), size)
    assert.equal(icon.readUInt32BE(20), size)
  }
})
