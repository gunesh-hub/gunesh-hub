import { useState, useRef, useEffect, type ReactNode } from 'react'
import { Chess, DEFAULT_POSITION, type Color } from 'chess.js'
import {
  Check,
  Copy,
  Download,
  Eraser,
  FileUp,
  FolderClock,
  RotateCcw,
  Swords,
  Users,
  X,
  Grid2X2,
  BookOpen,
} from 'lucide-react'
import {
  assertPosition,
  exportPgn,
  fenSetup,
  fresh,
  importGame,
  mainline,
  setupFen,
  side,
  type Game,
} from './game'
import { levels } from './coach'
import { difficulty, type Settings } from './settings'
import { Board, Piece } from './Board'
export type Dialog =
  | 'game'
  | 'play'
  | 'setup'
  | 'import'
  | 'photo'
  | 'chesscom'
  | 'export'
  | 'settings'
  | 'openings'
  | 'games'
  | 'guide'
export type Book = Record<string, string[]>
export function opening(book: Book, history: string[]) {
  for (let i = history.length; i > 0; i--) {
    const row = book[history.slice(0, i).join(' ')]
    if (row) return row
  }
  return null
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet">
        <div className="row spread head">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Pick<T extends string | number>({
  label,
  value,
  options,
  onChange,
  labels,
}: {
  label: string
  value: T
  options: readonly T[]
  onChange: (v: T) => void
  labels?: readonly string[]
}) {
  return (
    <label className="pick">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(options[e.target.selectedIndex])}>
        {options.map((v, i) => (
          <option key={v} value={v}>
            {labels?.[i] || v}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Toggle({
  label,
  value,
  change,
}: {
  label: string
  value: boolean
  change: (b: boolean) => void
}) {
  return (
    <button
      className="row spread toggle"
      role="switch"
      aria-checked={value}
      onClick={() => change(!value)}
    >
      {label}
      <span />
    </button>
  )
}
const titles = {
  game: 'New game',
  play: 'Play chess',
  setup: 'Set up a position',
  import: 'Import game or position',
  photo: 'Scan a chessboard',
  chesscom: 'Chess.com games',
  export: 'Export position or game',
  settings: 'Settings',
  openings: 'Opening explorer',
  games: 'Saved games',
  guide: 'Your chess coach',
}
interface Props {
  dialog: Dialog
  close: () => void
  show: (d: Dialog) => void
  game: Game
  board: Chess
  book: Book
  saves: Game[]
  analyses: { fen: string; best: string; depth: number; full: boolean }[]
  settings: Settings
  patch: (p: Partial<Settings>) => void
  load: (g: Game) => void
  copy: (v: string) => void
}
export function Dialogs({
  dialog,
  close,
  show,
  game,
  board,
  book,
  saves,
  analyses,
  settings: s,
  patch,
  load,
  copy,
}: Props) {
  const [text, setText] = useState(''),
    [error, setError] = useState('')
  const [color, setColor] = useState<Color>('w')
  const [mode, setMode] = useState<Game['mode']>(dialog === 'play' ? 'bot' : 'board')
  const [start, startFrom] = useState('Standard position')
  const [turn, setTurn] = useState<Color>(board.turn())
  const [rights, setRights] = useState(board.fen().split(' ')[2].replace('-', ''))
  const [map, setMap] = useState(() => fenSetup(board.fen())),
    [brush, setBrush] = useState('wP')
  const [search, setSearch] = useState('')
  const [current, onlyCurrent] = useState(true)
  const [file, setFile] = useState('PGN')
  const history = board.history().join(' ')
  const query = search.trim().toLowerCase()
  const entries = Object.entries(book)
    .filter(
      ([key, row]) =>
        (!current || !history || key.startsWith(history + ' ')) &&
        (!query || row.join(' ').toLowerCase().includes(query) || key.toLowerCase().includes(query)),
    )
    .sort(([a], [b]) => a.split(' ').length - b.split(' ').length)
  const exportText = file === 'PGN' ? exportPgn(game) : board.fen()
  const parse = (t: string) => {
    try {
      load(importGame(t))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The position is invalid.')
    }
  }
  const modes: Game['mode'][] = dialog === 'play' ? ['bot', 'local'] : ['board', 'bot', 'local']
  return (
    <Modal title={titles[dialog]} close={close} wide={dialog === 'setup'}>
      {(dialog === 'game' || dialog === 'play') && (
        <>
          <div className="choices">
            {modes.map((m) => (
              <button key={m} className={mode === m ? 'chosen' : ''} onClick={() => setMode(m)}>
                {m === 'bot' ? <Swords /> : m === 'local' ? <Users /> : <Grid2X2 />}
                {m === 'bot' ? 'Stockfish' : m === 'local' ? 'Two players' : 'Analysis'}
              </button>
            ))}
          </div>
          <Pick
            label="Start from"
            value={start}
            options={['Standard position', 'Current position']}
            onChange={startFrom}
          />
          {mode === 'bot' && (
            <>
              <Pick
                label="Your pieces"
                options={['w', 'b'] as const}
                labels={['White', 'Black']}
                value={color}
                onChange={setColor}
              />
              <Pick
                label="Opponent"
                value={s.botLevel}
                options={[0, 1, 2, 3, 4, 5]}
                labels={difficulty}
                onChange={(v) => patch({ botLevel: v })}
              />
              <Pick
                label="Thinking time"
                options={[300, 900, 2000, 5000, 10000]}
                labels={['0.3 seconds', '0.9 seconds', '2 seconds', '5 seconds', '10 seconds']}
                value={s.botTime}
                onChange={(v) => patch({ botTime: v })}
              />
              <Toggle
                label="Feedback after my moves"
                value={s.feedback}
                change={(v) => patch({ feedback: v })}
              />
              <p>
                Opponent strength only affects practice. The analysis engine always searches at maximum
                skill.
              </p>
            </>
          )}
          {mode === 'local' && (
            <p>
              Take turns on this device. Use the Best moves switch to show or hide automatic suggestions.
            </p>
          )}
          {mode === 'board' && (
            <p>
              Move both sides and explore Stockfish recommendations. Your previous game stays in Saved
              games.
            </p>
          )}
          <button
            className="primary"
            onClick={() =>
              load({
                ...fresh(start === 'Current position' ? board.fen() : DEFAULT_POSITION),
                mode,
                player: mode === 'bot' ? color : 'w',
              })
            }
          >
            {mode === 'board' ? 'Open analysis board' : 'Start game'}
          </button>
          <button className="soft full" onClick={() => show('games')}>
            <FolderClock />
            Saved games
          </button>
        </>
      )}
      {dialog === 'import' && (
        <>
          <button className="soft" onClick={() => show('chesscom')}>
            Sync finished games from Chess.com
          </button>
          <p>
            Paste a position in FEN format or the PGN of a completed game. Importing keeps your current
            game in Saved games.
          </p>
          <textarea
            aria-label="PGN or FEN"
            value={text}
            placeholder="1. e4 e5 2. Nf3 Nc6 3. Bc4 …"
            onChange={(e) => setText(e.target.value)}
            rows={7}
          />
          <label className="soft full">
            <FileUp />
            Choose a PGN or FEN file
            <input
              type="file"
              accept=".pgn,.fen,.txt"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (f) setText(await f.text())
              }}
            />
          </label>
          <button className="primary" onClick={() => parse(text)}>
            Import and analyze
          </button>
          <button className="soft" onClick={() => show('photo')}>
            Scan a photo or screenshot
          </button>
          <button className="subtle" onClick={() => show('setup')}>
            Arrange pieces manually
          </button>
        </>
      )}
      {dialog === 'export' && (
        <>
          <Pick label="Format" options={['PGN', 'FEN']} value={file} onChange={setFile} />
          <p>
            {file === 'PGN'
              ? 'The complete main game, including moves beyond the current cursor.'
              : 'The exact position currently on the board.'}
          </p>
          <textarea value={exportText} readOnly rows={6} onFocus={(e) => e.target.select()} />
          <div className="row">
            <button className="soft grow" onClick={() => copy(exportText)}>
              <Copy />
              Copy {file}
            </button>
            <a
              className="primary grow"
              download={'Chess-Master.' + file.toLowerCase()}
              href={'data:text/plain;charset=utf-8,' + encodeURIComponent(exportText)}
            >
              <Download />
              Download
            </a>
          </div>
        </>
      )}
      {dialog === 'setup' && (
        <div className="editor">
          <Board
            game={board}
            edit={map}
            theme={s.theme}
            alt={s.alt}
            paint={(sq) => {
              setMap({ ...map, [sq]: brush })
              setRights('')
            }}
          />
          <div className="column">
            <p>Choose a piece, then tap squares to place it.</p>
            {['w', 'b'].map((c) => (
              <div className="palette" key={c}>
                {[...'KQRBNP'].map((p) => (
                  <button
                    key={p}
                    aria-label={'Place ' + c + p}
                    className={brush === c + p ? 'chosen' : ''}
                    onClick={() => setBrush(c + p)}
                  >
                    <Piece id={c + p} alt={s.alt} />
                  </button>
                ))}
              </div>
            ))}
            <div className="row">
              <button className={'soft ' + (!brush ? 'chosen' : '')} onClick={() => setBrush('')}>
                <Eraser />
                Erase
              </button>
              <button
                className="soft"
                onClick={() => {
                  setMap({})
                  setRights('')
                }}
              >
                Clear
              </button>
              <button
                className="soft"
                onClick={() => {
                  setMap(fenSetup(DEFAULT_POSITION))
                  setRights('KQkq')
                  setTurn('w')
                }}
              >
                <RotateCcw />
                Reset
              </button>
            </div>
            <Pick
              label="To move"
              options={['w', 'b'] as const}
              labels={['White', 'Black']}
              value={turn}
              onChange={setTurn}
            />
            <div>Castling rights</div>
            <div className="rights">
              {[...'KQkq'].map((k, i) => (
                <button
                  key={k}
                  className={'soft ' + (rights.includes(k) ? 'chosen' : '')}
                  onClick={() => setRights(rights.includes(k) ? rights.replace(k, '') : rights + k)}
                >
                  {['White O-O', 'White O-O-O', 'Black O-O', 'Black O-O-O'][i]}
                </button>
              ))}
            </div>
            <button
              className="primary"
              onClick={() => {
                try {
                  load(
                    fresh(
                      assertPosition(
                        setupFen(map, turn, [...'KQkq'].filter((k) => rights.includes(k)).join('')),
                      ).fen(),
                    ),
                  )
                } catch (e) {
                  setError((e as Error).message)
                }
              }}
            >
              Analyze this position
            </button>
          </div>
        </div>
      )}
      {dialog === 'settings' && (
        <>
          <h3>Analysis</h3>
          <Pick
            label="Engine for Analyze"
            value={s.full ? 'Full' : 'Quick'}
            options={['Full', 'Quick']}
            labels={['Full · 95 MB', 'Quick · 2 MB']}
            onChange={(v) => patch({ full: v === 'Full' })}
          />
          <Pick
            label="Maximum depth"
            options={[12, 16, 18, 20, 22, 24, 28, 32, 40]}
            value={s.depth}
            onChange={(v) => patch({ depth: v })}
          />
          <Pick
            label="Time limit"
            options={[1000, 3000, 6000, 10000, 20000, 30000, 60000]}
            labels={[
              '1 second',
              '3 seconds',
              '6 seconds',
              '10 seconds',
              '20 seconds',
              '30 seconds',
              '60 seconds',
            ]}
            value={s.time}
            onChange={(v) => patch({ time: v })}
          />
          <Pick
            label="Candidate lines"
            options={[3, 4, 5]}
            value={s.pv}
            onChange={(v) => patch({ pv: v })}
          />
          <p>
            Search stops at the first limit. Quick previews use Stockfish 19 Lite. Scores favor White
            when positive. M indicates a forced mate.
          </p>
          <Toggle
            label="Auto best moves in Analysis"
            value={s.auto}
            change={(v) => patch({ auto: v })}
          />
          <Pick
            label="Coaching level"
            value={s.level}
            options={levels}
            onChange={(v) => patch({ level: v })}
          />
          <Toggle
            label="Auto best moves in Play"
            value={s.practiceHints}
            change={(v) => patch({ practiceHints: v })}
          />
          <p>
            Grandmaster adds candidate score gaps, forcing replies and a material check. Analysis always
            uses maximum skill. Use Analyze position for the full search with your selected limits.
          </p>
          <h3>Board</h3>
          <Pick
            label="Board colors"
            value={s.theme}
            options={['sage', 'ocean', 'walnut', 'slate']}
            labels={['Sage', 'Ocean', 'Walnut', 'Slate']}
            onChange={(v) => patch({ theme: v })}
          />
          <Pick
            label="Piece style"
            options={['Merida', 'Classic']}
            value={s.alt ? 'Merida' : 'Classic'}
            onChange={(v) => patch({ alt: v === 'Merida' })}
          />
          <Toggle label="Show suggested move" value={s.arrows} change={(v) => patch({ arrows: v })} />
          <Toggle
            label="Show attacks and defenders"
            value={s.tactics}
            change={(v) => patch({ tactics: v })}
          />
          <Toggle label="Move sounds" value={s.sound} change={(v) => patch({ sound: v })} />
          <button className="soft" onClick={() => show('guide')}>
            <BookOpen />
            Coach guide and shortcuts
          </button>
          <button className="primary" onClick={close}>
            <Check />
            Done
          </button>
        </>
      )}
      {dialog === 'openings' && (
        <>
          <input
            type="search"
            placeholder="Search by opening, ECO or moves"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              if (e.target.value) onlyCurrent(false)
            }}
          />
          {history && (
            <Toggle label="Only continuations from this position" value={current} change={onlyCurrent} />
          )}
          <p>
            {entries.length} matching lines in the Lichess opening book. Select a line to study it on a
            fresh board.
          </p>
          <div className="scrollList">
            {entries.slice(0, 80).map(([moves, [eco, name]]) => (
              <button className="entry" key={moves} onClick={() => parse(moves)}>
                <b>
                  {eco} · {name}
                </b>
                <span>{moves}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {dialog === 'games' && (
        <>
          <button className="soft" onClick={() => show('chesscom')}>
            Chess.com games
          </button>
          <p>Saved automatically on this browser. Export PGN to keep a portable backup.</p>
          <div className="scrollList">
            {[game, ...saves].map((g, i) => {
              const line = mainline(g)
              return (
                <button key={g.id} className="entry" onClick={() => (i ? load(g) : close())}>
                  <b>
                    {!i ? 'Current · ' : ''}
                    {g.chessCom
                      ? g.headers.White + ' vs ' + g.headers.Black
                      : g.mode === 'bot'
                        ? 'vs Stockfish'
                        : g.mode === 'local'
                          ? 'Two players'
                          : opening(
                              book,
                              line.map((m) => m.san),
                            )?.[1] || 'Analysis board'}
                  </b>
                  <span>
                    {new Date(g.date).toLocaleString()} · {line.length} plies
                  </span>
                  <span>
                    {line
                      .slice(-8)
                      .map((m) => m.san)
                      .join(' ') || 'Starting position'}
                  </span>
                </button>
              )
            })}
          </div>
          {!!analyses.length && (
            <>
              <h3>Analysis history</h3>
              <div className="scrollList">
                {analyses.map((a, i) => (
                  <button className="entry" key={i} onClick={() => load(fresh(a.fen))}>
                    <b>
                      {a.best} · Stockfish 19 {a.full ? 'Full' : 'Lite'} · Depth {a.depth}
                    </b>
                    <span className="break-all">{a.fen}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {dialog === 'guide' && (
        <>
          <h3>Train with the coach</h3>
          <p>
            First look for checks, captures and undefended pieces. Choose a move, predict the reply and
            try it with What if. The app keeps experiments separate from the game.
          </p>
          <p>
            Study ideas from{' '}
            <a
              href="https://johnbartholomewchess.com/chess/resources-for-chess-improvers/"
              target="_blank"
              rel="noreferrer"
            >
              IM John Bartholomew
            </a>{' '}
            on piece safety and coordination and{' '}
            <a
              href="https://www.chess.com/blog/gakashchess/5-opening-principles-every-chess-beginners-need-to-learn"
              target="_blank"
              rel="noreferrer"
            >
              GM Akash Ganesan
            </a>{' '}
            on opening play.
          </p>
          <h3>Read the board</h3>
          <p>
            Green marks the engine move. Turn on tactical arrows to see current attacks in red and
            support in blue. Step through moves to see changes. An attack alone does not prove a piece is
            lost.
          </p>
          <p>
            Use analysis for practice and completed games. Chess.com prohibits engine assistance in
            ongoing games against people.
          </p>
          <h3>Keyboard shortcuts</h3>
          <p>
            Left and right step through moves. Home and End jump to either end. F flips the board. A
            starts analysis. Escape closes a window or exits a variation.
          </p>
          <a className="soft full" download href="/Chess-Master-Source.zip">
            <Download />
            Source, setup and test guide
          </a>
          <h3>Engine and credits</h3>
          <p>
            Stockfish 19 runs in your browser. The optional browser AI selects a focus from verified
            facts. It may require a local model download. No API key is needed.
          </p>
          <p>
            <a
              href="https://github.com/nmrugg/stockfish.js/tree/v19.0.2"
              target="_blank"
              rel="noreferrer"
            >
              Stockfish.js source
            </a>{' '}
            ·{' '}
            <a href="/licenses/stockfish.txt" target="_blank">
              GPL v3
            </a>{' '}
            ·{' '}
            <a href="/credits.txt" target="_blank">
              All credits
            </a>
          </p>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  )
}
