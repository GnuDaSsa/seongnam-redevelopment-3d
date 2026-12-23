import { PHASE_LABEL, TYPE_LABEL } from '../model/labels.ts'
import type { Phase, Project } from '../model/types.ts'

export function PhaseChip({ phase }: { phase: Phase | null }) {
  const key = phase ?? 'unknown'
  return <span className={`phase-chip phase-chip--${key}`}>{PHASE_LABEL[key]}</span>
}

export const placeText = (p: Project) => `${TYPE_LABEL[p.type]} · ${p.location.gu} ${p.location.dong}`

export function ProjectCard({ project, onSelect }: { project: Project; onSelect(id: string): void }) {
  const phase = project.stage.phase ?? 'unknown'
  return (
    <button type="button" className="card" data-id={project.id} onClick={() => onSelect(project.id)}>
      <span className="card__name">{project.name}</span>
      <span className="card__place">{placeText(project)}</span>
      <span className="card__phase"><span className={`dot dot--${phase}`} aria-hidden />{PHASE_LABEL[phase]}</span>
      {project.location.grade === 'dong' && <span className="card__note">동까지만 알려진 사업</span>}
    </button>
  )
}
