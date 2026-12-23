// 목록·지도에 함께 쓰는 걸러 보기. 순수 함수만 둔다.
import { eventDay } from '../model/classify.ts'
import type { Phase, PolicyLink, Project, ProjectLocation, ProjectType, StepId, Track } from '../model/types.ts'

export type PhaseKey = Phase | 'unknown'
export type Gu = ProjectLocation['gu']
export type Sort = 'recent' | 'name'
/** 제도 화면에서 넘어온 걸러 보기 */
export type Lens = { policyId: string } | { type: ProjectType; step: StepId; track?: Track }

export interface Filters {
  query: string
  types: ProjectType[]
  phases: PhaseKey[]
  gus: Gu[]
  includeCompleted: boolean
  /** 자료마다 값이 다른 사업만 */
  differs: boolean
  lens: Lens | null
}

export const NO_FILTERS: Filters = { query: '', types: [], phases: [], gus: [], includeCompleted: true, differs: false, lens: null }

const squash = (text: string) => text.replace(/\s/g, '').toLowerCase()

export function filterProjects(projects: readonly Project[], f: Filters, links: readonly PolicyLink[]): Project[] {
  const query = squash(f.query)
  const lens = f.lens
  const linked = lens && 'policyId' in lens ? new Set(links.filter((l) => l.policyId === lens.policyId).map((l) => l.projectId)) : null
  return projects.filter((p) =>
    (!query || [p.name, p.officialName, p.location.gu, p.location.dong, p.location.adminDong ?? '', ...Object.values(p.location.address)].some((t) => squash(t).includes(query)))
    && (!f.types.length || f.types.includes(p.type))
    && (!f.phases.length || f.phases.includes(p.stage.phase ?? 'unknown'))
    && (!f.gus.length || f.gus.includes(p.location.gu))
    && (f.includeCompleted || p.stage.status !== 'completed')
    && (!linked || linked.has(p.id))
    && (!f.differs || p.conflicts.length > 0)
    && (!lens || !('type' in lens) || (p.type === lens.type && p.stage.step === lens.step && (!lens.track || p.stage.track === lens.track))),
  )
}

/** 동 표지를 눌렀을 때 목록만 좁힌다. */
export const inDong = (projects: readonly Project[], dong: string) =>
  projects.filter((p) => p.location.grade === 'dong' && p.location.dong === dong)

export function sortProjects(projects: readonly Project[], sort: Sort): Project[] {
  const byName = (a: Project, b: Project) => a.name.localeCompare(b.name, 'ko', { numeric: true })
  const day = (p: Project) => (p.stage.latest ? eventDay(p.stage.latest) : '')
  return [...projects].sort(sort === 'name' ? byName : (a, b) => day(b).localeCompare(day(a)) || byName(a, b))
}

/** 걸러 보는 조건이 하나라도 있는가(동 좁히기는 목록만의 일이라 뺀다) */
export const narrowed = (f: Filters) =>
  Boolean(f.query.trim() || f.types.length || f.phases.length || f.gus.length || f.lens || f.differs || !f.includeCompleted)

export const countText = (shown: number, total: number) => (shown === total ? `${total}곳` : `${total}곳 가운데 ${shown}곳`)

/** 기준일에서 3년이 넘도록 새 기록이 없는 진행 중 사업의 마지막 기록일. 아니면 null */
export function staleSince(p: Project, asOf: string): string | null {
  if (p.stage.status !== 'active' || !p.stage.latest) return null
  const day = eventDay(p.stage.latest)
  if (!day) return null
  const limit = `${Number(asOf.slice(0, 4)) - 3}${asOf.slice(4)}`
  return day < limit.slice(0, day.length) ? day : null
}
