// 보던 화면을 주소의 # 뒤에 싣고 다시 읽는다. 고른 사업·동·탭·걸러 보기만 담는다.
// 검색어는 싣지 않는다. 방문 기록과 공유 주소에 남기 때문이다(docs/POLICY.md 4.4).
import { PHASE_LABEL, TYPE_LABEL } from '../model/labels.ts'
import { stepsFor } from '../model/stage.ts'
import type { ProjectType, StepId, Track } from '../model/types.ts'
import { NO_FILTERS, type Gu, type Lens, type PhaseKey } from './filters.ts'
import { INITIAL_UI, type Ui } from './ui.ts'

export type Shared = Pick<Ui, 'tab' | 'filters' | 'sort' | 'selectedId' | 'dong' | 'policyId' | 'procedure' | 'track'>

const GUS: Gu[] = ['수정구', '중원구', '분당구']

export function toHash(ui: Shared): string {
  const { filters: f } = ui
  const q = new URLSearchParams()
  if (ui.tab === 'policies') q.set('tab', 'policies')
  if (ui.selectedId) q.set('p', ui.selectedId)
  if (ui.dong) q.set('dong', ui.dong)
  if (f.types.length) q.set('type', f.types.join(','))
  if (f.phases.length) q.set('phase', f.phases.join(','))
  if (f.gus.length) q.set('gu', f.gus.join(','))
  if (!f.includeCompleted) q.set('done', '0')
  if (f.differs) q.set('diff', '1')
  if (f.lens) q.set('lens', 'policyId' in f.lens ? f.lens.policyId : [f.lens.type, f.lens.step, f.lens.track].filter(Boolean).join(':'))
  if (ui.sort !== INITIAL_UI.sort) q.set('sort', ui.sort)
  if (ui.policyId) q.set('card', ui.policyId)
  if (ui.procedure !== INITIAL_UI.procedure) q.set('proc', ui.procedure)
  if (ui.track) q.set('track', ui.track)
  const text = q.toString()
  return text && `#${text}`
}

const isType = (t: string): t is ProjectType => Object.hasOwn(TYPE_LABEL, t)

const readTrack = (text: string | null | undefined): Track | null => (text === 'association' || text === 'public' ? text : null)

function readLens(text: string | null): Lens | null {
  if (!text) return null
  const [type, step, trackText] = text.split(':')
  if (step === undefined) return { policyId: text }
  const known = isType(type) && (['association', 'public'] as const).some((track) => stepsFor(type, track).includes(step as StepId))
  const track = readTrack(trackText)
  return known ? { type: type as ProjectType, step: step as StepId, ...(track && { track }) } : null
}

/** 모르는 값은 조용히 버린다. 사업·동·제도 id 가 실제로 있는지는 자료를 읽은 뒤에 본다. */
export function fromHash(hash: string): Shared {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const list = <T extends string>(name: string, ok: (v: string) => boolean) => (q.get(name)?.split(',').filter(ok) ?? []) as T[]
  const proc = q.get('proc') ?? ''
  return {
    tab: q.get('tab') === 'policies' ? 'policies' : 'projects',
    selectedId: q.get('p'),
    dong: q.get('dong'),
    policyId: q.get('card'),
    sort: q.get('sort') === 'name' ? 'name' : 'recent',
    procedure: isType(proc) ? proc : INITIAL_UI.procedure,
    track: readTrack(q.get('track')),
    filters: {
      ...NO_FILTERS,
      types: list<ProjectType>('type', isType),
      phases: list<PhaseKey>('phase', (v) => Object.hasOwn(PHASE_LABEL, v)),
      gus: list<Gu>('gu', (v) => (GUS as string[]).includes(v)),
      includeCompleted: q.get('done') !== '0',
      differs: q.get('diff') === '1',
      lens: readLens(q.get('lens')),
    },
  }
}

/** 뒤로 가기 한 걸음이 되는 화면의 구별값. 검색어·필터는 걸음으로 치지 않는다. */
export const level = (ui: Shared) => [ui.tab, ui.selectedId, ui.dong, JSON.stringify(ui.filters.lens)].join('|')
