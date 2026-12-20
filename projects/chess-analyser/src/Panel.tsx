import { useState, useEffect, useMemo } from 'react'
import { type Chess, type Move } from 'chess.js'
import {
  BookOpen,
  ChevronDown,
  Copy,
  Crown,
  GitBranch,
  Lightbulb,
  Play,
  ShieldAlert,
  Target,
  Eye,
  EyeOff,
  BrainCircuit,
  ChevronRight,
  ChevronLeft,
  Check,
  LoaderCircle,
} from 'lucide-react'
import {
  explain,
  guided,
  levels,
  type Level,
  replyText,
  assess,
  evidence,
  compareReason,
  facts,
  whyLine,
  immediateDanger,
} from './coach'
import { comparison, display, type Analysis, type Line, type Score } from './engine'
import { names, numbered, side, mainline, type Game } from './game'
import { GrandmasterPanel } from './GrandmasterPanel'
import { Piece } from './Board'
import { type Settings } from './settings'
export type Experiment = { path: Move[]; i: number; prior?: Analysis }
export type Feedback = ReturnType<typeof assess> & { move: Move; better: string; reply: string }
export function PV({
  moves,
  preview,
  at = 0,
}: {
  moves: Move[]
  preview: (moves: Move[], i: number) => void
  at?: number
}) {
  return (
    <div className="pv">
      {moves.map((m, i) => (
        <span className="pair" key={i}>
          {(m.color === 'w' || i === 0) && <span className="num">{numbered(m)}</span>}
          <button className={i + 1 === at ? 'focus' : ''} onClick={() => preview(moves, i + 1)}>
            {m.san}
          </button>
        </span>
      ))}
    </div>
  )
}
export function Best({
  line,
  settings,
  play,
  copy,
  preview,
}: {
  line: Line
  settings: Settings
  play?: (m: Move) => void
  copy: (v: string) => void
  preview: () => void
}) {
  const m = line.moves[0]
  return (
    <div className="bestBox">
      <div className="row spread">
        <div className="row kicker">
          <Crown size={17} />
          Best move
        </div>
        <span className="score" title="Stockfish evaluation for White">
          {display(line)}
        </span>
      </div>
      <div className="row spread bestrow">
        <button className="row bestMove" onClick={preview} title="Preview this move">
          <span className={'pieceBox ' + m.color}>
            <Piece id={m.color + m.piece.toUpperCase()} alt={settings.alt} />
          </span>
          <span className="moveLabel">
            <strong>{m.san}</strong>
            <small>
              {names[m.piece]}{' '}
              <span>
                {m.from} to {m.to}
              </span>
            </small>
          </span>
        </button>
        <button className="icon copy" title={'Copy ' + m.san} onClick={() => copy(m.san)}>
          <Copy />
        </button>
        {play && (
          <button className="playMove" title={'Play ' + m.san} onClick={() => play(m)}>
            <Play size={16} fill="currentColor" />
            Play
          </button>
        )}
      </div>
    </div>
  )
}
export function Lesson({
  analysis: a,
  s,
  patch,
  preview,
  copy,
}: {
  analysis: Analysis
  copy: (text: string) => void
  s: Settings
  patch: (d: Partial<Settings>) => void
  preview: (moves: Move[], i: number) => void
}) {
  const l = a.lines[0],
    m = l.moves[0],
    reply = l.moves[1],
    details = explain(m, s.level)
  const [lesson, setLesson] = useState<{ ai: boolean; text: string[] }>(),
    [working, start] = useState(false)
  useEffect(() => {
    setLesson(undefined)
  }, [a, s.level])
  const [more, expand] = useState(false)
  const danger = useMemo(() => immediateDanger(a.fen), [a.fen])
  const ask = async () => {
    start(true)
    try {
      setLesson(await guided(a, s.level))
    } catch {
      setLesson({ ai: false, text: [details.warning, details.lesson] })
    } finally {
      start(false)
    }
  }
  return (
    <div className="lesson column">
      <section>
        <div className="row spread">
          <h3 className="row">
            <Lightbulb />
            Why this move?
          </h3>
          <label className="level">
            <select
              aria-label="Coach level"
              value={s.level}
              onChange={(e) => patch({ level: e.target.value as Level })}
            >
              {levels.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
        </div>
        {danger && <p className="g3">{danger}</p>}
        <p>{whyLine(l.moves, s.level)}</p>
        {s.level === 'Advanced' && (
          <p>
            {details.advanced} {m.lan} · {l.mate === undefined ? l.cp + ' cp' : display(l)} · Depth{' '}
            {l.depth}
          </p>
        )}
      </section>
      {reply && (
        <section>
          <h3 className="row">
            <Target />
            Best response
          </h3>
          <p>
            <button className="notation" onClick={() => preview(l.moves, 2)}>
              {reply.san}
            </button>{' '}
            {replyText(reply).split('. ').slice(1).join('. ')}
          </p>
        </section>
      )}
      <section className="lineSection">
        <div className="row spread">
          <h3 className="row">
            <GitBranch />
            Suggested line
          </h3>
          <button className="subtle" onClick={() => preview(l.moves, 1)}>
            Explore
          </button>
        </div>
        <PV
          moves={l.moves.slice(0, s.level === 'Grandmaster' ? 10 : 6)}
          preview={(_, i) => preview(l.moves, i)}
        />
      </section>
      {s.level === 'Grandmaster' && <GrandmasterPanel a={a} preview={preview} />}
      <button className="row spread more" onClick={() => expand(!more)}>
        <span className="row">
          <ShieldAlert />
          Threats &amp; lesson
        </span>
        <ChevronDown className={more ? 'turn' : ''} />
      </button>
      {more && (
        <div className="note column">
          <p>{details.warning}</p>
          <p>{details.lesson}</p>
          <b>Compare your options</b>
          <p>{compareReason(a)}</p>
          {evidence(l.moves) && <p>{evidence(l.moves)}</p>}
          {!!details.threats.length && (
            <p>
              Attacked squares ·{' '}
              {details.threats.map((r) => r.square + (r.loose ? ' (undefended)' : '')).join(', ')}
            </p>
          )}
          <button className="subtle row" onClick={() => patch({ tactics: !s.tactics })}>
            {s.tactics ? <EyeOff /> : <Eye />}
            {s.tactics ? 'Hide tactical arrows' : 'Show tactical arrows'}
          </button>
          <button disabled={working} className="soft full" onClick={ask}>
            {working ? <LoaderCircle className="spin" /> : <BrainCircuit />} Guided lesson
          </button>
          <button
            className="soft full"
            onClick={() =>
              copy(
                (s.level === 'Grandmaster'
                  ? 'Coach me at Grandmaster level. Compare forcing lines and identify critical replies. '
                  : `Coach me at the ${s.level.toLowerCase()} level. `) +
                  'Explain the position using only these Stockfish lines and verified board facts. Scores are from White’s perspective. Ask one practice question. ' +
                  JSON.stringify(facts(a, s.level)),
              )
            }
          >
            <Copy />
            Copy for ChatGPT
          </button>
          {lesson ? (
            <div className="column">
              <b>{lesson.ai ? 'On-device AI focus' : 'Engine-guided focus'}</b>
              {lesson.text.map((text, i) => (
                <p key={i}>{text}</p>
              ))}
            </div>
          ) : (
            <p className="meta">
              Uses your browser’s AI if available. A local model download may be needed.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
export function Lines({
  analysis: a,
  preview,
  s,
}: {
  analysis: Analysis
  preview: (moves: Move[], i: number) => void
  s: Settings
}) {
  const first = a.lines[0]
  return (
    <div className="column lines">
      <h3>Compare alternatives</h3>
      <p className="meta">
        Scores favor White when positive. Select a move to explore its continuation.
      </p>
      {a.lines.map((l, i) => {
        const m = l.moves[0]
        return (
          <div className="candidate column" key={m.lan}>
            <button className="row spread" onClick={() => preview(l.moves, 1)}>
              <b>{m.san}</b>
              <small>{m.lan}</small>
              <span className="grow" />
              <strong>{display(l)}</strong>
              <ChevronRight />
            </button>
            <div className="row spread meta">
              <span>{i ? comparison(first, l, m.color) : 'Top choice'}</span>
              <span>Depth {l.depth}</span>
            </div>
            <p>{whyLine(l.moves, s.level)}</p>
            {l.moves[1] && (
              <p>
                Best reply <b>{l.moves[1].san}</b> ·{' '}
                {explain(l.moves[1]).ideas[0].replace(/^Your /, 'The ')}
              </p>
            )}
            {evidence(l.moves) && <p>{evidence(l.moves)}</p>}
            <PV moves={l.moves.slice(0, 10)} preview={(_, i) => preview(l.moves, i)} />
            {l.wdl && (
              <div className="meta">
                Model W / D / L for White · {l.wdl.map((v) => v / 10 + '%').join(' / ')}
              </div>
            )}
          </div>
        )
      })}
      <p className="meta">
        Stockfish’s win, draw and loss estimates describe engine play. Your own odds may differ.
      </p>
    </div>
  )
}
export function HistoryList({
  game,
  all,
  jump,
  branch,
  book,
  title,
  feedback,
}: {
  game: Game
  all: Move[]
  jump: (n: number) => void
  branch: (moves: string[]) => void
  book: () => void
  title: string
  feedback?: Feedback
}) {
  return (
    <div className="column">
      <button className="row bookTitle" onClick={book}>
        <BookOpen />
        {title}
        <ChevronRight />
      </button>
      {feedback && <FeedbackNote feedback={feedback} />}
      {!all.length ? (
        <p>Play a move on the board or import a game to see the move list.</p>
      ) : (
        <>
          <div className="movesHead row">
            <b>Move</b>
            <b>White</b>
            <b>Black</b>
          </div>
          <div className="movesTable">
            {all.map((m, i) => (
              <div key={i} style={{ display: 'contents' }}>
                {(m.color === 'w' || i === 0) && <span>{m.before.split(' ')[5]}.</span>}
                {!i && m.color === 'b' && <span>…</span>}
                <button className={game.at === i + 1 ? 'focus' : ''} onClick={() => jump(i + 1)}>
                  {m.san}
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      {game.branches.length > 0 && (
        <>
          <h3>Saved variations</h3>
          {game.branches.map((moves, i) => {
            const line = mainline({ ...game, moves }),
              start = Math.max(
                0,
                moves.findIndex((m, k) => game.moves[k] !== m),
              )
            return (
              <button className="entry" key={i} onClick={() => branch(moves)}>
                {line
                  .slice(start, start + 10)
                  .map((m) => (m.color === 'w' || m === line[start] ? numbered(m) + ' ' : '') + m.san)
                  .join(' ')}
              </button>
            )
          })}
        </>
      )}
    </div>
  )
}
export function FeedbackNote({ feedback: f }: { feedback: Feedback }) {
  return (
    <div className="note">
      <b className={'g' + f.index}>
        {f.move.san} · {f.grade}
      </b>
      <p>
        {f.index > 0 ? 'Engine choice ' + f.better + '. ' : ''}
        {f.reply ? 'Best reply ' + f.reply + '. ' : ''}
        {explain(f.move).ideas[0]}
      </p>
    </div>
  )
}
export function Branch({
  v,
  board,
  step,
  exit,
  commit,
  score,
}: {
  v: Experiment
  board: Chess
  step: (n: number) => void
  exit: () => void
  commit: () => void
  score?: Score
}) {
  const p = v.i ? v.path[v.i - 1] : null,
    base = v.prior?.lines[0]
  return (
    <div className="branch column">
      <div className="row spread">
        <h3 className="row">
          <GitBranch />
          What if?
        </h3>
        <button className="subtle" onClick={exit}>
          Back to game
        </button>
      </div>
      {!p ? (
        <p>Try a move for {side(board.turn())}. The main game stays unchanged.</p>
      ) : (
        <>
          <p>
            <b>{p.san}</b> · {explain(p).why}
          </p>
          {base && score && (
            <p>
              From {display(base)} to {score.mate === 0 ? 'mate' : display(score)}.{' '}
              {v.i === 1 && base.moves[0].lan !== p.lan && v.prior?.full === false
                ? 'Compared with ' + base.moves[0].san + ' · ' + comparison(base, score, p.color) + '.'
                : ''}
            </p>
          )}
        </>
      )}
      {p && v.prior?.full && (
        <p className="meta">
          This branch starts with a quick estimate. Use Analyze position to compare at full strength.
        </p>
      )}
      {!!v.path.length && (
        <>
          <PV moves={v.path} at={v.i} preview={(_, i) => step(i)} />
          <div className="row">
            <button className="icon" title="Previous step" disabled={!v.i} onClick={() => step(v.i - 1)}>
              <ChevronLeft />
            </button>
            <button
              className="icon"
              title="Next step"
              disabled={v.i === v.path.length}
              onClick={() => step(v.i + 1)}
            >
              <ChevronRight />
            </button>
            <button disabled={!v.i} className="soft grow" onClick={commit}>
              <Check />
              Play {v.i === 1 ? 'move' : 'line'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
