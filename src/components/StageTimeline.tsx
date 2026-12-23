import { stepPlain, type Texts } from '../data/load.ts'
import { DIAGNOSIS_LABEL, eventName, eventWhen, formatDate } from '../format.ts'
import { stepLabel } from '../model/labels.ts'
import { stepOf } from '../model/stage.ts'
import type { Project, ProjectEvent } from '../model/types.ts'

const EventLines = ({ events }: { events: ProjectEvent[] }) => (
  <ul className="events">
    {events.map((e, i) => <li key={i}><span className="events__when">{eventWhen(e)}</span> {eventName(e)}</li>)}
  </ul>
)

const STATE_NAME = { done: '지남', current: '지금', next: '남음', 'no-record': '날짜 자료 없음' }

export function StageTimeline({ project, texts }: { project: Project; texts: Texts }) {
  const { type, events, stage } = project
  if (!events.length) return <p className="notice">단계 자료가 없습니다. 성남시 페이지의 추진 현황이 비어 있습니다.</p>
  const onLine = new Set(stage.steps.map((s) => s.id))
  const others = events.filter((e) => { const step = stepOf(e, type); return !step || !onLine.has(step) || e.planned })
  const phase = stage.phase ?? 'unknown'

  return (
    <>
      <ol className={`timeline timeline--${phase}`}>
        {stage.steps.map((step) => {
          const own = events.filter((e) => stepOf(e, type) === step.id && !e.planned)
          const changes = own.filter((e) => e.change)
          const last = own.filter((e) => !e.change).at(-1)
          return (
            <li key={step.id} className={`timeline__step timeline__step--${step.state}`} aria-current={step.state === 'current' ? 'step' : undefined}>
              <span className="timeline__mark" aria-hidden />
              <div className="timeline__body">
                <p className="timeline__head">
                  <span className="timeline__name">{stepLabel(step.id, type)}</span>
                  {step.state === 'current' ? <span className="timeline__now">지금</span> : <span className="sr-only">{STATE_NAME[step.state]}</span>}
                </p>
                {step.state === 'done' && <p className="timeline__date">{step.date ? formatDate(step.date) : last ? eventWhen(last) : ''}{step.id === 'diagnosis' && stage.diagnosis ? ` · ${DIAGNOSIS_LABEL[stage.diagnosis]}` : ''}</p>}
                {step.state === 'current' && last && <p className="timeline__date">{eventWhen(last)} {eventName(last)}</p>}
                {step.state === 'no-record' && <p className="timeline__date">날짜 자료 없음</p>}
                {changes.length > 0 && (
                  <details className="fold">
                    <summary>변경 {changes.length}회</summary>
                    <EventLines events={changes} />
                  </details>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {stage.track === 'undecided' && <p className="notice timeline__open">구역 지정 뒤의 절차는 조합이 맡는지, 사업시행자를 지정하는지에 따라 달라집니다. 이 사업은 어느 쪽인지 자료에 아직 없어 여기까지만 적었습니다.</p>}
      <details className="fold fold--block timeline__glossary">
        <summary>단계 이름 풀이</summary>
        <dl className="facts">
          {stage.steps.map((step) => (
            <div key={step.id}>
              <dt>{stepLabel(step.id, type)}</dt>
              <dd>{stepPlain(texts, step.id, type)}</dd>
            </div>
          ))}
        </dl>
      </details>
      {others.length > 0 && (
        <details className="fold fold--block">
          <summary>그 밖의 일 {others.length}건</summary>
          <EventLines events={others} />
        </details>
      )}
    </>
  )
}
