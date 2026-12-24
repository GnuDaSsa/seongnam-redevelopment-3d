import { stepPlain, type Texts } from '../data/load.ts'
import { stepLabel, TRACK_LABEL, TYPE_LABEL } from '../model/labels.ts'
import { stepsFor } from '../model/stage.ts'
import type { Project, ProjectType, StepId, Track } from '../model/types.ts'

const PUBLIC_ONLY: ProjectType[] = ['urban-complex', 'residential-environment', 'management-area']
/** 시행 방식을 고를 수 있는 유형이면 처음에 보이는 방식. 두 방식의 절차가 같으면 고를 것이 없다. */
const firstTrack = (type: ProjectType): Track | undefined =>
  PUBLIC_ONLY.includes(type) || stepsFor(type, 'association').join() === stepsFor(type, 'public').join() ? undefined : type === 'special-zone' ? 'public' : 'association'

export function ProcedureGuide({ type, picked, texts, projects, onType, onTrack, onShow }: {
  type: ProjectType
  picked: Track | null
  texts: Texts
  projects: Project[]
  onType(type: ProjectType): void
  onTrack(track: Track): void
  onShow(type: ProjectType, step: StepId, track?: Track): void
}) {
  const first = firstTrack(type)
  const track: Track = PUBLIC_ONLY.includes(type) ? 'public' : !first ? 'association' : picked ?? first
  return (
    <section aria-labelledby="procedure-title">
      <h3 id="procedure-title">유형별 절차</h3>
      <ul className="chips">
        {(Object.keys(TYPE_LABEL) as ProjectType[]).map((t) => (
          <li key={t}><button type="button" className="chip" aria-pressed={t === type} onClick={() => onType(t)}>{TYPE_LABEL[t]}</button></li>
        ))}
      </ul>
      <p>{texts.types[type].intro}</p>
      {first && (
        <fieldset className="filters__options procedure__track">
          <legend>시행 방식</legend>
          <p>조합 방식은 소유자들이 조합을 만들어 사업을 맡고, 공공·지정 시행은 지정된 공공기관이나 신탁회사 등이 맡습니다.</p>
          {(['association', 'public'] as const).map((t) => <button key={t} type="button" className="chip" aria-pressed={t === track} onClick={() => onTrack(t)}>{TRACK_LABEL[t]}</button>)}
        </fieldset>
      )}
      <ol className="procedure">
        {stepsFor(type, track).map((step, i) => {
          const here = projects.filter((p) => p.type === type && p.stage.step === step)
          // 방식을 고를 수 있는 유형은 고른 방식의 사업만 센다.
          const count = first ? here.filter((p) => p.stage.track === track).length : here.length
          const unknown = first ? here.filter((p) => p.stage.track === 'undecided').length : 0
          return (
            <li key={step}>
              <span className="procedure__no" aria-hidden>{i + 1}</span>
              <div>
                <p className="procedure__name">{stepLabel(step, type)}</p>
                <p>{stepPlain(texts, step, type)}</p>
                {count > 0
                  ? <button type="button" className="button" onClick={() => onShow(type, step, first ? track : undefined)}>지금 이 단계인 사업 {count}곳</button>
                  : <p className="sub">지금 이 단계인 사업 0곳</p>}
                {unknown > 0 && <p className="sub procedure__unknown">시행 방식 자료가 없는 {unknown}곳은 세지 않았습니다.</p>}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
