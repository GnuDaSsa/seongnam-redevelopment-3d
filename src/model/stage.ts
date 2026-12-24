// 현재 단계 판정. docs/DATA_MODEL.md 4절·6절.
import { eventDay } from './classify.ts'
import { PHASE_LABEL } from './labels.ts'
import type { Conflict, DiagnosisResult, EventKind, Phase, Project, ProjectEvent, ProjectType, StageState, StepId, Track } from './types.ts'

export const PHASE_OF_STEP: Record<StepId, Phase> = {
  plan: 'plan', diagnosis: 'plan',
  zone: 'zone',
  committee: 'body', association: 'body', developer: 'body', council: 'body', review: 'body',
  'project-plan': 'approval', 'management-plan': 'approval',
  relocation: 'works', construction: 'works',
  completion: 'done', transfer: 'done',
}

export const PHASES: readonly Phase[] = ['plan', 'zone', 'body', 'approval', 'works', 'done']

const ALWAYS_PUBLIC: ReadonlySet<ProjectType> = new Set<ProjectType>(['urban-complex', 'residential-environment', 'management-area'])

/** 지정 취소 뒤에 다시 지정한 일이 없으면 앞의 지정은 근거가 아니다. 타임라인의 사건 목록에는 그대로 남는다. */
function withoutRevoked(events: readonly ProjectEvent[]): readonly ProjectEvent[] {
  const until = events.filter((e) => e.kind === 'designation-cancelled' && !e.planned).map(eventDay).sort().at(-1)
  return until === undefined ? events : events.filter((e) => e.kind !== 'developer-designated' || eventDay(e) > until)
}

/** 방식 고르기(DATA_MODEL 4절). publicDeveloper: 원천의 시행자 글이 LH·주택공사·市 */
export function trackOf(type: ProjectType, all: readonly ProjectEvent[], publicDeveloper: boolean): Track {
  // 예정은 아직 일어난 일이 아니다. 기준일 뒤의 사건은 부르는 쪽에서 거른다.
  const events = withoutRevoked(all.filter((e) => !e.planned))
  if (ALWAYS_PUBLIC.has(type) || publicDeveloper || events.some((e) => e.kind === 'developer-designated')) return 'public'
  if (type !== 'redevelopment' && type !== 'special-zone') return 'association'
  return events.some((e) => e.kind === 'promotion-committee-approved' || e.kind === 'association-established') ? 'association' : 'undecided'
}

const AFTER_APPROVAL: StepId[] = ['relocation', 'construction', 'completion', 'transfer']

export function stepsFor(type: ProjectType, track: Track): StepId[] {
  switch (type) {
    case 'redevelopment':
      if (track === 'undecided') return ['plan', 'zone']
      return track === 'public'
        ? ['plan', 'zone', 'developer', 'project-plan', 'management-plan', ...AFTER_APPROVAL]
        : ['plan', 'zone', 'committee', 'association', 'project-plan', 'management-plan', ...AFTER_APPROVAL]
    case 'reconstruction':
      return track === 'public'
        ? ['plan', 'diagnosis', 'zone', 'developer', 'project-plan', 'management-plan', ...AFTER_APPROVAL]
        : ['plan', 'diagnosis', 'zone', 'committee', 'association', 'project-plan', 'management-plan', ...AFTER_APPROVAL]
    case 'street-housing':
    case 'small-scale':
      return [track === 'public' ? 'developer' : 'association', 'review', 'project-plan', ...AFTER_APPROVAL]
    case 'management-area':
      return ['plan', 'zone']
    case 'residential-environment':
      return ['plan', 'zone', 'project-plan', 'construction', 'completion']
    case 'special-zone':
      if (track === 'undecided') return ['plan', 'zone']
      return ['plan', 'zone', track === 'public' ? 'developer' : 'association', 'project-plan', 'management-plan', ...AFTER_APPROVAL]
    case 'urban-complex':
      return ['plan', 'zone', 'council', 'project-plan', 'construction', 'completion']
    case 'remodeling':
      return ['association', 'project-plan', 'construction', 'completion']
  }
}

const STEP_OF_KIND: Partial<Record<EventKind, StepId>> = {
  'basic-plan': 'plan', 'candidate-selected': 'plan', 'rights-base-date': 'plan',
  'public-review': 'plan', 'lead-district-selected': 'plan', 'lead-district-designated': 'plan',
  'preliminary-survey': 'plan', 'diagnosis-requested': 'plan', 'diagnosis-started': 'plan',
  'zone-designated': 'zone', 'area-plan-approved': 'zone',
  'promotion-committee-approved': 'committee',
  'association-established': 'association',
  'developer-designated': 'developer',
  'residents-council-approved': 'council',
  'project-plan-approved': 'project-plan',
  'management-plan-approved': 'management-plan',
  'relocation-started': 'relocation', 'relocation-completed': 'relocation', 'demolition-permitted': 'relocation',
  'demolition-started': 'relocation', 'demolition-completed': 'relocation', 'demolition-reported': 'relocation',
  'construction-started': 'construction',
  'completion-approved': 'completion',
  'transfer-notice': 'transfer',
}

/** 사건이 가는 칸. 칸이 없으면 null(타임라인에만 보인다). */
export function stepOf(event: ProjectEvent, type: ProjectType): StepId | null {
  const small = type === 'street-housing' || type === 'small-scale'
  if (event.kind === 'committee-review') return small ? 'review' : 'plan'
  if (event.kind === 'safety-diagnosis') return event.result === 'rebuild' || event.result === 'conditional-rebuild' ? 'diagnosis' : null
  if (event.kind === 'management-plan-approved' && small) return 'project-plan'
  return STEP_OF_KIND[event.kind] ?? null
}

const APPROVED: ReadonlySet<StepId> = new Set<StepId>(['project-plan', 'management-plan', ...AFTER_APPROVAL])

/** 방식을 모르면 인가 뒤의 칸이 없어 그 사건이 조용히 빠진다. 그런 자료는 받지 않는다. */
export function assertTrackKnown(id: string, type: ProjectType, track: Track, events: readonly ProjectEvent[]) {
  if (track !== 'undecided') return
  if (events.some((e) => !e.planned && APPROVED.has(stepOf(e, type) as StepId))) throw new Error(`방식을 모르는데 인가 뒤 사건이 있습니다: ${id}`)
}

const reached = (event: ProjectEvent, asOf: string) => {
  const day = eventDay(event)
  return !event.planned && day !== '' && day <= asOf.slice(0, day.length)
}

export function stageOf(type: ProjectType, events: readonly ProjectEvent[], asOf: string, publicDeveloper = false): StageState {
  const past = events.filter((e) => reached(e, asOf)).sort((a, b) => eventDay(a).localeCompare(eventDay(b)))
  const track = trackOf(type, past, publicDeveloper)
  const order = stepsFor(type, track)

  const byStep = new Map<StepId, ProjectEvent[]>()
  const changes = new Map<StepId, number>()
  for (const event of withoutRevoked(past)) {
    const step = stepOf(event, type)
    if (!step || !order.includes(step)) continue
    if (event.change) changes.set(step, (changes.get(step) ?? 0) + 1)
    // 기본계획은 변경 고시도 「반영」의 근거다.
    if (!event.change || event.kind === 'basic-plan') byStep.set(step, [...(byStep.get(step) ?? []), event])
  }
  const at = order.reduce((last, id, i) => (byStep.has(id) ? i : last), -1)
  const step = at < 0 ? null : order[at]

  // 멈춤 뒤에 다시 지정한 일이 없을 때만 halted
  // 시행자 지정 취소는 사업이 멈췄다는 뜻이 아니다. 구역 해제만 멈춤이다.
  const stop = past.map((e) => e.kind === 'zone-cancelled').lastIndexOf(true)
  // 다시 지정해야 풀린다. 변경 고시와 시행자 지정은 해제를 되돌리지 않는다.
  const halted = stop >= 0 && !past.slice(stop + 1).some((e) => (e.kind === 'zone-designated' || e.kind === 'area-plan-approved') && !e.change)

  const diagnosis = [...past].reverse().find((e) => (e.kind === 'preliminary-survey' || e.kind === 'safety-diagnosis') && e.result)?.result as DiagnosisResult | undefined

  return {
    track,
    step,
    phase: step ? PHASE_OF_STEP[step] : null,
    status: halted ? 'halted' : step === 'completion' || step === 'transfer' ? 'completed' : events.length === 0 ? 'unknown' : 'active',
    latest: past.at(-1) ?? null,
    ...(diagnosis ? { diagnosis } : {}),
    steps: order.map((id, i) => {
      const found = byStep.get(id)
      const state = at < 0 ? 'no-record' : i === at ? 'current' : i > at ? 'next' : found ? 'done' : 'no-record'
      // 「기본계획 반영」의 날짜는 다른 준비 절차보다 기본계획 고시를 먼저 쓴다.
      const date = (found?.find((e) => e.kind === 'basic-plan' && e.date) ?? found?.find((e) => e.date))?.date
      return { id, state, ...(date ? { date } : {}), changes: changes.get(id) ?? 0 }
    }),
  }
}

/** 시청보다 다른 자료의 단계가 앞설 때 화면에 적을 값. 내부 부호 대신 우리말 이름을 쓴다. */
export function stageConflict(phase: Phase, asOf: string, ahead: Conflict['values']): Conflict {
  return { field: 'stage', values: [{ source: 'C', asOf, text: PHASE_LABEL[phase] }, ...ahead], shown: 'C' }
}

/** 칸에 이름이나 날짜로 나오지 않는 일. 한 칸에 일이 여럿이면 칸은 하나만 보여 주므로 나머지는 여기로 온다. */
export function offLine({ type, events, stage }: Pick<Project, 'type' | 'events' | 'stage'>): ProjectEvent[] {
  const shown = new Set<ProjectEvent>()
  for (const step of stage.steps) {
    const own = events.filter((e) => stepOf(e, type) === step.id && !e.planned)
    for (const e of own) if (e.change) shown.add(e)
    const first = own.filter((e) => !e.change)
    const main = step.state === 'current' ? first.at(-1)
      : step.state === 'done' ? step.date ? first.find((e) => e.kind === 'basic-plan' && e.date?.value === step.date?.value) ?? first.find((e) => e.date?.value === step.date?.value) : first.at(-1)
        : undefined
    if (main) shown.add(main)
  }
  return events.filter((e) => !shown.has(e))
}
