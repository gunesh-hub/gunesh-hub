import { useEffect, useState } from 'react'
import { Chess, type Move } from 'chess.js'
import { ChartNoAxesCombined, RotateCcw, Target } from 'lucide-react'
import { Engine, display, type Score, terminalScore } from './engine'
import { assess, grades, explain } from './coach'
import { type Game, numbered } from './game'
export type Point = Score & { best: string; continuation: string[]; depth: number }
export async function evaluateAt(
  engine: Engine,
  g: Game,
  at: number,
  history: Move[],
  ms = 220,
): Promise<Point> {
  const b = new Chess(at ? history[at - 1].after : g.root)
  if (
    b.isGameOver() ||
    Array.from({ length: at + 1 }, (_, i) => (i ? history[i - 1].after : g.root)).filter(
      (f) => f.split(' ').slice(0, 4).join(' ') === b.fen().split(' ').slice(0, 4).join(' '),
    ).length >= 3
  ) {
    return { ...(b.isGameOver() ? terminalScore(b) : { cp: 0 }), best: '', continuation: [], depth: 0 }
  }
  const r = await engine.search({ ...g, at }, { full: false, pv: 1, depth: 14, time: ms })
  const l = r.lines[0]
  return {
    cp: l.cp,
    mate: l.mate,
    best: r.best,
    continuation: l.moves.slice(0, 10).map((m) => m.san),
    depth: l.depth,
  }
}
export const pointsText = (p: Score) => (p.mate === 0 ? 'Mate' : display(p))
export function Graph({ points, at, go }: { points: Point[]; at: number; go: (i: number) => void }) {
  const x = (i: number) => (i / Math.max(1, points.length - 1)) * 500
  const y = (s: Score) => 60 - 56 * Math.tanh(s.cp / 430)
  const path = points.map((p, i) => x(i) + ',' + y(p)).join(' ')
  return (
    <div className="chart">
      <svg
        viewBox="0 0 500 120"
        preserveAspectRatio="none"
        role="img"
        aria-label="White evaluation by move"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          go(Math.round(((e.clientX - r.left) / r.width) * (points.length - 1)))
        }}
      >
        <polygon points={'0,120 ' + path + ' 500,120'} fill="#dce2e1" />
        <line x1="0" y1="60" x2="500" y2="60" stroke="#838d88" strokeDasharray="5 5" />
        <polyline points={path} fill="none" stroke="#8dac6c" strokeWidth="2.5" />
        {points[at] && <line x1={x(at)} x2={x(at)} y1={0} y2={120} stroke="#5cba2d" strokeWidth={4} />}
      </svg>
    </div>
  )
}
export function Review({
  game,
  history,
  select,
  at,
  study,
  opening,
  onPoints,
}: {
  game: Game
  history: Move[]
  at: number
  select: (n: number) => void
  study: (n: number) => void
  opening: string
  onPoints: (p: Point[]) => void
}) {
  const [points, set] = useState<Point[]>([]),
    [retry, repeat] = useState(0),
    [error, fail] = useState('')
  const [filter, only] = useState(false)
  const n = history.length
  useEffect(() => {
    const worker = new Engine()
    let live = true
    const key = 'review.' + game.id
    const input = game.root + ' ' + game.moves.join(' ')
    const data: Point[] = []
    async function run() {
      if (!n) return
      try {
        const saved = JSON.parse(localStorage.getItem(key) || 'null')
        if (!retry && saved?.input === input && saved.data.length === n + 1) {
          set(saved.data)
          onPoints(saved.data)
          return
        }
      } catch {}
      try {
        for (let i = 0; i <= n && live; i++) {
          const p = await evaluateAt(worker, game, i, history)
          if (!live) return
          data.push(p)
          set([...data])
          onPoints([...data])
        }
        try {
          localStorage.setItem(key, JSON.stringify({ input, data }))
        } catch {}
      } catch (e) {
        if (live) fail((e as Error).message)
      } finally {
        worker.close()
      }
    }
    set([])
    onPoints([])
    fail('')
    void run()
    return () => {
      live = false
      worker.close()
    }
  }, [game.id, game.moves, retry])
  const stats = history
    .slice(0, Math.max(0, points.length - 1))
    .map((m, i) => ({ ...assess(points[i], points[i + 1], m, points[i].best), m, i }))
  const player = stats.filter(
    (x) => (game.mode !== 'bot' && !game.chessCom) || x.m.color === game.player,
  )
  const selected = stats[at - 1],
    p = points[at - 1]
  const counts = grades.map((grade) => player.filter((s) => s.grade === grade).length)
  const good = player.filter((v) => v.index < 3).length
  const pick = player.filter((v) => v.index >= 3).sort((a, b) => b.swing - a.swing)[0]
  const alt = selected && p?.best ? new Chess(selected.m.before).move(p.best) : null
  return (
    <div className="reviewContent column">
      <div className="row spread">
        <h2 className="row">
          <ChartNoAxesCombined /> Game review
        </h2>
        <button className="icon" title="Run review again" onClick={() => repeat((x) => x + 1)}>
          <RotateCcw />
        </button>
      </div>
      {!n ? (
        <p>Play some moves or import a PGN to review the game.</p>
      ) : (
        <>
          {game.chessCom && (
            <p className="reviewPlayer">
              {game.headers.White} vs {game.headers.Black} · {game.headers.Result}
              <br />
              Reviewing {game.headers[game.player === 'w' ? 'White' : 'Black']} as{' '}
              {game.player === 'w' ? 'White' : 'Black'}
            </p>
          )}
          <p>
            {opening} · {n} {n === 1 ? 'half-move' : 'half-moves'}
          </p>
          {error ? (
            <p className="error">{error}</p>
          ) : points.length < n + 1 ? (
            <>
              <p>
                Evaluating {points.length} of {n + 1} positions…
              </p>
              <progress value={points.length} max={n + 1} />
            </>
          ) : (
            <p>
              {good} of {game.chessCom ? 'your ' : ''}
              {player.length} {game.mode === 'bot' ? 'player ' : ''}
              {player.length === 1 ? 'move' : 'moves'} rated Good or better.{' '}
              {player.filter((v) => v.missed).length} missed winning chances.
            </p>
          )}
          {points.length >= 2 && <Graph points={points} at={at} go={select} />}
          <div className="grades">
            {grades.map((grade, i) => (
              <div key={grade}>
                <span className={'grade g' + i}>{grade}</span>
                <b>{counts[i]}</b>
              </div>
            ))}
          </div>
          {pick && (
            <button className="soft full" onClick={() => select(pick.i + 1)}>
              <Target />
              Review turning point · {numbered(pick.m)} {pick.m.san}
            </button>
          )}
          {selected && alt && (
            <div className="note column">
              <h3>
                {numbered(selected.m)} {selected.m.san} ·{' '}
                <span className={'g' + selected.index}>{selected.grade}</span>
              </h3>
              <p>
                {pointsText(p)} to {pointsText(points[at])} from White’s side.{' '}
                {selected.missed ? 'A winning chance slipped away. ' : ''}
                {selected.index > 0 && points[at].continuation.length
                  ? 'The engine reply is ' + points[at].continuation.slice(0, 4).join(' ') + '.'
                  : ''}
              </p>
              <p>
                <b>{alt.san}</b> · {explain(alt).why}
              </p>
              <p>{p.continuation.slice(0, 7).join(' ')}</p>
              <p>{explain(alt).lesson}</p>
              <button className="soft" onClick={() => study(at - 1)}>
                Study before {selected.m.san}
              </button>
            </div>
          )}
          <div className="row spread">
            <h3>Move report</h3>
            <button className="subtle" onClick={() => only(!filter)}>
              {filter ? 'Show all' : game.chessCom ? 'My mistakes' : 'Only mistakes'}
            </button>
          </div>
          <div>
            {filter && game.chessCom && !pick && points.length === n + 1 && (
              <p>No inaccuracies, mistakes or blunders found in your moves in this quick review.</p>
            )}
            {stats
              .filter((s) => !filter || (s.index >= 3 && (!game.chessCom || s.m.color === game.player)))
              .map(({ m, index, grade, i }) => (
                <button
                  className={'report row spread ' + (at === i + 1 ? 'selectedRow' : '')}
                  key={i}
                  onClick={() => select(i + 1)}
                >
                  <b>
                    {numbered(m)} {m.san}
                  </b>
                  <span className={'grade g' + index}>{grade}</span>
                  <span>{pointsText(points[i + 1])}</span>
                </button>
              ))}
          </div>
          <p className="meta">
            Quick review uses Stockfish 19 Lite at up to depth 14. Labels estimate how much each move
            changed the position. Recheck close decisions with a deeper search.
          </p>
        </>
      )}
    </div>
  )
}
