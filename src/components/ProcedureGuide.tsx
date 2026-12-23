import { useState } from 'react'
import type { Texts } from '../data/load.ts'
import { stepLabel, TRACK_LABEL, TYPE_LABEL } from '../model/labels.ts'
import { stepsFor } from '../model/stage.ts'
import type { Project, ProjectType, StepId, Track } from '../model/types.ts'

const PUBLIC_ONLY: ProjectType[] = ['special-zone', 'urban-complex', 'residential-environment', 'management-area']

export function ProcedureGuide({ type, texts, projects, onType, onShow }: {
  type: ProjectType
  texts: Texts
  projects: Project[]
  onType(type: ProjectType): void
  onShow(type: ProjectType, step: StepId): void
}) {
  const [picked, setTrack] = useState<Track>('association')
  const track: Track = PUBLIC_ONLY.includes(type) ? 'public' : type === 'redevelopment' ? picked : 'association'
  return (
    <section aria-labelledby="procedure-title">
      <h3 id="procedure-title">유형별 절차</h3>
      <ul className="chips">
        {(Object.keys(TYPE_LABEL) as ProjectType[]).map((t) => (
          <li key={t}><button type="button" className="chip" aria-pressed={t === type} onClick={() => onType(t)}>{TYPE_LABEL[t]}</button></li>
        ))}
      </ul>
      <p>{texts.types[type].intro}</p>
      {type === 'redevelopment' && (
        <fieldset className="filters__options">
          <legend className="sr-only">시행 방식</legend>
          {(['association', 'public'] as const).map((t) => <button key={t} type="button" className="chip" aria-pressed={t === track} onClick={() => setTrack(t)}>{TRACK_LABEL[t]}</button>)}
        </fieldset>
      )}
      <ol className="procedure">
        {stepsFor(type, track).map((step, i) => {
          const count = projects.filter((p) => p.type === type && p.stage.step === step).length
          return (
            <li key={step}>
              <span className="procedure__no" aria-hidden>{i + 1}</span>
              <div>
                <p className="procedure__name">{stepLabel(step, type)}</p>
                <p>{texts.steps[step].plain}</p>
                {count > 0
                  ? <button type="button" className="button" onClick={() => onShow(type, step)}>지금 이 단계인 사업 {count}곳</button>
                  : <p className="sub">지금 이 단계인 사업 0곳</p>}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
