import { useRef, useState, useEffect, type PointerEvent } from 'react'
import {
  Camera,
  ImageUp,
  ScanLine,
  ScanSearch,
  Undo2,
  Eraser,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react'
import { Chess, DEFAULT_POSITION, type Color, type Square } from 'chess.js'
import { Board, Piece } from './Board'
import { Modal, Pick } from './Dialogs'
import { names, side, setupFen } from './game'
import type { Settings } from './settings'
import {
  examplePhoto,
  filePhoto,
  toMap,
  verifiedFen,
  orderFor,
  castleOptions,
  epOptions,
  type Photo,
} from './photo'
import { blackBottom, project, clamp, valid, type Prediction, type Quad } from './vision'

const placeholder = new Chess()
const corners = ['Top left', 'Top right', 'Bottom right', 'Bottom left']
function Frame({ photo, q, adjust }: { photo: Photo; q: Quad; adjust: (q: Quad) => void }) {
  const holder = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; start: Quad }>(undefined)
  useEffect(() => {
    const host = holder.current!
    host.replaceChildren(photo.canvas)
    return () => host.replaceChildren()
  }, [photo])
  const { w, h } = photo.image
  function move(i: number, x: number, y: number, src: Quad) {
    const next = src.map((pt, j) => (j === i ? { x: clamp(x, w), y: clamp(y, h) } : pt)) as Quad
    if (valid(next)) adjust(next)
  }
  function motion(e: PointerEvent<HTMLButtonElement>, i: number) {
    const d = drag.current
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = holder.current!.getBoundingClientRect()
    move(
      i,
      d.start[i].x + ((e.clientX - d.x) * w) / r.width,
      d.start[i].y + ((e.clientY - d.y) * h) / r.height,
      d.start,
    )
  }
  const f = project(q)
  return (
    <div className="imageWell">
      <div
        className="scanFrame"
        style={{ width: 'min(100%, ' + (360 * w) / h + 'px)', aspectRatio: w + '/' + h }}
      >
        <div ref={holder} role="img" aria-label="Source photo with adjustable chessboard outline" />
        <svg viewBox={'0 0 ' + w + ' ' + h} aria-hidden="true">
          <polygon
            points={q.map((p) => p.x + ',' + p.y).join(' ')}
            fill="none"
            vectorEffect="non-scaling-stroke"
            stroke="var(--accent)"
            strokeWidth={2}
          />
          {[1, 2, 3, 4, 5, 6, 7].flatMap((i) =>
            [
              [f(0, i), f(8, i)],
              [f(i, 0), f(i, 8)],
            ].map(([a, b], j) => (
              <line
                key={i * 2 + j}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#e3ffc3"
                strokeOpacity=".46"
                vectorEffect="non-scaling-stroke"
              />
            )),
          )}
        </svg>
        {q.map(({ x, y }, i) => (
          <button
            key={i}
            className="corner"
            aria-label={corners[i] + ' board corner'}
            title="Drag or use arrow keys"
            style={{ left: (x / w) * 100 + '%', top: (y / h) * 100 + '%' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { x: e.clientX, y: e.clientY, start: q }
            }}
            onPointerMove={(e) => motion(e, i)}
            onLostPointerCapture={() => (drag.current = undefined)}
            onKeyDown={(e) => {
              const dir = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key)
              if (dir < 0) return
              e.preventDefault()
              const step = e.shiftKey ? 10 : 2
              move(i, x + [0, step, 0, -step][dir], y + [-step, 0, step, 0][dir], q)
            }}
          />
        ))}
      </div>
    </div>
  )
}
type Props = {
  source?: File
  s: Settings
  close: () => void
  load: (fen: string, flip: boolean) => void
}
export function PhotoImport({ source, s, close, load }: Props) {
  const [photo, setPhoto] = useState<Photo>(),
    [q, setQ] = useState<Quad>(),
    [scanned, setScanned] = useState<Quad>()
  const [cells, setCells] = useState<Prediction[]>([]),
    [previous, undo] = useState<Prediction[][]>([])
  const [busy, setBusy] = useState(''),
    [error, fail] = useState('')
  const [flip, orient] = useState(false),
    [turn, choose] = useState<Color>()
  const [rights, setRights] = useState(''),
    [ep, setEp] = useState('-')
  const [brush, select] = useState<string>()
  const worker = useRef<Worker | undefined>(undefined),
    job = useRef(0)
  const gallery = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null)
  const changed = q !== scanned
  const ready = !!cells.length && !changed && !busy
  const order = orderFor(flip)
  const map = toMap(cells, flip)
  const flagged = cells.flatMap((c, i) => (c.prob < 0.89 ? [order[i]] : []))
  const flags = castleOptions(map)
  const epSquares = turn ? epOptions(map, turn) : []
  function resetHistory(next: Prediction[], bottom: boolean) {
    setEp('-')
    setRights(setupFen(toMap(next, bottom), 'w', 'KQkq') === DEFAULT_POSITION ? 'KQkq' : '')
  }
  function scan(next: Photo, corners?: Quad) {
    setBusy('Reading the board…')
    fail('')
    worker.current?.terminate()
    try {
      const w = new Worker(new URL('./scanner.worker.ts', import.meta.url), { type: 'module' })
      worker.current = w
      w.onerror = () => {
        if (worker.current === w) {
          setBusy('')
          fail('Could not start the scanner. Refresh the page and try again.')
          w.terminate()
        }
      }
      w.onmessage = ({ data }: { data: { q: Quad; cells?: Prediction[]; error?: string } }) => {
        w.terminate()
        if (worker.current !== w) return
        setBusy('')
        if (data.error) {
          fail(data.error)
          return
        }
        setQ(data.q)
        if (!data.cells) {
          fail('No clear grid found. Drag the four corners to the edges of the board, then scan again.')
          return
        }
        const bottom = corners && cells.length ? flip : blackBottom(data.cells)
        setScanned(data.q)
        setCells(data.cells)
        undo([])
        select(undefined)
        orient(bottom)
        resetHistory(data.cells, bottom)
      }
      w.postMessage({ image: next.image, corners })
    } catch {
      setBusy('')
      fail('The scanner could not start. Refresh the page and try again.')
    }
  }
  async function open(file?: File) {
    const id = ++job.current
    worker.current?.terminate()
    worker.current = undefined
    setBusy('Opening image…')
    fail('')
    setCells([])
    choose(undefined)
    setQ(undefined)
    setScanned(undefined)
    setPhoto(undefined)
    undo([])
    try {
      const next = await (file ? filePhoto(file) : examplePhoto())
      if (job.current !== id) return
      setPhoto(next)
      scan(next)
    } catch (e) {
      if (job.current === id) {
        setBusy('')
        fail((e as Error).message)
      }
    }
  }
  useEffect(
    () => () => {
      job.current++
      worker.current?.terminate()
    },
    [],
  )
  useEffect(() => {
    if (source) void open(source)
  }, [source])
  const files = (
    <>
      <input
        type="file"
        className="hidden"
        accept="image/*"
        ref={gallery}
        aria-label="Photo library"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void open(f)
          e.target.value = ''
        }}
      />
      <input
        type="file"
        className="hidden"
        accept="image/*"
        capture="environment"
        ref={camera}
        aria-label="Rear camera"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void open(f)
          e.target.value = ''
        }}
      />
      <button className="soft" onClick={() => gallery.current?.click()}>
        <ImageUp />
        {photo ? 'Replace' : 'Upload image'}
      </button>
      <button className="soft" onClick={() => camera.current?.click()}>
        <Camera />
        Take photo
      </button>
    </>
  )
  function paint(sq: Square) {
    if (brush === undefined) {
      fail('Select a piece or Erase first, then tap a square.')
      return
    }
    const next = cells.map((c, i) => (order[i] === sq ? { piece: brush, prob: 1 } : c))
    undo([...previous.slice(-63), cells])
    setCells(next)
    fail('')
    resetHistory(next, flip)
  }
  function analyze() {
    if (!turn || !ready) return
    try {
      load(verifiedFen(map, turn, flags.filter((r) => rights.includes(r)).join(''), ep), flip)
    } catch (e) {
      fail((e as Error).message)
    }
  }
  return (
    <Modal
      title={photo && q ? 'Check the position' : 'Scan a chessboard'}
      close={close}
      wide={!!(photo && q)}
    >
      {(!photo || !q) && !busy && (
        <>
          <div className="photoIntro">
            <ScanLine size={38} />
            <h3>Capture a 2D board</h3>
            <p>
              Keep all four corners in view. For TV games, use the on-screen diagram with flat pieces.
            </p>
            <div className="photoButtons">{files}</div>
            <p>Or drop an image here or paste a screenshot.</p>
          </div>
          <div className="privacy">
            <ShieldCheck />
            <span>Photos stay on your device. Only the position is saved after you confirm.</span>
          </div>
          <button className="subtle" onClick={() => void open()}>
            Try a sample board
          </button>
        </>
      )}
      {busy && (
        <div role="status" className="scanLoad">
          <LoaderCircle className="animate-spin" />
          {busy}
        </div>
      )}
      {photo && q && (
        <div className="photoReview">
          <section className="photoColumn">
            <div className="row spread">
              <h3>Source image</h3>
              <div className="photoButtons compact">{files}</div>
            </div>
            <Frame
              photo={photo}
              q={q}
              adjust={(next) => {
                if (!busy) {
                  setQ(next)
                  fail('')
                }
              }}
            />
            <p>Drag the green handles to the four corners of the playing area if the grid is off.</p>
            {changed && (
              <div className="photoButtons">
                {scanned && (
                  <button
                    className="soft"
                    onClick={() => {
                      setQ(scanned)
                      fail('')
                    }}
                  >
                    Undo crop
                  </button>
                )}
                <button className="primary" disabled={!!busy} onClick={() => scan(photo, q)}>
                  <ScanLine />
                  Scan board
                </button>
              </div>
            )}
            {ready && (
              <>
                <Pick
                  label="Bottom of photo"
                  options={['White', 'Black']}
                  value={flip ? 'Black' : 'White'}
                  onChange={(v) => {
                    orient(v === 'Black')
                    resetHistory(cells, v === 'Black')
                    fail('')
                  }}
                />
                <details className="photoRules">
                  <summary>Castling &amp; en passant</summary>
                  <p>A photo cannot show move history. Enable only the rights you know are available.</p>
                  {flags.length > 0 ? (
                    <div className="rights">
                      {flags.map((r) => (
                        <button
                          key={r}
                          aria-pressed={rights.includes(r)}
                          className={'soft ' + (rights.includes(r) ? 'chosen' : '')}
                          onClick={() => {
                            setRights(rights.includes(r) ? rights.replace(r, '') : rights + r)
                            fail('')
                          }}
                        >
                          {['White O-O', 'White O-O-O', 'Black O-O', 'Black O-O-O']['KQkq'.indexOf(r)]}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p>No castling available.</p>
                  )}
                  {!turn ? (
                    <p>Choose the side to move to check en passant.</p>
                  ) : epSquares.length ? (
                    <Pick
                      label="En passant"
                      value={ep}
                      options={['-', ...epSquares]}
                      labels={['None', ...epSquares]}
                      onChange={setEp}
                    />
                  ) : (
                    <p>No en passant target.</p>
                  )}
                </details>
              </>
            )}
          </section>
          {ready ? (
            <section className="photoColumn">
              <div className="row spread">
                <h3>Detected position</h3>
                <span>{Object.keys(map).length} pieces</span>
              </div>
              <Board
                game={placeholder}
                edit={map}
                alt={s.alt}
                theme={s.theme}
                flip={flip}
                paint={paint}
                flagged={flagged}
              />
              {flagged.length > 0 && (
                <div className="scanFlag">Check the amber squares · {flagged.join(', ')}</div>
              )}
              <p>To fix a square, choose a piece or Erase, then tap the square.</p>
              {(['w', 'b'] as const).map((c) => (
                <div className="palette" key={c}>
                  {[...'KQRBNP'].map((p) => (
                    <button
                      key={p}
                      className={brush === c + p ? 'chosen' : ''}
                      aria-pressed={brush === c + p}
                      aria-label={
                        'Place ' + side(c) + ' ' + names[p.toLowerCase() as keyof typeof names]
                      }
                      onClick={() => {
                        select(c + p)
                        fail('')
                      }}
                    >
                      <Piece id={c + p} alt={s.alt} />
                    </button>
                  ))}
                </div>
              ))}
              <div className="photoButtons">
                <button
                  className={'soft ' + (brush === '' ? 'chosen' : '')}
                  aria-pressed={brush === ''}
                  onClick={() => {
                    select('')
                    fail('')
                  }}
                >
                  <Eraser />
                  Erase
                </button>
                <button
                  className="soft"
                  disabled={!previous.length}
                  onClick={() => {
                    const last = previous.at(-1)!
                    setCells(last)
                    undo(previous.slice(0, -1))
                    resetHistory(last, flip)
                    fail('')
                  }}
                >
                  <Undo2 />
                  Undo
                </button>
              </div>
            </section>
          ) : (
            <section className="frameTip">
              <ScanLine size={40} />
              <h3>Align the grid</h3>
              <p>
                Exclude labels, clocks and borders. Each outlined square should match one square in the
                photo.
              </p>
            </section>
          )}
        </div>
      )}
      {error && (
        <div className="scanError" role="alert">
          {error}
        </div>
      )}
      {ready && (
        <div className="photoConfirm">
          <h3>Who moves next?</h3>
          <div className="photoButtons">
            {(['w', 'b'] as const).map((c) => (
              <button
                key={c}
                className={'soft ' + (turn === c ? 'chosen' : '')}
                aria-pressed={turn === c}
                onClick={() => {
                  choose(c)
                  setEp('-')
                  fail('')
                }}
              >
                {side(c)}
              </button>
            ))}
          </div>
          <button className="primary" disabled={!turn} onClick={analyze}>
            <ScanSearch />
            Analyze position
          </button>
        </div>
      )}
    </Modal>
  )
}
