import { grandmaster } from './grandmaster'
import { Chess, type Color, type Move, type Square, SQUARES } from 'chess.js'
import { names, other, side } from './game'
import { type Analysis, type Score, cpLoss, display } from './engine'
export const levels = ['Beginner', 'Intermediate', 'Advanced', 'Grandmaster'] as const
export type Level = (typeof levels)[number]
export const value = { k: 100, p: 1, n: 3, b: 3, r: 5, q: 9 }
const center: Square[] = ['d4', 'e4', 'd5', 'e5']
const list = (items: string[]) => new Intl.ListFormat('en').format(items)
const men = (b: Chess) =>
  b
    .board()
    .flat()
    .filter((p) => p !== null)
function targets(b: Chess, sq: Square, c: Color) {
  return SQUARES.filter((s) => b.attackers(s, c).includes(sq))
}
export function risks(b: Chess, c: Color = b.turn()) {
  return men(b)
    .filter((p) => p.color === c && b.isAttacked(p.square, other(c)))
    .map((p) => ({
      ...p,
      from: b.attackers(p.square, other(c)),
      loose: !b.isAttacked(p.square, c),
    }))
    .sort((a, b) => Number(b.loose) - Number(a.loose) || value[b.type] - value[a.type])
}
const squareText = (b: Chess, s: Square) => names[b.get(s)!.type].toLowerCase() + ' on ' + s
function passed(b: Chess, sq: Square, c: Color) {
  return !b
    .findPiece({ type: 'p', color: other(c) })
    .some(
      (s) =>
        Math.abs(s.charCodeAt(0) - sq.charCodeAt(0)) <= 1 &&
        (Number(s[1]) - Number(sq[1])) * (c === 'w' ? 1 : -1) > 0,
    )
}
function pins(b: Chess, sq: Square, c: Color) {
  const enemy = other(c),
    king = b.findPiece({ type: 'k', color: enemy })[0]
  if (!'qrb'.includes(b.get(sq)!.type) || b.isCheck()) return []
  return targets(b, sq, c).filter((s) => {
    if (b.get(s)?.color !== enemy) return false
    const clone = new Chess(b.fen())
    clone.remove(s)
    return clone.attackers(king, c).includes(sq)
  })
}
export function explain(m: Move, level: Level = 'Beginner') {
  const a = new Chess(m.before),
    b = new Chess(m.after),
    c = m.color,
    o = other(c),
    piece = names[m.piece].toLowerCase()
  const before = targets(a, m.from, c),
    after = targets(b, m.to, c)
  const newSquares = after.filter((s) => !before.includes(s))
  const central = newSquares.filter((s) => center.includes(s))
  const attacks = after
    .filter((s) => b.get(s)?.color === o && b.get(s)?.type !== 'k')
    .sort((x, y) => value[b.get(y)!.type] - value[b.get(x)!.type])
  const covers = newSquares.filter((s) => b.get(s)?.color === c && b.isAttacked(s, o))
  const defended = newSquares.filter((s) => b.get(s)?.color === c)
  const threats = risks(a, c)
  const exposed = threats.find((p) => p.square === m.from)
  const pin = pins(b, m.to, c)[0]
  const ideas: string[] = []
  const reason = (text: string) => {
    if (text && !ideas.includes(text)) ideas.push(text)
  }
  const home = c === 'w' ? '1' : '8'
  const development =
    'nb'.includes(m.piece) && m.from[1] === home && m.to[1] !== home && a.moveNumber() <= 14
  const king = b.findPiece({ type: 'k', color: o })[0]
  const discovered = b.attackers(king, c).filter((s) => s !== m.to && !a.attackers(king, c).includes(s))
  let lesson = 'Before committing, check what your opponent can capture after ' + m.san + '.'
  const mate = b.isCheckmate()
  if (mate) {
    reason(
      'This is checkmate. The king on ' +
        king +
        ' has no legal escape, and the check cannot be blocked or captured.',
    )
    lesson = 'In a mating pattern, count the escape squares as well as the attackers.'
  } else if (b.isStalemate()) {
    reason(side(o) + ' has no legal move and is not in check. That makes this a draw.')
    lesson = 'When ahead, leave your opponent a legal move unless you are giving check.'
  } else {
    if (a.isCheck()) {
      reason(
        m.piece === 'k'
          ? 'The king steps out of check onto ' + m.to + '.'
          : a.attackers(a.findPiece({ type: 'k', color: c })[0], o).includes(m.to)
            ? 'This removes the checking piece on ' + m.to + '.'
            : 'This answers the check on your king.',
      )
    }
    if (m.isKingsideCastle() || m.isQueensideCastle()) {
      reason(
        'Castling moves the king to ' +
          m.to +
          ' and brings the rook to ' +
          (m.isKingsideCastle() ? 'f' : 'd') +
          home +
          ' in one turn.',
      )
      lesson = 'Compare the pawn cover on each wing before choosing where to castle.'
    }
    if (m.promotion) {
      reason('Your pawn reaches the last rank and becomes a ' + names[m.promotion].toLowerCase() + '.')
      lesson = 'Check for stalemate before choosing a promotion piece.'
    }
    if (m.captured) {
      const target = m.isEnPassant() ? m.to[0] + m.from[1] : m.to
      reason(
        'The ' +
          piece +
          ' takes the ' +
          names[m.captured].toLowerCase() +
          ' on ' +
          target +
          (m.isEnPassant() ? ' en passant.' : !a.isAttacked(m.to, o) ? ', which had no defender.' : '.'),
      )
      lesson = 'Calculate the full exchange on ' + m.to + ' before counting any material gain.'
    }
    if (b.isCheck()) {
      const n = b.moves().length
      reason(
        (discovered.length && !m.isKingsideCastle() && !m.isQueensideCastle()
          ? 'Moving the ' + piece + ' uncovers a check from ' + discovered[0] + '. '
          : 'This gives check. ') +
          side(o) +
          ' has ' +
          (n === 1 ? 'only one legal reply.' : n + ' legal replies.'),
      )
      lesson = 'Calculate forcing moves first. A check narrows the replies you need to consider.'
    }
    if (pin) {
      reason('The ' + piece + ' pins the ' + squareText(b, pin) + ' to the king on ' + king + '.')
      lesson = 'A pinned piece cannot legally expose its king. Look for a second attacker.'
    }
    if (exposed && !b.isAttacked(m.to, o) && m.piece !== 'k')
      reason(
        'Your ' +
          piece +
          ' escapes the attack from ' +
          list(exposed.from) +
          ' and lands on a square the opponent does not attack.',
      )
    if (development) {
      reason(
        'Your ' +
          piece +
          ' comes off the back rank' +
          (central.length
            ? ' and controls ' + list(central) + ' in the center.'
            : ', bringing another piece into play.'),
      )
      lesson = 'Develop with a purpose. Look for a square where a new piece does two jobs.'
    }
    if (center.includes(m.to) && m.piece === 'p') {
      reason(
        'The pawn takes space in the center on ' +
          m.to +
          (central.length ? ' and controls ' + list(central) + '.' : '.'),
      )
      lesson = 'A central pawn can make room for your other pieces. Watch who attacks it next.'
    }
    const opened = men(b).filter(
      (p) =>
        p.color === c &&
        'bqr'.includes(p.type) &&
        p.square !== m.to &&
        a.get(p.square)?.type === p.type &&
        b.attackers(m.from, c).includes(p.square) &&
        targets(b, p.square, c).length > targets(a, p.square, c).length,
    )
    if (attacks.length) {
      const fork = attacks.length > 1 || b.attackers(king, c).includes(m.to)
      reason(
        'From ' +
          m.to +
          ', the ' +
          names[m.promotion || m.piece].toLowerCase() +
          ' attacks the ' +
          list(attacks.slice(0, 2).map((s) => squareText(b, s))) +
          '.',
      )
      if (fork)
        lesson = 'A double attack creates two targets. Verify whether a single reply can save both.'
    }
    if (covers.length)
      reason('It adds protection to your ' + squareText(b, covers[0]) + ', which is under attack.')
    if (opened.length)
      reason(
        'Vacating ' +
          m.from +
          ' opens a line for your ' +
          list(opened.map((p) => names[p.type].toLowerCase() + ' on ' + p.square)) +
          '.',
      )
    if (m.piece === 'p' && !m.promotion && passed(b, m.to, c))
      reason(
        'The pawn on ' +
          m.to +
          ' is passed. No opposing pawn ahead on its file or a neighboring file can stop it.',
      )
    if (!development && central.length && !(m.piece === 'p' && center.includes(m.to)))
      reason('From ' + m.to + ', the ' + piece + ' controls ' + list(central) + ' in the center.')
    if (defended.length && !covers.length)
      reason('It also protects the ' + squareText(b, defended[0]) + '.')
    if (newSquares.length && !ideas.length)
      reason(
        'The ' +
          piece +
          ' now covers ' +
          list(newSquares.slice(0, 3)) +
          ', beyond its previous reach from ' +
          m.from +
          '.',
      )
    if (!ideas.length)
      reason(
        'The ' +
          piece +
          ' shifts from ' +
          m.from +
          ' to ' +
          m.to +
          '. Compare the replies below before judging that change.',
      )
  }
  const issue = threats.find((p) => p.type === 'k') || threats[0]
  const warning = issue
    ? issue.type === 'k'
      ? 'Your king is in check from ' + list(issue.from) + '.'
      : 'The ' +
        squareText(a, issue.square) +
        ' is attacked from ' +
        list(issue.from) +
        (issue.loose ? ' and has no defender.' : '. Check possible recaptures.')
    : 'No ' + side(c).toLowerCase() + ' piece is currently attacked.'
  const advanced =
    'The ' +
    piece +
    ' covers ' +
    before.length +
    ' squares from ' +
    m.from +
    ' and ' +
    after.length +
    ' from ' +
    m.to +
    ', counting occupied squares.'
  return {
    why: ideas.slice(0, level === 'Beginner' ? 2 : 3).join(' '),
    ideas,
    lesson,
    warning,
    attacks,
    defended,
    threats,
    advanced,
    central,
  }
}
export function replyText(m: Move) {
  const reason = explain(m)
    .ideas[0].replace(/^Your /, 'The ')
    .replaceAll('your ', side(m.color) + '’s ')
  return side(m.color) + ' can play ' + m.san + '. ' + reason
}
export const grades = ['Best', 'Excellent', 'Good', 'Inaccuracy', 'Mistake', 'Blunder'] as const
export function assess(start: Score, end: Score, move: Move, best: string) {
  const loss = cpLoss(start, end, move.color)
  const swing = Math.max(
    0,
    (Math.tanh(start.cp / 400) - Math.tanh(end.cp / 400)) * (move.color === 'w' ? 1 : -1),
  )
  const allowsMate =
    end.mate !== undefined && end.cp * (move.color === 'w' ? 1 : -1) < 0 && start.mate === undefined
  const missedMate =
    start.mate !== undefined && start.cp * (move.color === 'w' ? 1 : -1) > 0 && end.mate === undefined
  const grade =
    best === move.lan
      ? 0
      : allowsMate || swing >= 0.65
        ? 5
        : missedMate || swing >= 0.32
          ? 4
          : swing >= 0.14
            ? 3
            : loss <= 20
              ? 1
              : 2
  return {
    grade: grades[grade],
    index: grade,
    loss,
    swing,
    missed: missedMate || ((move.color === 'w' ? 1 : -1) * start.cp >= 170 && swing >= 0.32),
  }
}
export function facts(a: Analysis, level: Level) {
  const m = a.lines[0].moves[0],
    t = explain(m, level)
  return {
    fen: a.fen,
    side: side(m.color),
    level,
    lines: a.lines.map((l) => ({ scoreForWhite: display(l), moves: l.moves.map((p) => p.san) })),
    facts: [...t.ideas, t.warning, t.lesson],
    ...(level === 'Grandmaster' ? { calculation: grandmaster(a) } : {}),
  }
}
// The optional local model can only sequence evidence and choose questions. All chess assertions come from the board.
export async function guided(a: Analysis, level: Level) {
  const data = facts(a, level)
  const lm = (globalThis as any).LanguageModel
  const quiz = [
    'What changes after ' + data.lines[0].moves[0] + '?',
    'What would you play for ' + side(other(a.lines[0].moves[0].color)) + '?',
    'Which of your pieces needs attention?',
  ]
  if (level === 'Grandmaster' && data.calculation) {
    const second = data.calculation.considered[1]
    if (second)
      quiz[0] =
        'How does the reply to ' +
        second.move +
        ' change the continuation compared with ' +
        data.lines[0].moves[0] +
        '?'
    quiz[2] = 'Which checks or captures must you calculate first?'
    data.facts.push(data.calculation.forcing, ...data.calculation.detail, data.calculation.balance)
  }
  const offline = [quiz[0], data.facts[0], data.facts.at(-1)!]
  if (!lm || !['available', 'downloadable', 'downloading'].includes(await lm.availability()))
    return { ai: false, text: offline }
  const session = await lm.create()
  try {
    const schema = {
      type: 'object',
      properties: {
        question: { type: 'integer', minimum: 0, maximum: 2 },
        evidence: { type: 'integer', minimum: 0, maximum: data.facts.length - 1 },
      },
      required: ['question', 'evidence'],
      additionalProperties: false,
    }
    const raw = await session.prompt(
      'Select a question and the index of a fact matching the chosen chess coaching level. Use zero-based indices. Prefer an immediate danger or forcing move. ' +
        JSON.stringify({ quiz, ...data }),
      { responseConstraint: schema },
    )
    const v = JSON.parse(raw)
    if (
      !Number.isInteger(v.question) ||
      !quiz[v.question] ||
      !Number.isInteger(v.evidence) ||
      !data.facts[v.evidence]
    )
      throw Error('Invalid response')
    return {
      ai: true,
      text: [...new Set([quiz[v.question], data.facts[v.evidence], data.facts[0], data.facts.at(-1)!])],
    }
  } finally {
    session.destroy()
  }
}

// Restrict tactical claims to exchanges and changes visible in a legal principal variation.
export function evidence(moves: Move[]) {
  if (!moves.length) return ''
  const first = moves[0],
    color = first.color
  const seq = moves.slice(0, 10)
  const mate = seq.find((m) => m.san.endsWith('#'))
  if (mate) return 'In this line ' + side(mate.color) + ' delivers mate with ' + mate.san + '.'
  const captures = seq.filter((m) => m.captured || m.promotion)
  if (!captures.length) return ''
  const net = captures.reduce(
    (n, m) =>
      n +
      (color === m.color ? 1 : -1) *
        ((m.captured ? value[m.captured] : 0) + (m.promotion ? value[m.promotion] - 1 : 0)),
    0,
  )
  const last = seq.at(-1)!
  if (net && Math.abs(net) >= 1) {
    const amount = Math.abs(net)
    return (
      'Through ' +
      last.san +
      ', ' +
      side(net > 0 ? color : other(color)) +
      ' gains about ' +
      amount +
      ' pawn' +
      (amount === 1 ? '' : 's') +
      ' of material in this line. Check for further recaptures.'
    )
  }
  if (moves[1]?.captured && moves[1].to === first.to) {
    const reply = moves[1]
    return (
      reply.san +
      ' takes the ' +
      names[first.promotion || first.piece].toLowerCase() +
      ' on ' +
      first.to +
      '. Count both sides of the exchange.'
    )
  }
  return ''
}
export function compareReason(a: Analysis) {
  const [best, next] = a.lines
  if (!next) return 'Stockfish returned one line. No comparison is available.'
  const m = best.moves[0],
    alt = next.moves[0],
    reply = next.moves[1]
  if (best.mate === next.mate && cpLoss(best, next, m.color) <= 24)
    return (
      alt.san +
      ' is also a strong candidate at this depth. The small score difference alone is not a reason to reject it.'
    )
  if (best.mate && best.mate * (m.color === 'w' ? 1 : -1) > 0 && next.mate === undefined)
    return (
      'The search finds a forced mate after ' + m.san + ' but does not show one after ' + alt.san + '.'
    )
  return (
    'Compare ' +
    m.san +
    ' with ' +
    alt.san +
    (reply ? ', when ' + side(reply.color) + ' can answer ' + reply.san : '') +
    '. ' +
    (evidence(next.moves) ||
      'The engine prefers the first line at this depth. Explore both before drawing a strategic conclusion.')
  )
}

export function immediateDanger(fen: string) {
  const b = new Chess(fen)
  if (b.isCheck() || b.isGameOver()) return ''
  const attacker = other(b.turn())
  b.setTurn(attacker)
  const mate = b.moves().find((s) => s.endsWith('#'))
  return mate
    ? 'If you pass, ' +
        side(attacker) +
        ' has ' +
        mate +
        '. Check whether your move prevents that mate or forces a reply.'
    : ''
}
export function whyLine(moves: Move[], level: Level) {
  const [m, reply, next] = moves
  const notes = explain(m, level)
  if (!reply) return notes.why
  if (m.captured && reply.to === m.to && reply.captured) {
    return (
      notes.ideas[0] +
      ' After ' +
      reply.san +
      ', ' +
      side(reply.color) +
      ' takes back on ' +
      reply.to +
      '. ' +
      (next ? 'Look at ' + next.san + ' before deciding whether the exchange helps.' : '')
    )
  }
  if (m.captured && m.piece === 'p' && next) {
    const after = new Chess(reply.after)
    const hit = after.attackers(m.to, reply.color)
    if (hit.length)
      return (
        notes.ideas[0] +
        ' After ' +
        reply.san +
        ', the pawn is under attack from ' +
        list(hit) +
        '. See how ' +
        next.san +
        ' handles that pressure.'
      )
  }
  if (m.san.includes('+') && next?.captured && next.color === m.color) {
    return (
      notes.ideas[0] +
      ' The check sets up ' +
      next.san +
      ' in the line where ' +
      side(reply.color) +
      ' plays ' +
      reply.san +
      '.'
    )
  }
  return notes.why
}
