import { Chess, type Color, type Square } from 'chess.js'
import { cpLoss, display, type Analysis } from './engine'
import { names, other, side } from './game'

// All position features are measured on a legal engine line. Neither attacked
// squares nor a material count are treated as proof of a forced win.
const centre: Square[] = ['e4', 'd4', 'e5', 'd5']
const weights = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
function snapshot(b: Chess, c: Color) {
  const own = b
    .board()
    .flat()
    .filter((p) => p !== null && p.color === c)
  const pawns = b.findPiece({ color: c, type: 'p' })
  const files = pawns.map((s) => s.charCodeAt(0))
  const isolated = pawns.filter((_, i) => !files.some((f) => Math.abs(f - files[i]) === 1))
  const passed = pawns.filter(
    (s) =>
      !b
        .findPiece({ color: other(c), type: 'p' })
        .some(
          (t) =>
            Math.abs(s.charCodeAt(0) - t.charCodeAt(0)) <= 1 &&
            (Number(t[1]) - Number(s[1])) * (c === 'w' ? 1 : -1) > 0,
        ),
  )
  const exposed = own
    .filter((p) => p && p.type !== 'k' && b.isAttacked(p.square, other(c)) && !b.isAttacked(p.square, c))
    .sort((a, z) => weights[z!.type] - weights[a!.type])
    .map((p) => names[p!.type].toLowerCase() + ' on ' + p!.square)
  return {
    material: own.reduce((v, p) => v + weights[p!.type], 0),
    control: centre.filter((s) => b.isAttacked(s, c)),
    isolated,
    passed,
    exposed,
  }
}
export function grandmaster(a: Analysis) {
  const first = a.lines[0],
    m = first.moves[0],
    c = m.color
  const before = new Chess(a.fen),
    after = new Chess(m.after)
  const legal = after.moves({ verbose: true })
  const checks = legal.filter((x) => /[+#]$/.test(x.san))
  const captures = legal.filter((x) => x.captured)
  const end = first.moves[Math.min(9, first.moves.length - 1)]
  const finalPosition = new Chess(end.after)
  const own = snapshot(before, c),
    now = snapshot(after, c),
    enemy = snapshot(after, other(c))
  const ownEnd = snapshot(finalPosition, c),
    enemyEnd = snapshot(finalPosition, other(c))
  const gained = now.control.filter((s) => !own.control.includes(s))
  const ceded = own.control.filter((s) => !now.control.includes(s) && after.get(s)?.color !== c)
  const detail: string[] = []
  if (now.exposed.length)
    detail.push(
      'After ' +
        m.san +
        ', the ' +
        now.exposed[0] +
        ' is attacked and undefended. Calculate the capture before assuming it works.',
    )
  if (enemy.exposed.length)
    detail.push(
      'Look at the opposing ' +
        enemy.exposed[0] +
        '. It is attacked and undefended after ' +
        m.san +
        '.',
    )
  if (gained.length) detail.push(side(c) + ' gains control of ' + gained.join(' and ') + '.')
  if (ceded.length) detail.push(side(c) + ' gives up control of ' + ceded.join(' and ') + '.')
  if (now.passed.length)
    detail.push('Passed pawns for ' + side(c) + ' stand on ' + now.passed.join(', ') + '.')
  if (now.isolated.length)
    detail.push(
      'Check the isolated ' +
        (now.isolated.length === 1 ? 'pawn' : 'pawns') +
        ' on ' +
        now.isolated.join(', ') +
        '.',
    )
  const considered = a.lines.slice(0, 5).map((l, i) => {
    const move = l.moves[0],
      reply = l.moves[1],
      follow = l.moves[2]
    const delta = first.mate === undefined && l.mate === undefined ? cpLoss(first, l, c) : undefined
    return {
      move: move.san,
      reply: reply?.san,
      follow: follow?.san,
      score: display(l),
      delta,
      label:
        i === 0
          ? 'Top line'
          : delta === undefined
            ? 'Mate comparison'
            : delta <= 24
              ? 'Close · ' + delta + ' cp'
              : delta + ' cp behind',
    }
  })
  const advantage = ownEnd.material - enemyEnd.material
  const material =
    advantage === 0
      ? 'material is level'
      : side(advantage > 0 ? c : other(c)) +
        ' is ahead by about ' +
        (Math.abs(advantage) === 1 ? 'one pawn' : Math.abs(advantage) + ' pawns') + ' in material'
  const horizon =
    first.moves.length === 1
      ? 'After ' + m.san
      : 'At ' + end.before.split(' ')[5] + (end.color === 'b' ? '...' : '. ') + end.san
  const balance = finalPosition.isCheckmate()
    ? horizon + ' the position is checkmate.'
    : finalPosition.isDraw()
      ? horizon + ' the position is drawn.'
      : horizon + ', ' + material + '.'
  const forcing =
    legal.length === 0
      ? 'No legal reply.'
      : legal.length === 1
        ? 'Only ' + legal[0].san + ' is legal.'
        : side(other(c)) +
          ' has ' +
          legal.length +
          ' legal replies. ' +
          (checks.length
            ? (checks.length === 1 ? 'The only check is ' : checks.length + ' checks are available, including ') +
              checks
                .slice(0, 3)
                .map((x) => x.san)
                .join(', ') +
              '. '
            : 'There is no immediate check. ') +
          (captures.length
            ? (captures.length === 1 ? 'The only capture is ' : captures.length + ' captures are available, including ') +
              captures
                .slice(0, 3)
                .map((x) => x.san)
                .join(', ') +
              '.'
            : 'There is no immediate capture.')
  return {
    considered,
    forcing,
    balance,
    detail: legal.length ? detail : [],
    replyCount: legal.length,
    who: side(c),
    horizon: Math.min(first.moves.length, 10),
  }
}
