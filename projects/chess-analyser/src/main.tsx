import { useState, useRef, useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { Chess, DEFAULT_POSITION, type Move, type Color } from 'chess.js'
import {
  Camera,
  Link2,
  Grid2X2,
  ChartNoAxesCombined,
  Volume2,
  VolumeX,
  Settings,
  BookOpen,
  Plus,
  Upload,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  Swords,
  History,
  GitBranch,
  ScanSearch,
  ArrowDownUp,
  Eye,
  EyeOff,
  PenLine,
  LoaderCircle,
  Check,
  CircleHelp,
  Sparkles,
  ListTree,
  Square,
  CheckCheck,
  ChevronFirst,
  ChevronLast,
  Copy as CopyIcon,
} from 'lucide-react'
import { position, fresh, type Game, mainline, result, side, other, append, numbered } from './game'
import { assess, risks, explain } from './coach'
import { Engine, type Analysis, terminalScore } from './engine'
import { sound, useLocal, defaults, upgradePrefs, type Settings as Prefs, difficulty } from './settings'
import { Dialogs, opening, type Book, type Dialog } from './Dialogs'
import { Review, evaluateAt, type Point } from './Review'
import { Board, Piece, EvalBar, type Arrow } from './Board'
import {
  Best,
  Branch,
  Lesson,
  Lines,
  HistoryList,
  FeedbackNote,
  type Experiment,
  type Feedback,
} from './Panel'
import { InstallApp } from './InstallApp'
import { PhotoImport } from './PhotoImport'
import { GamesDialog, Latest, useChessCom } from './ConnectedGames'
import { profileFragment } from './chesscom'
import './style.css'
const quick = new Engine(),
  full = new Engine(),
  bot = new Engine(),
  feedbackEngine = new Engine()
type Tab = 'Coach' | 'Lines' | 'Moves'
const tabs = [
  ['Coach', Sparkles],
  ['Lines', ListTree],
  ['Moves', History],
] as const
const quickOpts = { full: false, time: 1050, depth: 15, pv: 3 }
function App() {
  const [g, setGame] = useLocal('game', fresh()),
    [saves, archive] = useLocal<Game[]>('saved', [])
  const [s, prefs] = useLocal('prefs', defaults, upgradePrefs),
    [flip, orient] = useLocal('flip', false)
  const [book, setBook] = useState<Book>({})
  const [dialog, show] = useState<Dialog | undefined>(() =>
    profileFragment(location.hash) ? 'chesscom' : undefined,
  )
  const link = useChessCom((game) => {
    const same = (v: Game) =>
      v.chessCom === game.chessCom && !v.branches.length && v.moves.join(' ') === game.moves.join(' ')
    const existing = [g, ...saves].find(same)
    if (existing) game.id = existing.id
    saveAndLoad(game)
    reviewAt(game.at)
  })
  const [photoFile, attach] = useState<File>()
  const photoAnalysis = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (dialog !== 'photo') attach(undefined)
    function fromFile(e: ClipboardEvent | DragEvent) {
      const transfer = 'clipboardData' in e ? e.clipboardData : e.dataTransfer
      const f = Array.from(transfer?.files ?? []).find((f) => f.type.startsWith('image/'))
      if (!f) return
      e.preventDefault()
      attach(f)
      show('photo')
    }
    function drag(e: DragEvent) {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    window.addEventListener('dragover', drag)
    window.addEventListener('drop', fromFile)
    window.addEventListener('paste', fromFile)
    return () => {
      window.removeEventListener('dragover', drag)
      window.removeEventListener('drop', fromFile)
      window.removeEventListener('paste', fromFile)
    }
  }, [dialog])
  const [storageProblem, setStorageProblem] = useState(false)
  const [toast, say] = useState('')
  const [tab, setTab] = useState<Tab>('Coach')
  const [variation, experiment] = useState<Experiment>()
  const [analysisHistory, remember] = useLocal<
    { fen: string; best: string; depth: number; full: boolean }[]
  >('analyses', [])
  const [answer, setAnswer] = useState<{ key: string; a: Analysis }>()
  const [busy, setBusy] = useState<{ mode: 'quick' | 'deep'; depth: number }>()
  const [error, warn] = useState('')
  const [thinking, think] = useState(false),
    [botError, botWarn] = useState(''),
    [botRetry, retryBot] = useState(0)
  const [feedback, report] = useState<Feedback>()
  const [review, reviewAt] = useState<number>()
  const [points, setPoints] = useState<Point[]>([])
  const [paused, pause] = useState(g.at !== g.moves.length)
  const [tree, branches] = useState<Move[][]>([])
  const reviewing = review !== undefined
  const patch = (p: Partial<Prefs>) => prefs((old) => ({ ...old, ...p }))
  const all = useMemo(() => mainline(g), [g.root, g.moves])
  const base = useMemo(() => position(g), [g])
  const at = review ?? g.at
  const trial = useMemo(
    () => ({
      ...g,
      at: at + (variation?.i ?? 0),
      moves: g.moves.slice(0, at).concat(variation?.path.slice(0, variation.i).map((m) => m.lan) ?? []),
    }),
    [g, variation, at],
  )
  const b = useMemo(() => position(trial), [trial])
  const current = b.fen(),
    fin = result(b)
  const key = g.id + ' ' + trial.moves.join(' ') + ' ' + current
  const a =
    answer?.key === key && answer.a.fen === current && !reviewing && !theirsPending()
      ? answer.a
      : undefined
  function theirsPending() {
    return g.mode === 'bot' && base.turn() !== g.player && !base.isGameOver() && !paused && !variation
  }
  const line = a?.lines[0]
  const score = reviewing ? points[at] : fin ? terminalScore(b) : line
  const suggest = line?.moves[0]
  const last = variation?.i ? variation.path[variation.i - 1] : all[at - 1]
  const isBot = g.mode === 'bot'
  const theirs = theirsPending() && !reviewing
  const automatic = !!variation || (g.mode === 'board' ? s.auto : s.practiceHints)
  function toggleBest() {
    if (automatic) {
      stop()
      setAnswer(undefined)
    } else setTab('Coach')
    patch(g.mode === 'board' ? { auto: !automatic } : { practiceHints: !automatic })
  }
  const hist = useMemo(() => b.history(), [b]),
    op = g.root === DEFAULT_POSITION ? opening(book, hist) : null
  const title = op
    ? op[1]
    : g.root !== DEFAULT_POSITION
      ? 'Custom position'
      : hist.length
        ? 'Opening explorer'
        : 'Starting position'
  const content = useRef<HTMLDivElement>(null)
  const depthId = useRef(0)
  const returnGame = () => {
    if (variation?.prior)
      setAnswer({
        key: g.id + ' ' + g.moves.slice(0, g.at).join(' ') + ' ' + base.fen(),
        a: variation.prior,
      })
    experiment(undefined)
    setTab('Coach')
  }
  const [copied, markCopied] = useState(false)
  useEffect(() => {
    fetch('/book.json')
      .then((r) => r.json())
      .then(setBook)
      .catch(() => say('Opening book unavailable.'))
    const storageError = () => {
      setStorageProblem(true)
      say('Local storage unavailable. Export PGN for a backup.')
    }
    window.addEventListener('storageerror', storageError)
    return () => window.removeEventListener('storageerror', storageError)
  }, [])
  useEffect(() => {
    const id = setTimeout(() => say(''), 3000)
    return () => clearTimeout(id)
  }, [toast])
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      say('Copied to clipboard')
      markCopied(true)
      setTimeout(() => markCopied(false), 1600)
    } catch {
      window.prompt('Copy this text', value)
    }
  }
  function saveAndLoad(next: Game) {
    if (next.id !== g.id) {
      archive(
        [g, ...saves.filter((v) => v.id !== next.id)]
          .filter((v) => v.moves.length || v.root !== DEFAULT_POSITION)
          .slice(0, 25),
      )
    }
    setGame(next)
    orient((next.mode === 'bot' || !!next.chessCom) && next.player === 'b')
    experiment(undefined)
    branches([])
    setTab('Coach')
    show(undefined)
    reviewAt(undefined)
    setPoints([])
    pause(next.at !== next.moves.length)
    report(undefined)
    setAnswer(undefined)
  }
  function navigate(n: number) {
    if (variation) {
      experiment({ ...variation, i: Math.min(variation.path.length, Math.max(0, n)) })
      return
    }
    const index = Math.max(0, Math.min(n, g.moves.length))
    if (reviewing) {
      reviewAt(index)
      return
    }
    setGame({ ...g, at: index })
    branches([])
    pause(index !== g.moves.length)
    report(undefined)
  }
  function step(dir: number) {
    navigate((variation ? variation.i : at) + dir)
  }
  function run(deep: boolean) {
    if (fin || reviewing || theirs) return
    const id = ++depthId.current
    quick.cancel()
    full.cancel()
    setBusy({ mode: deep ? 'deep' : 'quick', depth: 0 })
    warn('')
    const options = deep
      ? { full: s.full, time: s.time, depth: s.depth, pv: s.pv }
      : { ...quickOpts, pv: s.pv }
    const worker = options.full ? full : quick
    worker
      .search(trial, options, (d) => {
        if (id === depthId.current) setBusy({ mode: deep ? 'deep' : 'quick', depth: d })
      })
      .then((value) => {
        if (id === depthId.current) {
          setAnswer({ key, a: value })
          setBusy(undefined)
          if (deep)
            remember((old) =>
              [
                {
                  fen: current,
                  best: value.lines[0].moves[0].san,
                  depth: value.depth,
                  full: value.full,
                },
                ...old.filter((v) => v.fen !== current),
              ].slice(0, 30),
            )
        }
      })
      .catch((e) => {
        if (id === depthId.current && e.name !== 'AbortError') {
          setBusy(undefined)
          warn(e.message)
        }
      })
  }
  function stop() {
    depthId.current++
    quick.cancel()
    full.cancel()
    setBusy(undefined)
  }
  useEffect(() => {
    stop()
    warn('')
    if (reviewing || fin || theirs) return
    if (photoAnalysis.current === g.id) {
      photoAnalysis.current = undefined
      run(true)
    } else if (!automatic) setAnswer(undefined)
    else if (!a || a.lines.length !== s.pv) run(false)
    return stop
  }, [key, reviewing, theirs, s.pv, automatic, g.mode, !!variation])
  useEffect(() => {
    if (content.current) content.current.scrollTop = 0
  }, [key, tab, reviewing, !!variation])
  useEffect(() => {
    let live = true
    think(false)
    botWarn('')
    if (!theirs) return
    think(true)
    const id = setTimeout(async () => {
      try {
        const skill = [0, 3, 7, 12, 17, 20][s.botLevel]
        const r = await bot.search(g, {
          full: s.botLevel === 5 && s.full,
          skill,
          time: s.botTime,
          pv: 1,
          depth: Math.min(s.depth, [4, 7, 11, 16, 22, 40][s.botLevel]),
        })
        if (live) {
          const m = new Chess(r.fen).move(r.best)
          if (s.sound) sound(!!m.captured)
          setGame(append(g, r.best))
          think(false)
        }
      } catch (e) {
        if (live) {
          think(false)
          botWarn((e as Error).message)
        }
      }
    }, 300)
    return () => {
      live = false
      clearTimeout(id)
      bot.cancel()
    }
  }, [g, theirs, s.botLevel, s.botTime, botRetry])
  useEffect(() => {
    if (!reviewing && g.mode !== 'board' && base.isGameOver() && g.at === g.moves.length) reviewAt(g.at)
  }, [g.at, g.id])
  useEffect(() => {
    let live = true
    if (!s.feedback || reviewing || variation || !g.at || g.at !== g.moves.length) return
    const n = g.at - (isBot && all[g.at - 1]?.color !== g.player ? 1 : 0)
    if (!n || !all[n - 1]) return
    const m = all[n - 1]
    if (feedback?.move.after === m.after) return
    report(undefined)
    async function compute() {
      try {
        const p = await evaluateAt(feedbackEngine, g, n - 1, all, 350)
        if (!live || !p.best) return
        const q = await evaluateAt(feedbackEngine, g, n, all, 350)
        if (live)
          report({
            ...assess(p, q, m, p.best),
            move: m,
            better: p.continuation[0],
            reply: q.continuation[0],
          })
      } catch {}
    }
    void compute()
    return () => {
      live = false
      feedbackEngine.cancel()
    }
  }, [g, reviewing, variation, s.feedback])
  function enterReview() {
    experiment(undefined)
    setPoints([])
    reviewAt(g.at)
  }
  function analyzeBoard(n?: number) {
    if (g.mode !== 'board' || reviewing) {
      setGame({ ...g, at: n ?? at, mode: 'board' })
      pause(false)
    }
    reviewAt(undefined)
    experiment(undefined)
    setTab('Coach')
  }
  function preview(path: Move[], i: number) {
    const prefix = variation?.path.slice(0, variation.i) ?? []
    const next = prefix.concat(path)
    if (next.length)
      branches((prev) =>
        [
          next,
          ...prev.filter((p) => p.map((m) => m.lan).join() !== next.map((m) => m.lan).join()),
        ].slice(0, 15),
      )
    experiment({ path: next, i: prefix.length + i, prior: variation?.prior ?? a })
    setTab('Coach')
  }
  function play(m: Move) {
    if (m.before !== current || fin || theirs || reviewing) return
    if (s.sound) sound(!!m.captured)
    if (variation) {
      preview([m], 1)
      return
    }
    branches([])
    report(undefined)
    pause(false)
    setGame(append(g, m.lan))
  }
  function commit() {
    if (!variation?.i) return
    let next = g
    for (const m of variation.path.slice(0, variation.i)) next = append(next, m.lan)
    setGame(next)
    experiment(undefined)
    branches([])
    pause(false)
    setTab('Coach')
    report(undefined)
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        dialog ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)
      )
        return
      switch (e.key.toLowerCase()) {
        case 'arrowleft':
          step(-1)
          break
        case 'arrowright':
          step(1)
          break
        case 'home':
          navigate(0)
          break
        case 'end':
          navigate(1e6)
          break
        case 'escape':
          returnGame()
          break
        case 'f':
          orient(!flip)
          break
        case 'a':
          if (!busy) {
            setTab('Coach')
            run(true)
          }
          break
        default:
          return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  const arrows: Arrow[] = []
  if (s.tactics && !fin && !reviewing) {
    for (const p of risks(b).slice(0, 4)) {
      for (const from of p.from.slice(0, 2)) arrows.push([from, p.square, 'threat'])
      for (const from of b.attackers(p.square, b.turn()).slice(0, 2))
        arrows.push([from, p.square, 'defend'])
    }
    if (variation && last)
      for (const to of explain(last).attacks.slice(0, 2)) arrows.push([last.to, to, 'attack'])
  }
  if (suggest && s.arrows) arrows.push([suggest.from, suggest.to, 'best'])
  const player = (c: Color) => {
    const active = !fin && b.turn() === c
    const captured = all
      .slice(0, at)
      .concat(variation?.path.slice(0, variation.i) ?? [])
      .filter((m) => m.color === c && m.captured)
    return (
      <div className="player row">
        <span className={'avatarPiece ' + c}>
          <Piece id={c + 'K'} alt={s.alt} />
        </span>
        <strong title={g.chessCom ? g.headers[side(c)] : undefined}>
          {g.chessCom ? g.headers[side(c)] : isBot ? (g.player === c ? 'You' : 'Stockfish') : side(c)}
        </strong>
        {active && <span className="turnMarker" title={side(c) + ' to move'} />}
        {!!captured.length && (
          <div className="captures">
            {captured.map((m, i) => (
              <Piece key={i} id={other(c) + m.captured!.toUpperCase()} alt={s.alt} />
            ))}
          </div>
        )}
      </div>
    )
  }
  const startIndex = variation ? variation.i : at,
    finishIndex = variation ? variation.path.length : g.moves.length
  const isGame = g.mode !== 'board' && !reviewing
  const tabsView = (
    <div className="tabs row">
      {tabs.map(([t, Icon]) => (
        <button key={t} onClick={() => setTab(t)} className={tab === t ? 'active' : ''}>
          <Icon />
          {t}
        </button>
      ))}
    </div>
  )
  return (
    <>
      <header>
        <div className="topbar row">
          <button className="brand row" onClick={() => analyzeBoard()}>
            <img src="/knight.svg" alt="" />
            Chess Master
          </button>
          <nav className="row">
            <button className={!reviewing && !isGame ? 'active' : ''} onClick={() => analyzeBoard()}>
              <Grid2X2 />
              Analysis
            </button>
            <button
              className={isGame ? 'active' : ''}
              onClick={() => {
                if (reviewing && g.mode !== 'board') reviewAt(undefined)
                else show('play')
              }}
            >
              <Swords />
              Play
            </button>
            <button
              className={reviewing ? 'active' : ''}
              onClick={() => {
                if (!reviewing) enterReview()
              }}
            >
              <ChartNoAxesCombined />
              Game review
            </button>
            <button
              className="chessLink"
              onClick={() => show('chesscom')}
              title="Completed Chess.com games"
            >
              <Link2 /> Chess.com
            </button>
          </nav>
          <div className="headTools row">
            <button
              className="icon audio"
              title={s.sound ? 'Mute sounds' : 'Enable sounds'}
              onClick={() => patch({ sound: !s.sound })}
            >
              {s.sound ? <Volume2 /> : <VolumeX />}
            </button>
            <button className="icon" title="Settings" onClick={() => show('settings')}>
              <Settings />
            </button>
            <span className="divider" />
            <button title="Saved games" className="profile row" onClick={() => show('games')}>
              <span className="initial">{link.data.user[0]?.toUpperCase() || 'P'}</span>
              <span>
                {link.data.user || 'Player'}
                <small>
                  {link.data.games[0]?.rating
                    ? link.data.games[0].format + ' ' + link.data.games[0].rating
                    : 'Saved games'}
                </small>
              </span>
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <Latest link={link} show={() => show('chesscom')} />
      <main>
        <div className="left">
          <div className="above row spread">
            {player(flip ? 'w' : 'b')}
            <button
              className="opening row"
              title={title + ' · Explore openings'}
              onClick={() => show('openings')}
            >
              <BookOpen />
              <span>{title}</span>
              <ChevronDown />
            </button>
          </div>
          <div className="boardRow">
            <EvalBar score={score} flip={flip} />
            <Board
              game={b}
              flip={flip}
              theme={s.theme}
              alt={s.alt}
              arrows={arrows}
              last={last}
              onMove={!reviewing && !theirs && !fin ? play : undefined}
            />
          </div>
          <div className="below row spread">
            {player(flip ? 'b' : 'w')}
            <div className="row controls">
              <button
                className="icon"
                title="First move"
                disabled={!startIndex}
                onClick={() => navigate(0)}
              >
                <ChevronFirst />
              </button>
              <button
                className="icon"
                title="Previous move"
                disabled={!startIndex}
                onClick={() => step(-1)}
              >
                <ChevronLeft />
              </button>
              <button
                className="icon"
                title="Next move"
                disabled={startIndex >= finishIndex}
                onClick={() => step(1)}
              >
                <ChevronRight />
              </button>
              <button
                className="icon"
                title="Last move"
                disabled={startIndex >= finishIndex}
                onClick={() => navigate(1e6)}
              >
                <ChevronLast />
              </button>
              <span className="divider" />
              <button className="icon" title="Flip board" onClick={() => orient(!flip)}>
                <ArrowDownUp />
              </button>
              <button
                className={'icon ' + (!s.arrows ? 'off' : '')}
                title={s.arrows ? 'Hide move arrow' : 'Show move arrow'}
                onClick={() => patch({ arrows: !s.arrows })}
              >
                {s.arrows ? <Eye /> : <EyeOff />}
              </button>
            </div>
          </div>
          <div className="boardTools">
            <button onClick={() => show('game')}>
              <Plus />
              New game
            </button>
            <button onClick={() => show('import')}>
              <Upload />
              Import
            </button>
            <button onClick={() => show('photo')}>
              <Camera />
              Photo
            </button>
            <button onClick={() => show('setup')}>
              <PenLine />
              Set up
            </button>
            <button onClick={() => show('export')}>
              <Download />
              Export
            </button>
          </div>
        </div>
        <aside className={'panel ' + (reviewing ? 'review' : '')}>
          {reviewing ? (
            <>
              <div className="scroller" ref={content}>
                <Review
                  key={g.id}
                  game={g}
                  history={all}
                  at={at}
                  select={reviewAt}
                  study={analyzeBoard}
                  opening={
                    opening(
                      book,
                      all.map((m) => m.san),
                    )?.[1] || 'Game'
                  }
                  onPoints={setPoints}
                />
              </div>
              <div className="footer">
                <button
                  className="primary"
                  onClick={() => {
                    reviewAt(undefined)
                    setTab('Coach')
                  }}
                >
                  Back to {g.mode === 'board' ? 'analysis' : 'game'}
                </button>
              </div>
            </>
          ) : (
            <>
              {tabsView}
              <div className="engineLine row">
                <div className="row">
                  <span className={'dotLed ' + (busy || thinking ? 'busy' : '')} />
                  Stockfish 19{(busy ? busy.mode === 'deep' && s.full : a?.full) ? ' Full' : ' Lite'}
                </div>
                <div className="row ml-auto">
                  {busy
                    ? busy.depth
                      ? 'Depth ' + busy.depth
                      : 'Loading…'
                    : a
                      ? (a.limitReached ? 'Time limit · ' : '') + 'Depth ' + a.depth
                      : fin
                        ? 'Finished'
                        : thinking
                          ? 'Thinking…'
                          : 'Ready'}
                  <button title="Engine settings" className="icon" onClick={() => show('settings')}>
                    <SlidersHorizontal />
                  </button>
                </div>
              </div>
              <div className="scroller" ref={content}>
                {variation && (
                  <Branch
                    v={variation}
                    board={b}
                    exit={returnGame}
                    step={navigate}
                    commit={commit}
                    score={score}
                  />
                )}
                {busy && a && (
                  <p className="searchNote">
                    Searching… The result below is from {a.full ? 'Full' : 'Lite'} at depth {a.depth}.
                  </p>
                )}
                {error && (
                  <p role="alert" className="error">
                    {error}
                  </p>
                )}
                {botError && (
                  <button className="soft" onClick={() => retryBot((x) => x + 1)}>
                    {botError} Retry
                  </button>
                )}
                {tab === 'Moves' ? (
                  <HistoryList
                    game={g}
                    all={all}
                    jump={(n) => {
                      experiment(undefined)
                      setGame({ ...g, at: n })
                      branches([])
                      report(undefined)
                      pause(n !== all.length)
                    }}
                    branch={(moves) => {
                      experiment(undefined)
                      branches([])
                      report(undefined)
                      setGame({
                        ...g,
                        moves,
                        at: moves.length,
                        branches: [g.moves, ...g.branches.filter((v) => v !== moves)],
                      })
                      pause(true)
                    }}
                    book={() => show('openings')}
                    title={title}
                    feedback={feedback}
                  />
                ) : (
                  <>
                    {fin ? (
                      <div className="note column">
                        <h2>{fin}</h2>
                        {!variation && (
                          <button className="soft" onClick={enterReview}>
                            Review this game
                          </button>
                        )}
                      </div>
                    ) : a && line ? (
                      <>
                        {tab === 'Coach' ? (
                          <>
                            <Best
                              line={line}
                              settings={s}
                              play={variation ? undefined : play}
                              copy={copy}
                              preview={() => preview(line.moves, 1)}
                            />
                            <Lesson
                              key={key}
                              analysis={a}
                              copy={copy}
                              s={s}
                              patch={patch}
                              preview={preview}
                            />
                          </>
                        ) : (
                          <Lines analysis={a} preview={preview} s={s} />
                        )}
                      </>
                    ) : busy ? (
                      <div className="pending column">
                        <LoaderCircle className="spin" />
                        <h3>{busy.depth ? 'Calculating legal lines…' : 'Loading Stockfish…'}</h3>
                        {busy.mode === 'deep' && s.full && <p>Full engine · 95 MB on first use</p>}
                      </div>
                    ) : (
                      <div className="column practice">
                        <h2>
                          {thinking ? 'Stockfish is thinking…' : side(b.turn()) + ' to move'}
                          {b.isCheck() ? ' · Check' : ''}
                        </h2>
                        {isBot && (
                          <p>
                            {difficulty[s.botLevel]} opponent · You play {side(g.player)}.
                          </p>
                        )}
                        {feedback && s.feedback && <FeedbackNote feedback={feedback} />}
                        {!thinking && (
                          <p>
                            Check for threats and undefended pieces. Try a move on the board, or choose
                            Analyze position for help.
                          </p>
                        )}
                        {paused && isBot && (
                          <button className="soft" onClick={() => pause(false)}>
                            Resume from here
                          </button>
                        )}
                      </div>
                    )}
                    {!!tree.length && tab === 'Lines' && (
                      <div className="column mt-4">
                        <h3>Variation tree</h3>
                        {tree.map((path, i) => (
                          <button
                            key={i}
                            className="entry"
                            onClick={() => {
                              experiment({ path, i: 1, prior: variation?.prior ?? a })
                              setTab('Coach')
                            }}
                          >
                            {path
                              .slice(0, 9)
                              .map((m) => (m.color === 'w' ? numbered(m) + ' ' : '') + m.san)
                              .join(' ')}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="footer">
                <div className="row spread positionInfo">
                  <span className="row">
                    <span className={'turnDisc ' + b.turn()} />
                    {fin ? 'Game over' : side(b.turn()) + ' to move' + (b.isCheck() ? ' · Check' : '')}
                  </span>
                  {!fin && !variation && (
                    <button
                      className="bestSwitch"
                      role="switch"
                      aria-checked={automatic}
                      aria-label="Automatic best moves"
                      title="Automatic best moves in this mode"
                      onClick={toggleBest}
                    >
                      Best moves <b>{automatic ? 'On' : 'Off'}</b>
                    </button>
                  )}
                  <button className="row subtle" onClick={() => copy(current)}>
                    {copied ? <Check size={16} /> : <CopyIcon />}Copy FEN
                  </button>
                </div>
                <div className="row actions">
                  {busy?.mode === 'deep' ? (
                    <button className="primary" onClick={stop}>
                      <Square fill="currentColor" />
                      Stop search
                    </button>
                  ) : (
                    <button
                      className="primary"
                      disabled={!!fin || theirs}
                      onClick={() => {
                        setTab('Coach')
                        run(true)
                      }}
                    >
                      <ScanSearch />
                      Analyze position
                    </button>
                  )}
                  <button
                    className={'soft ' + (variation ? 'chosen' : '')}
                    disabled={!variation && (!!fin || theirs)}
                    onClick={() => {
                      variation ? returnGame() : preview([], 0)
                      setTab('Coach')
                    }}
                  >
                    <GitBranch />
                    {variation ? 'Exit line' : 'What if?'}
                  </button>
                </div>
              </div>
            </>
          )}
        </aside>
      </main>
      <div className="under row spread">
        <button className="row" onClick={() => show('games')}>
          <CheckCheck />
          {storageProblem ? 'Export PGN to save' : 'Saved on this device'}
        </button>
        <InstallApp />
        <button className="row" onClick={() => show('guide')}>
          <CircleHelp />
          Guide &amp; shortcuts
        </button>
      </div>
      {dialog === 'chesscom' ? (
        <GamesDialog link={link} close={() => show(undefined)} manual={() => show('import')} />
      ) : dialog === 'photo' ? (
        <PhotoImport
          s={s}
          close={() => show(undefined)}
          source={photoFile}
          load={(fen, bottom) => {
            const next = fresh(fen)
            photoAnalysis.current = next.id
            saveAndLoad(next)
            orient(bottom)
          }}
        />
      ) : (
        dialog && (
          <Dialogs
            key={dialog}
            dialog={dialog}
            close={() => show(undefined)}
            show={show}
            game={g}
            board={b}
            book={book}
            saves={saves}
            analyses={analysisHistory}
            settings={s}
            patch={patch}
            load={saveAndLoad}
            copy={copy}
          />
        )
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
