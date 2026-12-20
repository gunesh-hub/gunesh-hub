import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { detect, classifier, recognize, blackBottom, type Gray } from '../src/vision'
import { castleOptions, toMap, verifiedFen, epOptions } from '../src/photo'
import { fenSetup, setupFen } from '../src/game'

const predict = classifier(new Float32Array(Uint8Array.from(readFileSync('public/vision.bin')).buffer))
function fixture(name: string, w: number, h: number) {
  return { w, h, p: gunzipSync(readFileSync('tests/fixtures/' + name + '.gray.gz')) }
}
function scan(im: Gray) {
  const { found, q } = detect(im)
  assert.ok(found)
  const cells = recognize(im, q, predict)
  const flip = blackBottom(cells)
  return { map: toMap(cells, flip), flip, q }
}
test('photo • starting position, with on-board highlights', () => {
  const { map, flip } = scan(fixture('start', 512, 512))
  assert.equal(flip, false)
  assert.equal(verifiedFen(map, 'w', castleOptions(map).join(''), '-'), DEFAULT_POSITION)
})
test('photo • locate the board inside a broadcast and identify all squares', () => {
  const { map, flip, q } = scan(fixture('tv', 1280, 720))
  assert.ok(Math.abs(q[0].x - 502) < 4 && Math.abs(q[2].y - 650) < 4)
  assert.equal(flip, false)
  assert.equal(
    verifiedFen(map, 'b', '', '-'),
    'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/P2P1N2/1PP2PPP/RNBQ1RK1 b - - 0 1',
  )
})
test('photo • slanted board, black below, light variation and sensor noise', () => {
  const src = fixture('start', 512, 512),
    w = 980,
    h = 780,
    p = new Uint8Array(w * h).fill(42)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = x - 250,
        b = y - 90,
        u = (a + 0.1 * b) / 1.12,
        v = (b - 0.08 * a) / 1.04
      const i = Math.floor(u / (1 + v * 0.00013)),
        j = Math.floor(v / (1 + v * 0.00013))
      if (i < 0 || i > 511 || j < 0 || j > 511) continue
      const index = (z: number) => 448 - (z & ~63) + (z % 64)
      p[y * w + x] = Math.min(
        255,
        src.p[512 * index(j) + index(i)] * (0.82 + i / 3500) + ((31 * x + 17 * y) % 11),
      )
    }
  const { map, flip } = scan({ w, h, p })
  assert.ok(flip)
  assert.equal(setupFen(map, 'w', 'KQkq'), DEFAULT_POSITION)
})
test('photo • reject blank images, missing king and illegal turn', () => {
  assert.equal(detect({ w: 240, h: 320, p: new Uint8Array(240 * 320).fill(120) }).found, false)
  const map = fenSetup(DEFAULT_POSITION)
  delete map.e1
  assert.throws(() => verifiedFen(map, 'w', '', '-'), /king/)
  assert.throws(() => verifiedFen({ e1: 'wK', e8: 'bK', e6: 'wR' }, 'w', '', '-'), /in check/)
})
test('photo • optional en passant and castling rights are tied to the reviewed position', () => {
  const b = new Chess()
  for (const m of ['e4', 'a6', 'e5', 'd5']) b.move(m)
  const map = fenSetup(b.fen())
  assert.deepEqual(epOptions(map, 'w'), ['d6'])
  assert.deepEqual(epOptions(map, 'b'), [])
  assert.ok(new Chess(verifiedFen(map, 'w', '', 'd6')).moves().includes('exd6'))
  delete map.h8
  assert.deepEqual(castleOptions(map), ['K', 'Q', 'q'])
})
