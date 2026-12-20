import { Chess, type Move, type Color } from 'chess.js'
import { type Game } from './game'
export type Score = { cp: number; mate?: number; wdl?: number[] }
export type Line = Score & { depth: number; moves: Move[] }
export type Analysis = {
  fen: string
  lines: Line[]
  best: string
  full: boolean
  depth: number
  ms: number
  limitReached: boolean
}
export type Options = { full: boolean; depth: number; time: number; pv: number; skill?: number }
export const display = (s: Score, short = false) =>
  s.mate === 0
    ? 'Mate'
    : s.mate !== undefined
      ? (s.mate > 0 ? '+' : '−') + 'M' + Math.abs(s.mate)
      : (s.cp > 0 ? '+' : '') + (s.cp / 100).toFixed(short ? 1 : 2)
export const cpLoss = (a: Score, b: Score, turn: Color) =>
  Math.max(0, (a.cp - b.cp) * (turn === 'w' ? 1 : -1))
export function comparison(a: Score, b: Score, turn: Color) {
  if (a.mate !== undefined || b.mate !== undefined) {
    if (a.mate === b.mate) return 'Same mate score'
    if (a.mate && b.mate && Math.sign(a.mate) === Math.sign(b.mate)) return 'Different mate distance'
    return b.mate ? 'Mate in this line' : 'Mate no longer shown'
  }
  const loss = cpLoss(a, b, turn)
  return loss <= 24 ? 'Close in value' : (loss / 100).toFixed(2) + ' pawns lower'
}
export function parsePV(s: string, fen: string): { index: number; line: Line } | null {
  const score = s.match(/ score (cp|mate) (-?\d+)/)
  const tokens = s.split(' pv ')[1]?.trim().split(/\s+/)
  if (!score || !tokens?.length || /upperbound|lowerbound/.test(s)) return null
  const b = new Chess(fen),
    sign = b.turn() === 'w' ? 1 : -1
  const mate = score[1] === 'mate' ? sign * Number(score[2]) : undefined
  const cp = mate !== undefined ? Math.sign(mate) * (100000 - Math.abs(mate)) : sign * Number(score[2])
  const wdl = s
    .match(/ wdl (\d+) (\d+) (\d+)/)
    ?.slice(1)
    .map(Number)
  if (wdl && sign < 0) wdl.reverse()
  const moves: Move[] = []
  for (const m of tokens.slice(0, 18)) {
    if (!/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(m)) return null
    try {
      moves.push(b.move(m))
    } catch {
      return null
    }
    if (b.isGameOver()) break
  }
  const depth = Number(s.match(/ depth (\d+)/)?.[1])
  return {
    index: Number(s.match(/ multipv (\d+)/)?.[1] || 1) - 1,
    line: { cp, mate, wdl, depth, moves },
  }
}
export function terminalScore(b: Chess): Score {
  if (!b.isGameOver()) throw Error('Game is in progress')
  return b.isCheckmate()
    ? { cp: b.turn() === 'w' ? -100000 : 100000, mate: b.turn() === 'w' ? -0 : 0 }
    : { cp: 0 }
}
type Port = {
  postMessage: (s: string) => void
  terminate: () => void
  onmessage: ((e: { data: string }) => void) | null
  onerror: ((e: unknown) => void) | null
}
export class Engine {
  private worker?: Port
  private cancelJob?: () => void
  private full = false
  private ready = false
  constructor(
    private makePort: (full: boolean) => Port = (full) =>
      new Worker(full ? '/full.js' : '/engine/lite-single.js') as unknown as Port,
  ) {}
  cancel() {
    this.cancelJob?.()
  }
  close() {
    this.cancel()
    this.worker?.terminate()
    this.worker = undefined
    this.ready = false
  }
  search(
    g: Pick<Game, 'root' | 'moves' | 'at'>,
    opts: Options,
    progress?: (depth: number) => void,
  ): Promise<Analysis> {
    this.cancel()
    if (this.worker && this.full !== opts.full) this.close()
    const board = new Chess(g.root)
    const trail = g.moves.slice(0, g.at)
    for (const m of trail) board.move(m)
    const fen = board.fen()
    if (board.isGameOver()) return Promise.reject(Error('Game over'))
    const count = Math.min(opts.pv, board.moves().length)
    const start = performance.now()
    return new Promise((resolve, reject) => {
      const worker = (this.worker ??= this.makePort(opts.full))
      this.full = opts.full
      let done = false,
        started = false,
        depth = 0
      let timer: ReturnType<typeof setTimeout>
      const stop = (error?: Error) => {
        if (done) return
        done = true
        clearTimeout(timer)
        worker.onmessage = null
        worker.onerror = null
        this.cancelJob = undefined
        if (error) {
          worker.terminate()
          this.worker = undefined
          this.ready = false
          reject(error)
        }
      }
      this.cancelJob = () => stop(new DOMException('Superseded', 'AbortError'))
      worker.onerror = () =>
        stop(Error('Stockfish could not start. Check your connection or select Quick in settings.'))
      timer = setTimeout(() => stop(Error('Engine download timed out. Try Quick in settings.')), 90000)
      const send = (s: string) => worker.postMessage(s)
      const configure = () => {
        send('setoption name Hash value ' + (opts.full ? 64 : 16))
        send('setoption name UCI_ShowWDL value true')
        send('setoption name Skill Level value ' + (opts.skill ?? 20))
        send('setoption name MultiPV value ' + count)
        send('ucinewgame')
        send('isready')
      }
      const byDepth = new Map<number, Map<number, string>>()
      worker.onmessage = ({ data }) => {
        if (done || typeof data !== 'string') return
        const s = data.trim()
        if (s === 'uciok') {
          this.ready = true
          configure()
        }
        if (s === 'readyok' && !started) {
          started = true
          clearTimeout(timer)
          timer = setTimeout(
            () => stop(Error('Search timed out. Try a shorter search.')),
            opts.time + 30000,
          )
          send('position fen ' + g.root + (trail.length ? ' moves ' + trail.join(' ') : ''))
          send('go depth ' + opts.depth + ' movetime ' + opts.time)
        }
        if (s.startsWith('info depth ') && s.includes(' pv ') && !/upperbound|lowerbound/.test(s)) {
          const d = Number(s.split(' ')[2]),
            i = Number(s.match(/ multipv (\d+)/)?.[1] || 1)
          if (!byDepth.has(d)) byDepth.set(d, new Map())
          byDepth.get(d)!.set(i, s)
          if (d > depth) {
            depth = d
            progress?.(depth)
          }
        }
        if (s.startsWith('bestmove ')) {
          const best = s.split(' ')[1]
          if (!board.moves({ verbose: true }).some((m) => m.lan === best)) {
            stop(Error('No valid engine move. Please retry.'))
            return
          }
          const rows = [...byDepth.values()].reverse()
          const matches = (r: Map<number, string>) =>
            opts.skill !== undefined || r.get(1)?.split(' pv ')[1]?.split(' ')[0] === best
          const batch = rows.find((r) => r.size >= count && matches(r)) ?? rows.find(matches)
          const lines: Line[] = []
          if (batch)
            for (let i = 1; i <= count; i++) {
              const parsed = parsePV(batch.get(i) || '', fen)
              if (parsed && !lines.some((l) => l.moves[0].lan === parsed.line.moves[0].lan))
                lines.push(parsed.line)
            }
          if (!lines.length) {
            stop(Error('No complete line was returned. Increase search time.'))
            return
          }
          stop()
          resolve({
            fen,
            lines,
            best,
            depth: lines[0].depth,
            ms: Math.round(performance.now() - start),
            full: opts.full,
            limitReached: lines[0].depth < opts.depth && lines[0].mate === undefined && !!opts.full,
          })
        }
      }
      if (this.ready) configure()
      else send('uci')
    })
  }
}
