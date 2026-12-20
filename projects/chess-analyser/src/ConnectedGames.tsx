import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  ChevronRight,
  CloudCheck,
  History,
  Link2,
  RefreshCw,
  Unlink,
} from 'lucide-react'
import { Modal } from './Dialogs'
import { side, type Game } from './game'
import {
  cacheArchive,
  emptyArchive,
  openMatch,
  profileFragment,
  syncArchive,
  username,
  type Archive,
  type Match,
} from './chesscom'

const key = 'chessmaster.v1.chesscom'
function saved(): Archive {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null')
    if (
      value &&
      value.user === username(value.user) &&
      Array.isArray(value.games) &&
      Array.isArray(value.months)
    )
      return value
  } catch {}
  return emptyArchive
}

export function useChessCom(onReview: (game: Game) => void) {
  const [data, update] = useState<Archive>(saved)
  const [draft, setDraft] = useState(() => profileFragment(location.hash) || data.user)
  const [busy, working] = useState(false)
  const [error, fail] = useState('')
  const [previewError, invalid] = useState('')
  const client = useRef<AbortController | null>(null)
  const state = useRef(data)
  const last = useRef(0)
  const refresh = useCallback(async (user: string, older = false) => {
    if (client.current) return
    try {
      user = username(user)
    } catch (e) {
      fail((e as Error).message)
      return
    }
    const request = new AbortController()
    client.current = request
    last.current = Date.now()
    working(true)
    fail('')
    invalid('')
    const timeout = window.setTimeout(() => request.abort(), 45000)
    try {
      const next = await syncArchive(user, state.current, request.signal, older)
      if (client.current !== request) return
      state.current = next
      update(next)
      setDraft(user)
      try {
        localStorage.setItem(key, JSON.stringify(cacheArchive(next)))
      } catch {
        fail('Storage is full. You can still review these games during this visit.')
      }
    } catch (e) {
      if (client.current !== request) return
      fail(
        request.signal.aborted
          ? 'Chess.com took too long. Try Refresh again.'
          : e instanceof TypeError || e instanceof SyntaxError
            ? 'Could not read Chess.com. Check your connection or import a PGN file.'
            : (e as Error).message,
      )
    } finally {
      clearTimeout(timeout)
      if (client.current === request) {
        client.current = null
        working(false)
      }
    }
  }, [])
  useEffect(() => {
    const shortcut = profileFragment(location.hash)
    if (shortcut) history.replaceState(null, '', location.pathname + location.search)
    if (shortcut && !state.current.user) void refresh(shortcut)
    else if (state.current.user) void refresh(state.current.user)
    function check() {
      if (
        document.visibilityState === 'visible' &&
        navigator.onLine &&
        state.current.user &&
        Date.now() - last.current >= 300000
      )
        void refresh(state.current.user)
    }
    const timer = window.setInterval(check, 30000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
      client.current?.abort()
      client.current = null
    }
  }, [refresh])
  function clear() {
    client.current?.abort()
    client.current = null
    state.current = emptyArchive
    working(false)
    update(emptyArchive)
    fail('')
    invalid('')
    setDraft('')
    try {
      localStorage.removeItem(key)
    } catch {}
  }
  function review(match: Match) {
    try {
      invalid('')
      onReview(openMatch(match, data.user))
      return true
    } catch {
      invalid('Could not replay this game. Open the original game or choose another one.')
      return false
    }
  }
  return { data, draft, setDraft, busy, refresh, clear, error, previewError, review }
}

type Connection = ReturnType<typeof useChessCom>
function dateText(t: number) {
  return new Date(t).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
export function Latest({ link, show }: { link: Connection; show: () => void }) {
  const { data, busy, error } = link
  if (!data.user) return null
  const first = data.games[0]
  return (
    <div className="latestMatch row">
      <button className="row syncedGames" onClick={show} title="View Chess.com games">
        {busy ? <RefreshCw className="animate-spin" /> : <CloudCheck />}
        <b>{data.user}</b>
        {error ? (
          <span className="syncIssue">Sync paused · {first ? 'Showing saved games' : 'Retry'}</span>
        ) : first ? (
          <span>
            Latest · <strong className={'result' + first.outcome}>{first.outcome}</strong> vs{' '}
            {first.rival} · {first.format}
          </span>
        ) : (
          <span>{busy ? 'Checking games…' : 'No completed games yet'}</span>
        )}
      </button>
      {first && (
        <button
          className="row openNewest"
          onClick={() => {
            if (!link.review(first)) show()
          }}
        >
          <ChartNoAxesCombined />
          Review latest
        </button>
      )}
    </div>
  )
}
export function GamesDialog({
  link,
  close,
  manual,
}: {
  link: Connection
  close: () => void
  manual: () => void
}) {
  const { data, draft, setDraft, busy, refresh, clear, error, previewError, review } = link
  const [format, filter] = useState('All')
  const [count, display] = useState(12)
  const matches = data.games.filter((g) => format === 'All' || g.format === format)
  const formats = [...new Set(data.games.map((g) => g.format))]
  const nextMonth = data.months.find((m) => !data.loaded.includes(m))
  const recent = matches.slice(0, 20)
  const wins = recent.filter((m) => m.outcome === 'Won').length
  const losses = recent.filter((m) => m.outcome === 'Lost').length
  const latest = matches[0]
  return (
    <Modal title="Chess.com games" close={close}>
      {!data.user ? (
        <form
          className="connectForm"
          onSubmit={(e) => {
            e.preventDefault()
            void refresh(draft)
          }}
        >
          <div className="connectIntro">
            <History />
            <h3>Review your finished games</h3>
            <p>
              Connect once on this device. Your latest games will appear here automatically, ready for
              Stockfish review.
            </p>
          </div>
          <label htmlFor="chess-user">Chess.com username or profile link</label>
          <input
            id="chess-user"
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Your username"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={busy}
          />
          <button type="submit" className="primary" disabled={busy || !draft.trim()}>
            {busy ? <RefreshCw className="animate-spin" /> : <Link2 />}
            {busy ? 'Fetching finished games…' : 'Connect Chess.com'}
          </button>
          <p className="syncFine">
            Public games only. No password needed. The username and recent games are saved in this
            browser.
          </p>
        </form>
      ) : (
        <>
          <div className="row spread syncTop">
            <div>
              <strong>{data.user}</strong>
              <div className="syncFine" role="status">
                {busy ? 'Checking Chess.com…' : 'Checked ' + dateText(data.updated)}
              </div>
            </div>
            <button className="soft" disabled={busy} onClick={() => void refresh(data.user)}>
              <RefreshCw className={busy ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
          {data.games.length > 0 && (
            <>
              <div className="row archiveFilters">
                {['All', ...formats].map((f) => (
                  <button
                    key={f}
                    className={format === f ? 'chosen' : ''}
                    aria-pressed={format === f}
                    onClick={() => {
                      filter(f)
                      display(12)
                    }}
                  >
                    {f}
                  </button>
                ))}
              </div>
              {latest && (
                <div className="record row spread">
                  <span>
                    Last {recent.length}
                    {format !== 'All' ? ' ' + format.toLowerCase() : ''}{' '}
                    {recent.length === 1 ? 'game' : 'games'}
                  </span>
                  <span>
                    <b className="resultWon">{wins}W</b> ·{' '}
                    <b className="resultDrew">{recent.length - wins - losses}D</b> ·{' '}
                    <b className="resultLost">{losses}L</b>
                  </span>
                </div>
              )}
            </>
          )}
        </>
      )}
      {(error || previewError) && (
        <div role="alert" className="scanError">
          {previewError || error}
        </div>
      )}
      {data.user && (
        <>
          {latest ? (
            <div className="archiveList">
              {matches.slice(0, count).map((m, i) => (
                <div className="row matchRow" key={m.url}>
                  <button
                    className="row matchOpen"
                    onClick={() => review(m)}
                    aria-label={'Review ' + m.format + ' game vs ' + m.rival + ', ' + dateText(m.when)}
                  >
                    <div className={'resultPill result' + m.outcome}>{m.outcome}</div>
                    <div className="matchInfo">
                      <strong>
                        {m.rival} {m.opponentRating && <span>({m.opponentRating})</span>}
                      </strong>
                      <span>
                        {side(m.color)} · {m.format} {m.control}
                      </span>
                      <small>
                        {i === 0 ? 'Latest · ' : ''}
                        {dateText(m.when)}
                      </small>
                    </div>
                    <ChevronRight />
                  </button>
                  <a
                    href={m.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open original on Chess.com"
                    aria-label={'Open original game vs ' + m.rival + ' on Chess.com'}
                  >
                    <ArrowUpRight />
                  </a>
                </div>
              ))}
              {matches.length > count ? (
                <button className="soft full" onClick={() => display((n) => n + 20)}>
                  Show more games
                </button>
              ) : (
                nextMonth && (
                  <button
                    className="soft full"
                    disabled={busy}
                    onClick={() => void refresh(data.user, true)}
                  >
                    Load games from {nextMonth}
                  </button>
                )
              )}
            </div>
          ) : (
            <>
              <p>
                No completed standard games found. Games can take time to appear in the Chess.com
                archive.
              </p>
              {nextMonth && (
                <button className="soft" disabled={busy} onClick={() => void refresh(data.user, true)}>
                  Check {nextMonth}
                </button>
              )}
            </>
          )}
          <p className="syncFine">
            Select a game to review your moves. Chess Master checks for finished games every 5 minutes
            while open and visible. Chess.com may publish them later.
          </p>
          <button
            className="row subtle disconnect"
            onClick={() => {
              clear()
              filter('All')
              display(12)
            }}
          >
            <Unlink />
            Disconnect and clear synced list
          </button>
        </>
      )}
      <div className="syncEnd">
        <button className="subtle" onClick={manual}>
          Import PGN instead
        </button>
        <small>Chess Master is independent and is not affiliated with Chess.com.</small>
      </div>
    </Modal>
  )
}
