import {
  Chess,
  DEFAULT_POSITION,
  SQUARES,
  type Color,
  type PieceSymbol,
  type Square,
  type Move,
} from 'chess.js'
export const names = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' }
export const side = (c: Color) => (c === 'w' ? 'White' : 'Black')
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
export const pieceName = (p: { type: PieceSymbol; color: Color }) => p.color + p.type.toUpperCase()
export type Game = {
  id: string
  chessCom?: string
  root: string
  moves: string[]
  at: number
  mode: 'board' | 'bot' | 'local'
  player: Color
  branches: string[][]
  headers: Record<string, string>
  date: number
}
export function fresh(root = DEFAULT_POSITION): Game {
  return {
    id: crypto.randomUUID(),
    root,
    moves: [],
    at: 0,
    mode: 'board',
    player: 'w',
    branches: [],
    headers: {},
    date: Date.now(),
  }
}
export function assertPosition(fen: string) {
  const b = new Chess(fen)
  if (!Number.isSafeInteger(b.moveNumber()) || b.moveNumber() > 100000)
    throw Error('Invalid move number.')
  const cells = b
    .board()
    .flat()
    .filter((p) => p !== null)
  if (b.isAttacked(b.findPiece({ type: 'k', color: other(b.turn()) })[0], b.turn()))
    throw Error('The side that just moved cannot be in check.')
  for (const color of ['w', 'b'] as Color[]) {
    const men = cells.filter((p) => p.color === color)
    const count = (type: string) => men.filter((p) => p.type === type).length
    const bishops = men.filter((p) => p.type === 'b')
    const extra =
      Math.max(0, count('q') - 1) +
      Math.max(0, count('r') - 2) +
      Math.max(0, count('n') - 2) +
      ['light', 'dark'].reduce(
        (n, s) => n + Math.max(0, bishops.filter((p) => b.squareColor(p.square) === s).length - 1),
        0,
      )
    if (count('p') + extra > 8 || men.length > 16)
      throw Error('Too many pieces or promoted pieces for ' + side(color) + '.')
    const rank = color === 'w' ? 1 : 8
    for (const [flag, file] of [
      ['k', 'h'],
      ['q', 'a'],
    ] as const) {
      if (
        b.getCastlingRights(color)[flag] &&
        (!b.findPiece({ color, type: 'r' }).includes((file + rank) as Square) ||
          !b.findPiece({ color, type: 'k' }).includes(('e' + rank) as Square))
      )
        throw Error('Castling rights require a king and rook on their starting squares.')
    }
  }
  const ep = fen.split(/\s+/)[3]
  if (ep && ep !== '-') {
    const pawn = b.get((ep[0] + (b.turn() === 'w' ? 5 : 4)) as Square)
    if (
      b.get(ep as Square) ||
      !pawn ||
      pawn.type !== 'p' ||
      pawn.color === b.turn() ||
      b.get((ep[0] + (b.turn() === 'w' ? 7 : 2)) as Square)
    )
      throw Error('Invalid en passant square.')
  }
  return b
}
export function importGame(input: string) {
  const s = input.trim()
  if (!s) throw Error('Paste a FEN or PGN first.')
  if (/^[rnbqkp1-8]+\//i.test(s)) return fresh(assertPosition(s).fen())
  const b = new Chess()
  b.loadPgn(s)
  const history = b.history({ verbose: true })
  const root = history[0]?.before || b.fen()
  assertPosition(b.getHeaders().FEN || root)
  if (!history.length && !b.getHeaders().FEN) throw Error('No game moves found.')
  if (history.some((m) => !m.from || m.san === '--'))
    throw Error('Only standard chess moves are supported.')
  const g = fresh(root)
  g.moves = history.map((m) => m.lan)
  g.at = g.moves.length
  g.headers = b.getHeaders()
  return g
}
export function position(g: Game, at = g.at) {
  const b = new Chess(g.root)
  for (const lan of g.moves.slice(0, at)) b.move(lan)
  return b
}
export function mainline(g: Game) {
  const b = new Chess(g.root)
  return g.moves.map((m) => b.move(m))
}
export function result(b: Chess) {
  return b.isCheckmate()
    ? side(other(b.turn())) + ' wins by checkmate'
    : b.isStalemate()
      ? 'Draw by stalemate'
      : b.isThreefoldRepetition()
        ? 'Draw by repetition'
        : b.isInsufficientMaterial()
          ? 'Draw by insufficient material'
          : b.isDrawByFiftyMoves()
            ? 'Draw by the 50-move rule'
            : ''
}
export function append(g: Game, move: string) {
  const moves = g.moves.slice(0, g.at).concat(move)
  const redo = g.moves[g.at] === move
  const branches = !redo && g.at < g.moves.length ? [g.moves, ...g.branches].slice(0, 40) : g.branches
  return {
    ...g,
    moves: redo ? g.moves : moves,
    at: g.at + 1,
    branches,
    date: Date.now(),
    headers: redo ? g.headers : { ...g.headers, Result: '*' },
  }
}
export function exportPgn(g: Game) {
  const b = position(g, g.moves.length)
  for (const [k, v] of Object.entries(g.headers))
    if (!['SetUp', 'FEN'].includes(k) && v) b.setHeader(k, v)
  if (b.isGameOver())
    b.setHeader('Result', b.isCheckmate() ? (b.turn() === 'w' ? '0-1' : '1-0') : '1/2-1/2')
  return b.pgn()
}
export function numbered(m: Move, includeBlack = true) {
  return m.before.split(' ')[5] + (m.color === 'w' ? '.' : includeBlack ? '...' : '')
}
export type Setup = Partial<Record<Square, string>>
export function fenSetup(fen: string): Setup {
  const b = new Chess(fen)
  return Object.fromEntries(SQUARES.flatMap((s) => (b.get(s) ? [[s, pieceName(b.get(s)!)]] : [])))
}
export function setupFen(map: Setup, turn: Color, rights: string) {
  let fen = ''
  SQUARES.forEach((s, i) => {
    const v = map[s]
    fen += !v ? '1' : v[0] === 'w' ? v[1] : v[1].toLowerCase()
    if (i % 8 === 7 && i !== 63) fen += '/'
  })
  return fen.replace(/1+/g, (v) => String(v.length)) + ' ' + turn + ' ' + (rights || '-') + ' - 0 1'
}
