// Pixel coordinates are measured from the top left. Geometry is independent of whose turn it is.
export type Gray = { w: number; h: number; p: Uint8Array }
export type Point = { x: number; y: number }
export type Quad = [Point, Point, Point, Point]
export const labels = ['', 'wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP']
export const clamp = (x: number, max: number) => Math.min(Math.max(x, 0), max)
export function project([a, b, c, d]: Quad) {
  const x1 = b.x - c.x,
    x2 = d.x - c.x,
    y1 = b.y - c.y,
    y2 = d.y - c.y
  const zx = a.x - b.x + c.x - d.x,
    zy = a.y - b.y + c.y - d.y
  const div = x1 * y2 - x2 * y1
  const g = (zx * y2 - zy * x2) / div,
    h = (zy * x1 - zx * y1) / div
  const ax = b.x - a.x + g * b.x,
    bx = d.x - a.x + h * d.x
  const ay = b.y - a.y + g * b.y,
    by = d.y - a.y + h * d.y
  return (u: number, v: number) => {
    const z = 8 + g * u + h * v
    return { x: (ax * u + bx * v + 8 * a.x) / z, y: (ay * u + by * v + 8 * a.y) / z }
  }
}
export function valid(q: Quad) {
  return q.every((a, i) => {
    const b = q[(i + 1) % 4],
      c = q[(i + 2) % 4]
    return (b.x - a.x) * (c.y - b.y) - (c.x - b.x) * (b.y - a.y) > 1600
  })
}
export function middle(w: number, h: number) {
  const r = Math.min(w, h) * 0.45
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => ({ x: w / 2 + x * r, y: h / 2 + y * r })) as Quad
}
function pixel({ w, h, p }: Gray, x: number, y: number) {
  x = clamp(x - 0.5, w - 1.001)
  y = clamp(y - 0.5, h - 1.001)
  const i = Math.floor(y) * w + Math.floor(x),
    dx = x % 1,
    dy = y % 1
  return (1 - dy) * (p[i] * (1 - dx) + p[i + 1] * dx) + dy * (p[i + w] * (1 - dx) + p[i + w + 1] * dx)
}
function thumbnail(im: Gray) {
  const k = Math.max(1, Math.max(im.w, im.h) / 500),
    w = Math.round(im.w / k),
    h = Math.round(im.h / k)
  if (k === 1) return im
  const p = new Uint8Array(w * h)
  for (let i = 0; i < p.length; i++) {
    const x = ((i % w) + 0.5) * k,
      y = (Math.floor(i / w) + 0.5) * k,
      t = k * 0.21
    p[i] =
      (pixel(im, x - t, y - t) +
        pixel(im, x + t, y - t) +
        pixel(im, x - t, y + t) +
        pixel(im, x + t, y + t)) /
      4
  }
  return { w, h, p }
}
type Peak = Point & { sign: number; score: number }
// Opposite diagonals have similar luminance around an internal checkerboard crossing.
// The inner sample peaks at the boundary, the outer ones reject lines through pieces.
function crossings({ w, h, p }: Gray, r: number) {
  const score = new Float32Array(w * h)
  function delta(i: number, t: number) {
    const a = p[i - t * w - t],
      b = p[i - t * w + t],
      c = p[i + t * w + t],
      d = p[i + t * w - t]
    return a + c - b - d - 0.8 * Math.sign(a + c - b - d) * (Math.abs(a - c) + Math.abs(b - d))
  }
  for (let y = r; y < h - r; y++)
    for (let i = y * w + r; i < (y + 1) * w - r; i++) {
      const a = delta(i, r),
        b = delta(i, Math.ceil(r / 2)),
        c = delta(i, 1)
      if (a * b > 0 && b * c > 0) score[i] = a + b + c * 0.5
    }
  const peaks: Peak[] = []
  for (let y = r; y < h - r; y++)
    for (let x = r; x < w - r; x++) {
      const i = y * w + x,
        s = score[i],
        m = Math.abs(s)
      if (
        m < 75 ||
        m < Math.abs(score[i - 1]) ||
        m < Math.abs(score[i + 1]) ||
        m < Math.abs(score[i - w]) ||
        m < Math.abs(score[i + w])
      )
        continue
      peaks.push({ x: x + 0.5, y: y + 0.5, sign: Math.sign(s), score: m })
    }
  const keep: Peak[] = [],
    mask = new Uint8Array(w * h)
  const radius = r * 2
  for (const peak of peaks.sort((a, b) => b.score - a.score)) {
    const i = Math.floor(peak.y) * w + Math.floor(peak.x)
    if (mask[i]) continue
    keep.push(peak)
    for (let j = -radius; j <= radius; j++) {
      const start = i + j * w
      mask.fill(1, Math.max(0, start - radius), Math.max(0, start + radius + 1))
    }
    if (keep.length === 560) break
  }
  return keep
}
function hypotheses(im: Gray) {
  const { w, h, p } = im,
    short = Math.min(w, h)
  const choices: { q: Quad; score: number }[] = []
  const acc = new Float32Array(14 * 14)
  // Use three adjacent crossings to propose a grid, then vote on the board boundaries.
  for (const r of [5, 3, 2]) {
    const peaks = crossings(im, r)
    let budget = 14000
    for (const a of peaks) {
      if (budget <= 0) break
      const across: Point[] = [],
        down: Point[] = []
      for (const b of peaks) {
        if (a.sign === b.sign) continue
        const x = b.x - a.x,
          y = b.y - a.y,
          dist = Math.max(x, y)
        if (dist < Math.max(r * 4.7, short * 0.026, 10) || dist > Math.min(short * 0.173, r * 16))
          continue
        if (Math.abs(y) < x * 0.36) across.push({ x, y })
        else if (Math.abs(x) < y * 0.36) down.push({ x, y })
      }
      for (const u of across)
        for (const v of down) {
          if (
            u.x / v.y < 0.68 ||
            u.x / v.y > 1.48 ||
            Math.abs(u.y / u.x + v.x / v.y) > 0.32 ||
            budget-- <= 0
          )
            continue
          const dx = Math.max(1, Math.round(0.13 * u.x)),
            dy = Math.max(1, Math.round(0.13 * v.y))
          const l = dy * w + dx,
            m = dy * w - dx
          let best = 0,
            bx = 0,
            by = 0
          for (let j = 1; j <= 13; j++) {
            let row = 0
            for (let i = 1; i <= 13; i++) {
              const x = Math.floor(a.x + (i - 7) * u.x + (j - 7) * v.x),
                y = Math.floor(a.y + (i - 7) * u.y + (j - 7) * v.y)
              const z = 14 * j + i,
                k = y * w + x,
                sign = (i + j) % 2 ? -a.sign : a.sign
              if (x >= dx && x < w - dx && y >= dy && y < h - dy) {
                const diff = (p[k - l] + p[k + l] - p[k - m] - p[k + m]) * sign
                row += Math.min(160, Math.max(-80, diff))
              }
              acc[z] = acc[z - 14] + row
              if (i < 7 || j < 7 || sign !== 1) continue
              const sum = acc[z] - acc[z - 7] - acc[z - 98] + acc[z - 105]
              if (sum > best) {
                best = sum
                bx = i - 14
                by = j - 14
              }
            }
          }
          if (best < 1350) continue
          const q = [
            [0, 0],
            [8, 0],
            [8, 8],
            [0, 8],
          ].map(([x, y]) => ({
            x: a.x + (bx + x) * u.x + (by + y) * v.x,
            y: a.y + (bx + x) * u.y + (by + y) * v.y,
          })) as Quad
          if (
            q.some(
              (t) => t.x < -0.7 * u.x || t.x > w + 0.7 * u.x || t.y < -0.7 * v.y || t.y > h + 0.7 * v.y,
            )
          )
            continue
          const match = choices.find((o) =>
            o.q.every((c, i) => Math.hypot(c.x - q[i].x, c.y - q[i].y) < 0.65 * u.x),
          )
          if (match) {
            if (match.score < best) Object.assign(match, { score: best, q })
          } else choices.push({ q, score: best })
          if (choices.length > 60) choices.sort((a, b) => b.score - a.score).splice(24)
        }
    }
  }
  return choices.sort((a, b) => b.score - a.score).slice(0, 14)
}
// Score each crossing at several distances from its center. Robust clipping limits
// the influence of last-move highlights, labels and graphics over the broadcast.
function contrast(im: Gray, q: Quad, t: number) {
  const f = project(q)
  let score = 0
  function read(x: number, y: number) {
    const a = f(x, y)
    return pixel(im, a.x, a.y)
  }
  for (let i = 1; i < 8; i++)
    for (let j = 1; j < 8; j++) {
      const d = read(i - t, j - t) + read(i + t, j + t) - read(i - t, j + t) - read(i + t, j - t)
      score += Math.max(-65, Math.min(180, (i + j) % 2 ? -d : d))
    }
  return score / 98
}
function refine(im: Gray, q: Quad, stages: number[]) {
  const scale = (Math.abs(q[1].x - q[0].x) + Math.abs(q[3].y - q[0].y)) / 16
  for (const t of stages) {
    let top = contrast(im, q, t)
    for (let pass = 0; pass < 4; pass++) {
      let changed = false
      for (const c of q)
        for (const k of ['x', 'y'] as const) {
          const base = c[k]
          let best = base
          for (const sign of [-1, 1]) {
            c[k] = clamp(base + sign * scale * t * (pass < 2 ? 0.88 : 0.45), k === 'x' ? im.w : im.h)
            const score = contrast(im, q, t)
            if (score > top + 0.003) {
              top = score
              best = c[k]
            }
          }
          c[k] = best
          changed ||= best !== base
        }
      if (!changed) break
    }
  }
}
export function detect(im: Gray) {
  const small = thumbnail(im)
  const candidates = hypotheses(small)
  const { w, h } = small
  if (Math.abs(w - h) < 0.13 * w)
    candidates.push({
      score: 0,
      q: [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
      ],
    })
  let best = 0,
    result: Quad | undefined
  for (const { q } of candidates) {
    if (!valid(q)) continue
    refine(small, q, [0.16, 0.095, 0.055, 0.03])
    const score = 0.45 * contrast(small, q, 0.095) + 0.55 * contrast(small, q, 0.04)
    if (score > best && valid(q)) {
      best = score
      result = q
    }
  }
  if (!result || best < 17) return { q: middle(im.w, im.h), found: false }
  const q = result.map((a) => ({ x: (a.x * im.w) / w, y: (a.y * im.h) / h })) as Quad
  refine(im, q, [0.035, 0.02, 0.012])
  return { q, found: true }
}

// Tiny local convolutional network, with the weights in PyTorch row-major order.
// The caller loads the static weights once. No image data leaves this module.
export function classifier(weights: Float32Array) {
  let offset = 0
  function take(n: number) {
    const v = weights.subarray(offset, offset + n)
    offset += n
    return v
  }
  function layer(size: number, inputs: number, outputs: number) {
    const wt = take(inputs * outputs * 9),
      bias = take(outputs),
      n = size + 2,
      half = size / 2
    const padded = new Float32Array(n * n * inputs),
      pool = new Float32Array(half * half * outputs)
    return (input: Float32Array) => {
      for (let c = 0, i = 0; c < inputs; c++)
        for (let y = 1; y <= size; y++)
          for (let x = 1; x <= size; x++) padded[c * n * n + y * n + x] = input[i++]
      pool.fill(0)
      for (let f = 0; f < outputs; f++)
        for (let y = 0; y < size; y++)
          for (let x = 0; x < size; x++) {
            let sum = bias[f],
              k = f * inputs * 9
            for (let c = 0; c < inputs; c++) {
              let a = (c * n + y) * n + x
              for (let row = 0; row < 3; row++, a += n) {
                sum += padded[a] * wt[k++] + padded[a + 1] * wt[k++] + padded[a + 2] * wt[k++]
              }
            }
            const j = (f * half + (y >> 1)) * half + (x >> 1)
            if (sum > pool[j]) pool[j] = sum
          }
      return pool
    }
  }
  function linear(n: number, out: number, relu = false) {
    const wt = take(n * out),
      bias = take(out),
      p = new Float32Array(out)
    return (v: Float32Array) => {
      for (let i = 0; i < out; i++) {
        let s = bias[i]
        for (let j = 0; j < n; j++) s += v[j] * wt[i * n + j]
        p[i] = relu ? Math.max(0, s) : s
      }
      return p
    }
  }
  const a = layer(24, 1, 12),
    b = layer(12, 12, 20),
    c = layer(6, 20, 32),
    d = linear(288, 64, true),
    e = linear(64, 13)
  if (weights.length !== offset) throw Error('The scanner could not load. Refresh and try again.')
  return (input: Float32Array) => {
    const logits = e(d(c(b(a(input)))))
    const top = Math.max(...logits)
    const prob = 1 / logits.reduce((s, n) => s + Math.exp((n - top) / 1.5), 0)
    return { piece: labels[logits.indexOf(top)], prob }
  }
}
export type Prediction = { piece: string; prob: number }
export function recognize(im: Gray, q: Quad, classify: ReturnType<typeof classifier>) {
  if (!valid(q)) throw Error('Place the four corners around the entire board.')
  const f = project(q),
    input = new Float32Array(576)
  const cells: Prediction[] = []
  for (let i = 0; i < 64; i++) {
    for (let j = 0; j < 576; j++) {
      const u = (i % 8) + ((j % 24) + 0.5) / 24,
        v = Math.floor(i / 8) + (Math.floor(j / 24) + 0.5) / 24
      let value = 0
      for (let k = 0; k < 4; k++) {
        const p = f(u + (k % 2 ? 0.01 : -0.01), v + (k < 2 ? 0.01 : -0.01))
        value += pixel(im, p.x, p.y)
      }
      input[j] = value / 510 - 1
    }
    cells.push(classify(input))
  }
  return cells
}
export function blackBottom(cells: Prediction[]) {
  return (
    cells.reduce(
      (v, c, i) =>
        v +
        (c.piece
          ? (c.piece[0] === 'w' ? 1 : -1) * (Math.floor(i / 8) - 3.5) * (c.piece[1] === 'P' ? 2 : 1)
          : 0),
      0,
    ) < 0
  )
}
