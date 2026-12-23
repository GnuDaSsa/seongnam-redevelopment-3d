import { eventName, formatDay } from '../format.ts'
import { eventDay } from '../model/classify.ts'
import { PHASE_LABEL, TYPE_LABEL } from '../model/labels.ts'
import type { Phase, Project } from '../model/types.ts'

export function PhaseChip({ phase }: { phase: Phase | null }) {
  const key = phase ?? 'unknown'
  return <span className={`phase-chip phase-chip--${key}`}>{PHASE_LABEL[key]}</span>
}

export const placeText = (p: Project) => `${TYPE_LABEL[p.type]} · ${p.location.gu} ${p.location.dong}`

/** 「2026년 3월 사업시행자 지정」 */
function recentText({ stage: { latest } }: Project): string {
  if (!latest) return ''
  const day = eventDay(latest)
  const when = day ? formatDay(day.slice(0, 7)) : ''
  return latest.date ? `${when} ${eventName(latest)}` : `${when}에 알려짐 · ${eventName(latest)}`
}

export function ProjectCard({ project, seen, onSelect }: { project: Project; seen?: boolean; onSelect(id: string): void }) {
  const phase = project.stage.phase ?? 'unknown'
  const recent = recentText(project)
  return (
    <button type="button" className={seen ? 'card card--seen' : 'card'} aria-current={seen || undefined} data-id={project.id} onClick={() => onSelect(project.id)}>
      <span className="card__name">{project.name}</span>
      <span className="card__place">{placeText(project)}</span>
      <span className="card__phase"><span className={`dot dot--${phase}`} aria-hidden />{PHASE_LABEL[phase]}</span>
      {recent && <span className="card__recent">{recent}</span>}
      {project.conflicts.length > 0 && <span className="card__differ">자료마다 다른 값 있음</span>}
      {project.location.grade === 'dong' && <span className="card__note">동까지만 알려진 사업</span>}
    </button>
  )
}
