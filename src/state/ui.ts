import type { ProjectType, StepId, Track } from '../model/types.ts'
import { NO_FILTERS, type Filters, type Lens, type Sort } from './filters.ts'

export type Tab = 'projects' | 'policies'
export type SheetSize = 'low' | 'mid' | 'high'

export interface Ui {
  tab: Tab
  filters: Filters
  sort: Sort
  selectedId: string | null
  dong: string | null
  /** 제도 화면에서 보여 줄 카드 */
  policyId: string | null
  /** 유형별 절차에서 고른 유형 */
  procedure: ProjectType
  /** 유형별 절차에서 고른 시행 방식. null 이면 그 유형의 처음 방식 */
  track: Track | null
  sheet: SheetSize
}

export const INITIAL_UI: Ui = { tab: 'projects', filters: NO_FILTERS, sort: 'recent', selectedId: null, dong: null, policyId: null, procedure: 'redevelopment', track: null, sheet: 'mid' }

export type Action =
  | { do: 'tab'; tab: Tab }
  | { do: 'filters'; change: Partial<Filters> }
  | { do: 'sort'; sort: Sort }
  | { do: 'select'; id: string | null }
  | { do: 'dong'; dong: string | null }
  | { do: 'lens'; lens: Lens | null }
  | { do: 'policy'; id: string }
  | { do: 'procedure'; type: ProjectType; step?: StepId }
  | { do: 'track'; track: Track }
  | { do: 'sheet'; sheet: SheetSize }
  | { do: 'clear' }
  /** 주소에서 읽은 화면 */
  | { do: 'restore'; view: Partial<Ui> }

export function reduce(ui: Ui, action: Action): Ui {
  switch (action.do) {
    case 'tab': return { ...ui, tab: action.tab, policyId: null, sheet: ui.sheet === 'low' ? 'mid' : ui.sheet }
    case 'filters': return { ...ui, filters: { ...ui.filters, ...action.change } }
    case 'sort': return { ...ui, sort: action.sort }
    case 'select': return action.id ? { ...ui, tab: 'projects', selectedId: action.id, sheet: 'mid' } : { ...ui, selectedId: null }
    case 'dong': return { ...ui, tab: 'projects', selectedId: null, dong: action.dong, sheet: 'mid' }
    // 걸러 보기는 다른 필터를 비워, 제도 화면에서 본 건수와 목록이 같게 한다.
    case 'lens': return { ...ui, tab: 'projects', selectedId: null, dong: null, filters: { ...NO_FILTERS, lens: action.lens }, sheet: 'mid' }
    case 'policy': return { ...ui, tab: 'policies', policyId: action.id, sheet: 'high' }
    case 'procedure': return { ...ui, procedure: action.type, track: null }
    case 'track': return { ...ui, track: action.track }
    case 'sheet': return { ...ui, sheet: action.sheet }
    case 'clear': return { ...ui, selectedId: null, dong: null }
    case 'restore': {
      const next = { ...ui, ...action.view }
      return next.selectedId !== ui.selectedId ? { ...next, sheet: 'mid' } : next
    }
  }
}
