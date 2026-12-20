import type { Color } from 'chess.js'
import { importGame } from './game'

// Only the index of completed months and its standard-chess archives are read.
// IDs and dates come from the archive. Never follow a remote URL supplied by a record.
export type Match = {
  url: string
  when: number
  pgn: string
  color: Color
  rival: string
  rating?: number
  opponentRating?: number
  outcome: 'Won' | 'Lost' | 'Drew'
  format: string
  control: string
}
export type Archive = {
  user: string
  updated: number
  games: Match[]
  months: string[]
  loaded: string[]
}
export const emptyArchive: Archive = { user: '', updated: 0, games: [], months: [], loaded: [] }

export function username(input: string) {
  let user = input.trim().replace(/^@/, '')
  const profile = /^(?:https?:\/\/)?(?:www\.)?chess\.com\/member\/([\w-]+)\/?(?:[?#].*)?$/i.exec(user)
  if (profile) user = profile[1]
  if (!/^[a-z\d_-]{1,50}$/i.test(user))
    throw Error('Enter your Chess.com username or a chess.com/member/ profile link.')
  return user
}
export function profileFragment(hash: string) {
  const m = /^#connect=([\w-]{1,50})$/i.exec(hash)
  return m?.[1] || ''
}

function clock(control: string) {
  const m = /^(\d+)(?:\+(\d+))?$/.exec(control)
  if (!m) return ''
  const s = Number(m[1])
  return (s % 60 ? s + 's' : s / 60 + ' min') + (m[2] ? ' + ' + m[2] + 's' : '')
}

type RemoteGame = {
  rules?: string
  url?: string
  pgn?: string
  end_time?: number
  time_class?: string
  time_control?: string
  white?: { username?: string; rating?: number; result?: string }
  black?: { username?: string; rating?: number; result?: string }
}
export function parseMatch(row: RemoteGame, user: string): Match | undefined {
  if (
    !row ||
    row.rules !== 'chess' ||
    !row.end_time ||
    !Number.isSafeInteger(row.end_time) ||
    row.end_time <= 0 ||
    !row.url ||
    !/^https:\/\/(?:www\.)?chess\.com\/game\/(live|daily)\/[a-z\d-]+\/?$/i.test(row.url) ||
    typeof row.pgn !== 'string' ||
    row.pgn.length > 180000
  )
    return
  const { white, black } = row
  if (typeof white?.username !== 'string' || typeof black?.username !== 'string') return
  const color =
    white.username.toLowerCase() === user.toLowerCase()
      ? 'w'
      : black.username.toLowerCase() === user.toLowerCase()
        ? 'b'
        : undefined
  if (!color) return
  const result = /^\[Result "(1-0|0-1|1\/2-1\/2)"\]\s*$/m.exec(row.pgn)?.[1]
  if (!result || !row.pgn.trimEnd().endsWith(result) || !/(?:^|\s)1\.\s*\S+/m.test(row.pgn)) return
  const [me, them] = color === 'w' ? [white, black] : [black, white]
  const type = row.time_class || ''
  const format = ['bullet', 'blitz', 'rapid', 'daily'].includes(type)
    ? type[0].toUpperCase() + type.slice(1)
    : 'Chess'
  return {
    url: row.url,
    when: row.end_time * 1000,
    pgn: row.pgn.replace(/\s*\{\[%clk [^}]*\]\}/g, '').trim(),
    color,
    rival: them.username!,
    rating: me.rating,
    opponentRating: them.rating,
    outcome: result === '1/2-1/2' ? 'Drew' : (result === '1-0') === (color === 'w') ? 'Won' : 'Lost',
    format,
    control: clock(row.time_control || ''),
  }
}
export function openMatch(match: Match, user: string) {
  const game = importGame(match.pgn)
  const player = match.color === 'w' ? 'White' : 'Black'
  if (game.headers[player]?.toLowerCase() !== user.toLowerCase() || !game.moves.length)
    throw Error('The archived PGN does not match this player. Try another game.')
  game.date = match.when
  game.player = match.color
  game.chessCom = match.url
  return game
}
export function combine(games: Match[], incoming: Match[]) {
  const byURL = new Map<string, Match>()
  for (const m of [...games, ...incoming]) byURL.set(m.url, m)
  return Array.from(byURL.values()).sort((a, b) => b.when - a.when)
}

export async function syncArchive(
  input: string,
  old: Archive,
  signal: AbortSignal,
  older = false,
  request: typeof fetch = fetch,
) {
  const user = username(input),
    id = user.toLowerCase()
  const previous = old.user.toLowerCase() === id ? old : emptyArchive
  const base = 'https://api.chess.com/pub/player/' + id + '/games/'
  async function read(path: string) {
    const response = await request(base + path, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (response.status === 404)
      throw Error(
        path === 'archives'
          ? 'Player not found. Check the spelling of your Chess.com username.'
          : 'This month is not available yet. Try again later.',
      )
    if (response.status === 429)
      throw Error('Chess.com has limited requests. Wait a few minutes before refreshing.')
    if (!response.ok)
      throw Error(
        'Chess.com could not return the archive (' +
          response.status +
          '). Try again later or import a PGN.',
      )
    return response.json()
  }
  let months = previous.months
  if (!older) {
    const index = await read('archives')
    if (!Array.isArray(index?.archives))
      throw Error('Chess.com did not return a games list. Try again later.')
    const available = new Set<string>()
    for (const path of index.archives) {
      if (typeof path !== 'string') continue
      const match =
        /^https:\/\/api\.chess\.com\/pub\/player\/[\w-]+\/games\/(\d{4}\/(?:0[1-9]|1[0-2]))$/i.exec(path)
      if (match) available.add(match[1])
    }
    months = [...available].sort().reverse()
    if (index.archives.length && !months.length) throw Error('This archive format is not supported.')
  }
  let games = previous.games
  const loaded = new Set(previous.loaded)
  const targets = older ? months.filter((m) => !loaded.has(m)).slice(0, 1) : months.slice(0, 2)
  for (const [i, month] of targets.entries()) {
    if (i && (games.length >= 12 || loaded.has(month))) break
    const data = await read(month)
    if (!Array.isArray(data?.games)) throw Error('This archive could not be read. Try refreshing later.')
    const added: Match[] = data.games.flatMap((row: RemoteGame) => {
      const m = parseMatch(row, user)
      return m ? [m] : []
    })
    games = combine(games, added)
    loaded.add(month)
  }
  return { user, games, months, loaded: [...loaded], updated: older ? previous.updated : Date.now() }
}

// Only the most recent games are kept between visits. A fresh fetch restores their month.
export function cacheArchive(data: Archive) {
  let size = 0
  const games: Match[] = []
  for (const g of data.games.slice(0, 25)) {
    size += g.pgn.length
    if (size > 220000) break
    games.push(g)
  }
  return { ...data, games, loaded: [] }
}
