import { useMemo } from 'react'
import type { Move } from 'chess.js'
import { Crosshair, Scale } from 'lucide-react'
import type { Analysis } from './engine'
import { grandmaster } from './grandmaster'
import { compareReason } from './coach'
export function GrandmasterPanel({
  a,
  preview,
}: {
  a: Analysis
  preview: (moves: Move[], step: number) => void
}) {
  const report = useMemo(() => grandmaster(a), [a])
  const l = a.lines[0]
  return (
    <>
      <section className="gmSection">
        <h3 className="row">
          <Scale />
          Candidate comparison
        </h3>
        <div className="gmCandidates">
          {report.considered.map((v, i) => (
            <button
              key={v.move}
              className="gmCandidate"
              title={'Explore ' + v.move}
              onClick={() => preview(a.lines[i].moves, 1)}
            >
              <span>
                <b>{v.move}</b> {v.reply} {v.follow}
              </span>
              <span>{v.label}</span>
              <strong>{v.score}</strong>
            </button>
          ))}
        </div>
        <p>{compareReason(a)}</p>
        <small>
          Scores favor White when positive. Gaps are measured for {report.who} in centipawns.
        </small>
      </section>
      <section className="gmSection">
        <h3 className="row">
          <Crosshair />
          Calculation check
        </h3>
        <p>{report.forcing}</p>
        {report.detail.slice(0, 3).map((d) => (
          <p key={d}>{d}</p>
        ))}
        {report.replyCount > 0 && (
          <button className="gmEndpoint" onClick={() => preview(l.moves, report.horizon)}>
            {report.balance} <b>Inspect position</b>
          </button>
        )}
        <small>
          {l.moves[0].lan} · {a.full ? 'Full' : 'Lite'} · Depth {l.depth} · {(a.ms / 1000).toFixed(1)} s
          elapsed
        </small>
      </section>
    </>
  )
}
