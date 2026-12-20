import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cacheArchive,
  emptyArchive,
  openMatch,
  parseMatch,
  profileFragment,
  syncArchive,
  username,
} from '../src/chesscom'

const archive = 'https://api.chess.com/pub/player/test_player/games/'
const game = {
  rules: 'chess',
  url: 'https://www.chess.com/game/live/420',
  end_time: 1700000000,
  white: { username: 'Cloud', rating: 900 },
  black: { username: 'Test_Player', rating: 950 },
  time_class: 'rapid',
  time_control: '600',
  pgn: '[Event "Live Chess"]\n[White "Cloud"]\n[Black "Test_Player"]\n[Result "0-1"]\n\n1. f3 {[%clk 0:09:51]} 1... e5 2. g4 Qh4# 0-1\n',
}
const signal = new AbortController().signal
test('accept only public usernames and member links', () => {
  assert.equal(username(' @Test_Player '), 'Test_Player')
  assert.equal(username('https://www.chess.com/member/Test_Player?ref=abc'), 'Test_Player')
  assert.equal(profileFragment('#connect=Test_Player'), 'Test_Player')
  for (const bad of ['', 'bad/path', 'player@example.com', 'https://arbitrary.org/member/player', 'abc?x'])
    assert.throws(() => username(bad))
  assert.equal(profileFragment('#connect=user&redirect=abc'), '')
})
test('archive imports completed standard games and scores from the account side', () => {
  const result = parseMatch(game, 'test_player')!
  assert.equal(result.color, 'b')
  assert.equal(result.outcome, 'Won')
  assert.equal(result.control, '10 min')
  assert.equal(parseMatch(game, 'cloud')?.outcome, 'Lost')
  assert.equal(
    parseMatch({ ...game, pgn: game.pgn.replaceAll('0-1', '1/2-1/2') }, 'Cloud')?.outcome,
    'Drew',
  )
  const board = openMatch(result, 'test_player')
  assert.equal(board.player, 'b')
  assert.deepEqual(board.moves, ['f2f3', 'e7e5', 'g2g4', 'd8h4'])
  assert.equal(board.chessCom, game.url)
  assert.equal(board.date, game.end_time * 1000)
  assert.equal(board.at, 4)
  assert.throws(() => openMatch(result, 'unknown'))
  for (const row of [
    { ...game, end_time: 0 },
    { ...game, rules: 'chess960' },
    { ...game, url: 'https://example.com/123' },
    { ...game, pgn: game.pgn.replaceAll('0-1', '*') },
    { ...game, pgn: game.pgn.replace(/0-1\n$/, '*') },
  ])
    assert.equal(parseMatch(row, 'cloud'), undefined)
  assert.equal(parseMatch(game, 'another'), undefined)
})
test('refresh reads months in order, skips arbitrary URLs and deduplicates newest first', async () => {
  const calls: string[] = []
  const get: typeof fetch = async (url, init) => {
    assert.equal(init?.credentials, 'omit')
    assert.equal(init?.signal, signal)
    const path = String(url)
    calls.push(path)
    if (path.endsWith('archives'))
      return Response.json({
        archives: [
          archive + '2024/01',
          'https://arbitrary.org/2027/02',
          archive + '2025/01',
          archive + '2024/12',
        ],
      })
    return Response.json({
      games: path.endsWith('2025/01')
        ? [game, { ...game, end_time: game.end_time + 100, url: game.url + '1' }]
        : [game],
    })
  }
  const state = await syncArchive('Test_Player', emptyArchive, signal, false, get)
  assert.deepEqual(
    calls,
    ['archives', '2025/01', '2024/12'].map((x) => archive + x),
  )
  assert.equal(state.games.length, 2)
  assert.equal(state.games[0].url, game.url + '1')
  const older = await syncArchive('Test_Player', state, signal, true, get)
  assert.equal(calls.at(-1), archive + '2024/01')
  const refreshed = await syncArchive('Test_Player', older, signal, false, get)
  assert.equal(refreshed.games.length, 2)
  assert.equal(refreshed.loaded.length, 3)
  const saved = cacheArchive({ ...state, games: Array(100).fill(state.games[0]) })
  assert.equal(saved.games.length, 25)
  assert.equal(saved.loaded.length, 0)
})
test('handle unavailable, missing or empty archives without erasing prior games', async () => {
  const good = { ...emptyArchive, user: 'test_player', games: [parseMatch(game, 'test_player')!] }
  for (const status of [404, 429, 503]) {
    await assert.rejects(
      syncArchive('test_player', good, signal, false, async () => new Response(null, { status })),
    )
    assert.equal(good.games.length, 1)
  }
  const noGames = await syncArchive('somebody', good, signal, false, async () =>
    Response.json({ archives: [] }),
  )
  assert.deepEqual(noGames.games, [])
})
