import { useState } from 'react'
import { stepPlain, type Texts } from '../data/load.ts'
import { stepLabel, TRACK_LABEL, TYPE_LABEL } from '../model/labels.ts'
import { stepsFor } from '../model/stage.ts'
import type { Project, ProjectType, StepId, Track } from '../model/types.ts'

const PUBLIC_ONLY: ProjectType[] = ['urban-complex', 'residential-environment', 'management-area']
/** 시행 방식을 고를 수 있는 유형과 처음에 보이는 방식 */
const FIRST_TRACK: Partial<Record<ProjectType, Track>> = { redevelopment: 'association', 'special-zone': 'public' }

export function ProcedureGuide({ type, texts, projects, onType, onShow }: {
  type: ProjectType
  texts: Texts
  projects: Project[]
  onType(type: ProjectType): void
  onShow(type: ProjectType, step: StepId): void
}) {
  const [picked, setPicked] = useState<{ type: ProjectType; track: Track }>()
  const first = FIRST_TRACK[type]
  const track: Track = PUBLIC_ONLY.includes(type) ? 'public' : !first ? 'association' : picked?.type === type ? picked.track : first
  return (
    <section aria-labelledby="procedure-title">
      <h3 id="procedure-title">유형별 절차</h3>
      <ul className="chips">
        {(Object.keys(TYPE_LABEL) as ProjectType[]).map((t) => (
          <li key={t}><button type="button" className="chip" aria-pressed={t === type} onClick={() => { setPicked(undefined); onType(t) }}>{TYPE_LABEL[t]}</button></li>
        ))}
      </ul>
      <p>{texts.types[type].intro}</p>
      {first && (
        <fieldset className="filters__options">
          <legend className="sr-only">시행 방식</legend>
          {(['association', 'public'] as const).map((t) => <button key={t} type="button" className="chip" aria-pressed={t === track} onClick={() => setPicked({ type, track: t })}>{TRACK_LABEL[t]}</button>)}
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
                <p>{stepPlain(texts, step, type)}</p>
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
