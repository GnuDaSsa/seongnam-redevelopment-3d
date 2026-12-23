import { useEffect, useRef } from 'react'
import { stepLabel, TYPE_LABEL } from '../model/labels.ts'
import type { Policy, Project } from '../model/types.ts'
import { countText, type Filters as Value, type Lens, type Sort } from '../state/filters.ts'
import { Filters } from './Filters.tsx'
import { ProjectCard } from './ProjectCard.tsx'

export interface ListProps {
  projects: Project[]
  total: number
  filters: Value
  sort: Sort
  dong: string | null
  policies: Policy[]
  /** 상세에서 돌아왔을 때 초점을 돌려줄 사업 */
  returnTo: string | null
  onFilters(change: Partial<Value>): void
  onSort(sort: Sort): void
  onSelect(id: string): void
  onClearDong(): void
  onClearLens(): void
  onOpenFilter(): void
}

const lensTitle = (lens: Lens, policies: Policy[]) =>
  'policyId' in lens ? `${policies.find((p) => p.id === lens.policyId)?.name} 관련 사업` : `${TYPE_LABEL[lens.type]} · 지금 ${stepLabel(lens.step, lens.type)} 단계`

export function ProjectList(props: ListProps) {
  const { projects, total, filters, sort, dong, returnTo } = props
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (returnTo && (document.activeElement === document.body || !document.activeElement)) list.current?.querySelector<HTMLElement>(`[data-id="${returnTo}"]`)?.focus()
  }, [returnTo])

  return (
    <div className="list">
      {dong && (
        <div className="notice">
          <p>이 사업들은 {dong} 안 어디인지 자료가 없어 동 이름 옆에 모아 두었습니다.</p>
          <button type="button" className="button" onClick={props.onClearDong}>전체 보기</button>
        </div>
      )}
      {filters.lens && (
        <div className="notice">
          <p>{lensTitle(filters.lens, props.policies)}</p>
          <button type="button" className="button" onClick={props.onClearLens}>전체 보기</button>
        </div>
      )}
      <input type="search" className="search" aria-label="사업 이름이나 동 이름 찾기" placeholder="사업 이름, 동 이름" autoComplete="off" value={filters.query} onChange={(e) => props.onFilters({ query: e.target.value })} />
      <Filters value={filters} onChange={props.onFilters} onOpen={props.onOpenFilter} />
      <div className="list__bar">
        <p className="list__count" aria-live="polite">{countText(projects.length, total)}</p>
        <select className="select" aria-label="정렬" value={sort} onChange={(e) => props.onSort(e.target.value as Sort)}>
          <option value="recent">최근 일 순</option>
          <option value="name">이름순</option>
        </select>
      </div>
      {projects.length === 0 && <p className="list__empty">맞는 사업이 없습니다. 고른 조건을 줄여 보세요.</p>}
      <ul ref={list} className="cards">
        {projects.map((p) => <li key={p.id}><ProjectCard project={p} onSelect={props.onSelect} /></li>)}
      </ul>
    </div>
  )
}
