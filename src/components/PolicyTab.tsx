import { useEffect } from 'react'
import type { AppData } from '../data/load.ts'
import { koreanDates } from '../format.ts'
import type { ProjectType, StepId, Track } from '../model/types.ts'
import { PolicyCard } from './PolicyCard.tsx'
import { ProcedureGuide } from './ProcedureGuide.tsx'

export function PolicyTab({ data, type, track, focusId, onType, onTrack, onShowStep, onShowPolicy }: {
  data: AppData
  type: ProjectType
  track: Track | null
  focusId: string | null
  onType(type: ProjectType): void
  onTrack(track: Track): void
  onShowStep(type: ProjectType, step: StepId, track?: Track): void
  onShowPolicy(id: string): void
}) {
  useEffect(() => {
    if (!focusId) return
    const card = document.getElementById(`policy-${focusId}`)
    const body = card?.closest('.panel__body')
    if (card && body) body.scrollTop += card.getBoundingClientRect().top - body.getBoundingClientRect().top - 8
    card?.focus({ preventScroll: true })
  }, [focusId])
  const tables = data.policies.filter((p) => p.table)
  return (
    <div className="policies">
      <ProcedureGuide type={type} picked={track} texts={data.texts} projects={data.file.projects} onType={onType} onTrack={onTrack} onShow={onShowStep} />
      <section aria-labelledby="policy-title">
        <h3 id="policy-title">제도 {data.policies.length}가지</h3>
        {data.policies.map((policy) => (
          <PolicyCard key={policy.id} policy={policy} related={new Set(data.links.filter((l) => l.policyId === policy.id).map((l) => l.projectId)).size} onShow={onShowPolicy} />
        ))}
      </section>
      {tables.map(({ id, table }) => table && (
        <section key={id} aria-labelledby={`table-${id}`}>
          <h3 id={`table-${id}`}>노후·불량 건축물 기간</h3>
          <p className="warn">{table.warning}</p>
          <table className="age-table">
            <caption>{table.caption}</caption>
            <thead><tr>{table.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row[0]}>{row.map((cell, i) => (i === 0 ? <th key={i} scope="row">{koreanDates(cell)}</th> : <td key={i}>{cell}</td>))}</tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  )
}
