import { Chess, SQUARES, type Color, type Square } from 'chess.js'
import { pieceName, assertPosition, setupFen, side, type Setup } from './game'
import { type Gray, type Prediction } from './vision'

export type Photo = { canvas: HTMLCanvasElement; image: Gray }
export function filePhoto(file: File): Promise<Photo> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(Error('Could not open that image. Try a JPEG, PNG or screenshot.'))
    }
    img.onload = () => {
      URL.revokeObjectURL(url)
      try {
        const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.naturalWidth * k)
        canvas.height = Math.round(img.naturalHeight * k)
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = 'white'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(readCanvas(canvas))
      } catch (e) {
        reject(e)
      }
    }
    img.src = url
  })
}
function readCanvas(canvas: HTMLCanvasElement): Photo {
  const { width: w, height: h } = canvas
  if (Math.min(w, h) < 96) throw Error('Try a larger photo with all 64 squares visible.')
  const raw = canvas.getContext('2d')!.getImageData(0, 0, w, h).data
  const p = new Uint8Array(w * h)
  for (let i = 0; i < p.length; i++)
    p[i] = (77 * raw[i * 4] + 150 * raw[i * 4 + 1] + 29 * raw[i * 4 + 2]) >> 8
  return { canvas, image: { w, h, p } }
}
// Render an example with the same local assets as the main board. The scanner receives pixels only.
export async function examplePhoto() {
  const game = new Chess()
  for (const m of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']) game.move(m)
  const canvas = document.createElement('canvas')
  canvas.width = 800
  canvas.height = 576
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#242831'
  ctx.fillRect(0, 0, 800, 576)
  ctx.fillStyle = '#fafafa'
  ctx.font = 'bold 22px sans-serif'
  ctx.fillText('Black', 578, 62)
  ctx.fillText('White', 578, 476)
  ctx.fillStyle = '#b5ed78'
  ctx.fillText('White to move', 578, 294)
  ctx.font = '32px monospace'
  ctx.fillStyle = '#fafafa'
  ctx.fillText('14:52', 578, 104)
  ctx.fillText('14:48', 578, 518)
  await Promise.all(
    SQUARES.map(async (s, i) => {
      const x = 32 + (i % 8) * 64,
        y = 32 + Math.floor(i / 8) * 64
      ctx.fillStyle = game.squareColor(s) === 'light' ? '#f1e1c5' : '#b48664'
      ctx.fillRect(x, y, 64, 64)
      const piece = game.get(s)
      if (!piece) return
      const img = new Image()
      img.src = '/pieces/' + pieceName(piece) + '.svg'
      await img.decode()
      ctx.drawImage(img, x, y, 64, 64)
    }),
  )
  return readCanvas(canvas)
}
export function orderFor(flip: boolean) {
  return flip ? [...SQUARES].reverse() : SQUARES
}
export function toMap(cells: Prediction[], flip: boolean): Setup {
  const order = orderFor(flip)
  return Object.fromEntries(cells.flatMap((c, i) => (c.piece ? [[order[i], c.piece]] : [])))
}
export function castleOptions(map: Setup) {
  return [...'KQkq'].filter((_, i) => {
    const color = i < 2 ? 'w' : 'b',
      rank = i < 2 ? '1' : '8'
    return (
      map[('e' + rank) as Square] === color + 'K' &&
      map[((i % 2 ? 'a' : 'h') + rank) as Square] === color + 'R'
    )
  })
}
export function epOptions(map: Setup, turn: Color) {
  const white = turn === 'w',
    rank = white ? '5' : '4'
  const files = 'abcdefgh'
  return [...files].flatMap((file, i) => {
    const target = (file + (white ? '6' : '3')) as Square
    if (
      map[target] ||
      map[(file + (white ? '7' : '2')) as Square] ||
      map[(file + rank) as Square] !== (white ? 'bP' : 'wP')
    )
      return []
    return [i - 1, i + 1].some((j) => map[(files[j] + rank) as Square] === turn + 'P') ? [target] : []
  })
}
export function verifiedFen(map: Setup, turn: Color, rights: string, ep: string) {
  for (const color of ['w', 'b'] as const) {
    if (Object.values(map).filter((id) => id === color + 'K').length !== 1)
      throw Error('Check the ' + side(color) + ' king. There must be exactly one.')
  }
  if (SQUARES.some((s) => /[18]/.test(s) && map[s]?.[1] === 'P'))
    throw Error('Check for pawns on the first or last rank.')
  const fen = setupFen(map, turn, rights).replace(' - 0 1', ' ' + ep + ' 0 1')
  assertPosition(fen)
  return fen
}
