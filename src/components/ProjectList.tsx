import { useEffect, useRef, useState, type RefObject } from 'react'
import { stepLabel, TRACK_LABEL, TYPE_LABEL } from '../model/labels.ts'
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
  /** 휴대전화의 중간 시트. 좁혀 본 목록에서는 검색·필터를 접어 둔다 */
  tight: boolean
  /** 낮은 시트 */
  folded: boolean
  /** 제도 화면의 단추로 막 넘어왔다. 그 단추는 사라졌으므로 건수 줄이 초점을 받는다. */
  landingRef: RefObject<boolean>
  /** 화면 높이가 낮다 */
  compact: boolean
  onFilters(change: Partial<Value>): void
  onSort(sort: Sort): void
  onSelect(id: string): void
  onClearDong(): void
  onClearLens(): void
  onReset(): void
  onOpenFilter(): void
}

const lensTitle = (lens: Lens, policies: Policy[]) =>
  'policyId' in lens ? `${policies.find((p) => p.id === lens.policyId)?.name} 관련 사업` : `${TYPE_LABEL[lens.type]}${lens.track ? `(${TRACK_LABEL[lens.track]})` : ''} · 지금 ${stepLabel(lens.step, lens.type)} 단계`

export function ProjectList(props: ListProps) {
  const { projects, total, filters, sort, dong, returnTo } = props
  const list = useRef<HTMLUListElement>(null)
  const count = useRef<HTMLParagraphElement>(null)
  const { landingRef } = props
  // 좁혀 보기가 바뀌면 안내와 첫 카드가 보이게 맨 위로 올린다.
  useEffect(() => {
    const body = list.current?.closest('.panel__body')
    if (body) body.scrollTop = 0
    if (landingRef.current) {
      landingRef.current = false
      count.current?.focus({ preventScroll: true })
    }
  }, [dong, filters.lens, landingRef])
  useEffect(() => {
    if (returnTo && (document.activeElement === document.body || !document.activeElement)) list.current?.querySelector<HTMLElement>(`[data-id="${returnTo}"]`)?.focus()
  }, [returnTo])

  /** 누른 단추가 사라지는 일은 건수 줄로 초점을 먼저 옮기고 한다. */
  const leave = (act: () => void) => () => {
    count.current?.focus()
    act()
  }
  // 중간 시트에서 좁혀 볼 때는 첫 카드가 보이도록 검색·필터를 단추 뒤에 접어 둔다.
  const foldable = props.tight && Boolean(dong || filters.lens)
  const [opened, setOpened] = useState<string>()
  const viewKey = JSON.stringify([dong, filters.lens])
  const showFind = !foldable || opened === viewKey
  const applied = filters.types.length + filters.phases.length + filters.gus.length
    + Number(Boolean(filters.query.trim())) + Number(filters.differs) + Number(!filters.includeCompleted)
  const find = [
    <input key="search" type="search" className="search" aria-label="사업 이름, 동, 구, 주소로 찾기" placeholder="사업 이름, 동, 구" autoComplete="off" value={filters.query} onChange={(e) => props.onFilters({ query: e.target.value })} />,
    <Filters key="filters" value={filters} closeOnPick={props.compact} folded={props.folded} onChange={props.onFilters} onOpen={props.onOpenFilter} />,
  ]
  const result = [
    <div key="bar" className="list__bar">
      <p ref={count} className="list__count" tabIndex={-1} aria-live="polite">{countText(projects.length, total)}</p>
      {foldable && (
        <button type="button" className={applied ? 'button list__find list__find--on' : 'button list__find'} aria-expanded={showFind} onClick={() => setOpened(showFind ? undefined : viewKey)}>
          검색·필터{applied > 0 && ` ${applied}`}
        </button>
      )}
      <select className="select" aria-label="정렬" value={sort} onChange={(e) => props.onSort(e.target.value as Sort)}>
        <option value="recent">최근 일 순</option>
        <option value="name">이름순</option>
      </select>
    </div>,
    projects.length === 0 && (
      <div key="empty" className="notice">
        <p>{filters.query.trim() ? `「${filters.query.trim()}」에 맞는 사업이 없습니다.` : '고른 조건에 맞는 사업이 없습니다.'}</p>
        <button type="button" className="button" onClick={leave(props.onReset)}>모두 지우기</button>
      </div>
    ),
    <ul key="cards" ref={list} className="cards">
      {projects.map((p) => <li key={p.id}><ProjectCard project={p} seen={p.id === returnTo} onSelect={props.onSelect} /></li>)}
    </ul>,
  ]

  return (
    <div className="list">
      {dong && (
        <div key="dong" className="notice notice--view">
          <p>이 사업들은 {dong} 안 어디인지 자료가 없어 동 이름 옆에 모아 두었습니다.</p>
          <button type="button" className="button" onClick={leave(props.onClearDong)}>전체 보기</button>
        </div>
      )}
      {filters.lens && (
        <div key="lens" className="notice notice--view">
          <p>{lensTitle(filters.lens, props.policies)}</p>
          <button type="button" className="button" onClick={leave(props.onClearLens)}>전체 보기</button>
        </div>
      )}
      {/* 접을 수 있을 때는 펼침 단추가 있는 건수 줄 바로 아래에 연다. */}
      {foldable ? [result[0], ...(showFind ? find : []), ...result.slice(1)] : [...find, ...result]}
    </div>
  )
}
