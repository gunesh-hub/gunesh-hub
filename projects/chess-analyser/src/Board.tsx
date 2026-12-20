import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Chess, SQUARES, type Square, type Move } from 'chess.js'
import { names, pieceName, side, type Setup } from './game'
import { display, type Score } from './engine'

export type Arrow = [Square, Square, 'best' | 'attack' | 'defend' | 'threat']
export function Piece({ id, alt = false }: { id: string; alt?: boolean }) {
  return (
    <img
      className="piece"
      draggable={false}
      alt=""
      src={'/' + (alt ? 'alternate' : 'pieces') + '/' + id + '.svg'}
    />
  )
}
export function EvalBar({ score, flip }: { score?: Score; flip: boolean }) {
  const share = score ? Math.min(97, Math.max(3, 50 + 47 * Math.tanh(score.cp / 475))) : 50
  const positive = (score?.cp ?? 0) >= 0
  return (
    <div
      className={'eval ' + (flip ? 'flipped' : '')}
      title={score ? 'White evaluation ' + display(score) : 'Evaluation pending'}
    >
      <div style={{ height: share + '%' }} />
      <b className={(positive !== flip ? 'bottom' : 'top') + (positive ? ' pos' : ' neg')}>
        {score
          ? score.mate !== undefined && score.mate === 0
            ? '#'
            : display(score, true).replace(/^\+/, '')
          : '–'}
      </b>
    </div>
  )
}
export function Board({
  game,
  flip = false,
  theme,
  alt,
  arrows = [],
  last,
  onMove,
  edit,
  paint,
  flagged,
}: {
  game: Chess
  flip?: boolean
  theme: string
  alt: boolean
  arrows?: Arrow[]
  last?: Move
  onMove?: (m: Move) => void
  edit?: Setup
  flagged?: Square[]
  paint?: (s: Square) => void
}) {
  const board = useRef<HTMLDivElement>(null)
  const [selection, select] = useState<Square>()
  const [promo, setPromo] = useState<Move[]>([])
  const [drag, setDrag] = useState<{ s: Square; x: number; y: number }>()
  const down = useRef<
    { s: Square; x: number; y: number; active: boolean; selected?: Square } | undefined
  >(undefined)
  const fen = game.fen()
  useEffect(() => {
    select(undefined)
    setPromo([])
    setDrag(undefined)
    down.current = undefined
  }, [fen, flip, edit])
  const order = flip ? [...SQUARES].reverse() : SQUARES
  const legal = selection ? game.moves({ verbose: true, square: selection }) : []
  const check = game.isCheck() ? game.findPiece({ type: 'k', color: game.turn() })[0] : undefined
  const squareAt = (x: number, y: number) => {
    const r = board.current!.getBoundingClientRect()
    const a = Math.floor((8 * (x - r.left)) / r.width),
      b = Math.floor((8 * (y - r.top)) / r.height)
    return a < 0 || b < 0 || a >= 8 || b >= 8 ? undefined : order[a + b * 8]
  }
  const propose = (from: Square, to: Square) => {
    const moves = game.moves({ verbose: true, square: from }).filter((m) => m.to === to)
    if (!moves.length) return false
    if (moves.length > 1) setPromo(moves)
    else onMove?.(moves[0])
    select(undefined)
    return true
  }
  const choose = (sq: Square, previous?: Square) => {
    if (edit) {
      paint?.(sq)
      return
    }
    if (!onMove) return
    if (previous && propose(previous, sq)) return
    select(previous !== sq && game.get(sq)?.color === game.turn() ? sq : undefined)
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary || promo.length || (!onMove && !edit)) return
    const s = squareAt(e.clientX, e.clientY)
    if (!s) return
    const active = !edit && game.get(s)?.color === game.turn()
    down.current = { s, x: e.clientX, y: e.clientY, active, selected: selection }
    if (active) select(s)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function motion(e: PointerEvent<HTMLDivElement>) {
    const d = down.current
    if (d?.active && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) {
      const r = board.current!.getBoundingClientRect()
      setDrag({ s: d.s, x: e.clientX - r.left, y: e.clientY - r.top })
    }
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    const d = down.current
    down.current = undefined
    setDrag(undefined)
    if (!d) return
    const end = squareAt(e.clientX, e.clientY)
    if (!end) return
    if (d.active && end !== d.s) {
      if (!propose(d.s, end)) select(d.s)
    } else choose(end, d.selected)
  }
  const point = (s: Square) => [(order.indexOf(s) % 8) + 0.5, Math.floor(order.indexOf(s) / 8) + 0.5]
  return (
    <div
      className={'chessboard ' + theme}
      ref={board}
      onPointerDown={start}
      onPointerUp={release}
      onPointerMove={motion}
      onPointerCancel={() => {
        down.current = undefined
        setDrag(undefined)
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {order.map((s, i) => {
        const p = game.get(s),
          id = edit ? edit[s] : p ? pieceName(p) : undefined
        const target = legal.some((m) => m.to === s),
          best = !selection && arrows.some((a) => a[2] === 'best' && a[1] === s)
        const cl = [
          'sq',
          flagged?.includes(s) ? 'uncertain' : '',
          game.squareColor(s),
          last && [last.from, last.to].includes(s) ? 'last' : '',
          s === selection ? 'selected' : '',
          !edit && s === check ? 'check' : '',
          best ? 'reco' : '',
          target ? (id ? 'take' : 'dot') : '',
        ].join(' ')
        const old = last?.to === s ? point(last.from) : point(s)
        const [x, y] = point(s)
        return (
          <button
            key={s}
            className={cl}
            aria-label={
              s +
              (id
                ? ' ' + side(id[0] as 'w' | 'b') + ' ' + names[id[1].toLowerCase() as keyof typeof names]
                : '')
            }
            onClick={(e) => {
              if (e.detail === 0) choose(s, selection)
            }}
          >
            {i % 8 === 0 && <span className="rank">{s[1]}</span>}
            {i >= 56 && <span className="file">{s[0]}</span>}
            {id && drag?.s !== s && (
              <span
                className={'man ' + (last?.to === s ? 'justMoved' : '')}
                key={id + (last?.to === s ? last.lan : '')}
                style={
                  {
                    '--x': (old[0] - x) * 100 + '%',
                    '--y': (old[1] - y) * 100 + '%',
                  } as React.CSSProperties
                }
              >
                <Piece id={id} alt={alt} />
              </span>
            )}
          </button>
        )
      })}
      {!selection && arrows.length > 0 && (
        <svg className="annotations" viewBox="0 0 8 8" aria-hidden="true">
          {arrows.map(([a, b, kind], i) => {
            const [x, y] = point(a),
              [ex, ey] = point(b),
              distance = Math.hypot(ex - x, ey - y),
              angle = (Math.atan2(ey - y, ex - x) * 180) / Math.PI
            const t = kind === 'best' ? 1 : 0.65
            return (
              <g
                key={i}
                transform={'translate(' + x + ' ' + y + ') rotate(' + angle + ')'}
                className={kind}
              >
                <path
                  d={
                    'M .21 ' +
                    -0.087 * t +
                    ' H' +
                    (distance - 0.39 * t) +
                    ' v' +
                    -0.15 * t +
                    ' L' +
                    (distance - 0.015) +
                    ' 0 L' +
                    (distance - 0.39 * t) +
                    ' ' +
                    0.237 * t +
                    ' v' +
                    -0.15 * t +
                    ' H.21Z'
                  }
                  strokeLinejoin="round"
                />
              </g>
            )
          })}
        </svg>
      )}
      {drag && game.get(drag.s) && (
        <span className="drag" style={{ left: drag.x, top: drag.y }}>
          <Piece id={pieceName(game.get(drag.s)!)} alt={alt} />
        </span>
      )}
      {promo.length > 0 && (
        <div className="overlay promotion">
          <div>
            <strong>Promote pawn</strong>
            <div className="flex">
              {['q', 'r', 'b', 'n'].map((type) => (
                <button
                  key={type}
                  aria-label={'Promote to ' + type}
                  onClick={() => {
                    onMove?.(promo.find((m) => m.promotion === type)!)
                    setPromo([])
                  }}
                >
                  <Piece id={game.turn() + type.toUpperCase()} alt={alt} />
                </button>
              ))}
            </div>
            <button onClick={() => setPromo([])}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  )
}
