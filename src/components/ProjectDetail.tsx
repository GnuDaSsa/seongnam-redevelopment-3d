import { ArrowLeft, ExternalLink } from 'lucide-react'
import { useRef } from 'react'
import { stepPlain, type Texts } from '../data/load.ts'
import { DIAGNOSIS_LABEL, eventName, eventWhen, formatArea, formatDay, formatNumber, SOURCE_NAME } from '../format.ts'
import { LOCATION_NOTE_LABEL, stepLabel } from '../model/labels.ts'
import { PHASES } from '../model/stage.ts'
import type { Conflict, Maybe, Policy, PolicyLink, Project, SourceId } from '../model/types.ts'
import { staleSince } from '../state/filters.ts'
import { PhaseChip, placeText } from './ProjectCard.tsx'
import { StageTimeline } from './StageTimeline.tsx'
import { useScreenFocus } from './useScreenFocus.ts'
import { ValueRow } from './ValueRow.tsx'

/** 위치를 어떻게 적을지(DESIGN 4.3, DATA_MODEL 8.7) */
function locationText(p: Project): string[] {
  const { grade, method, dong, address, note } = p.location
  const lines: string[] = []
  if (grade === 'outline') lines.push('지도의 점선은 OpenStreetMap의 단지 모양입니다. 법으로 정한 정비구역 경계가 아니며 도로·학교·상가가 빠져 있을 수 있습니다.')
  else if (grade === 'dong' || grade === 'none') lines.push(`${dong} 안에 있다는 것까지만 확인했습니다. 지도에 위치를 찍지 않았습니다.`)
  else if (method === 'lot') lines.push(`대표 지번(${address.lot}) 위치입니다. 구역의 중심이 아닙니다.`)
  else if (method === 'lot-near') lines.push(`근처 지번(${address.lot})으로 어림한 위치입니다. 구역의 중심이 아닙니다.`)
  else {
    const near = method === 'landmark' && address.landmark ? `${address.landmark} ${address.direction ?? ''}쪽` : address.road ?? address.lot ?? dong
    lines.push(`이 사업의 정확한 범위 자료가 없어 ${near} 근처에 표시했습니다.`)
  }
  if (note === 'composition-inferred') lines.push('단지 구성은 추정입니다.')
  else if (note === 'split-site') lines.push('떨어진 두 곳을 묶은 구역이고, 점은 그 가운데 한 곳입니다.')
  return lines
}

function addressText(p: Project) {
  const { lot, road, landmark, direction } = p.location.address
  return [lot && `${lot} 일원`, road, landmark && `${landmark} ${direction ?? ''}쪽`].filter(Boolean).join(' · ')
}

/** 시트를 덜 펼쳤을 때 위치가 얼마나 정확한지 한 줄 */
function shortPlace({ location: { grade, method } }: Project) {
  if (grade === 'outline') return '단지 모양으로 표시(법정 경계 아님)'
  if (grade !== 'point') return '동까지만 알려진 위치'
  if (method === 'lot') return '대표 지번 자리(구역 중심 아님)'
  if (method === 'lot-near') return '근처 지번으로 어림한 위치'
  return '이 근처에 표시한 위치'
}

/** null 은 「원천 이름 + 자료」. 원천이 늘면 여기서 타입 검사가 걸려 이름을 정하게 된다. */
const LINK_NAME: Record<SourceId, string | null> = {
  C: '성남시 사업 페이지', RM: '성남시 리모델링 지원 표', M: '국토부 통합 자료', G: '경기도 추진현황 자료', N2: '비전성남 기사', N3: '비전성남 기사',
  A: null, R: null, O: null, L: null, B: null, J: null,
}
const CONFLICT_NAME: Partial<Record<Conflict['field'], string>> = { stage: '단계', completion: '준공 여부', location: '위치' }

const Differs = ({ conflict }: { conflict: Conflict }) => (
  <p className="warn">{CONFLICT_NAME[conflict.field]}가 자료마다 다름: {conflict.values.map((v) => `${SOURCE_NAME[v.source]} ${v.text}`).join(' · ')}</p>
)

const households = (n: number) => `${formatNumber(n)}세대`

export interface DetailProps {
  project: Project
  asOf: string
  policies: Policy[]
  links: PolicyLink[]
  texts: Texts
  /** 휴대전화에서 시트가 다 펼쳐지지 않았을 때 */
  onMore?: () => void
  onBack(): void
  onPolicy(id: string): void
}

export function ProjectDetail({ project: p, asOf, policies, links, texts, onMore, onBack, onPolicy }: DetailProps) {
  const root = useRef<HTMLElement>(null)
  useScreenFocus(root, p.id)
  const { stage, units } = p
  const stale = staleSince(p, asOf)
  const at = stage.phase ? PHASES.indexOf(stage.phase) : -1
  const now = [...p.stage.steps].find((s) => s.state === 'current')
  const split = (['sale', 'rental'] as const).flatMap((key) => {
    const v: Maybe<number> = units[key]
    return v.state === 'known' ? [`${key === 'sale' ? '분양' : '임대'} ${households(v.value)}`] : []
  })
  const notes = p.location.note && !['composition-inferred', 'split-site'].includes(p.location.note) ? LOCATION_NOTE_LABEL[p.location.note] : null

  return (
    <article ref={root} className="detail">
      <div className="detail__bar">
        <button type="button" className="button" onClick={onBack}><ArrowLeft size={18} strokeWidth={1.75} aria-hidden />목록</button>
        {onMore && <button type="button" className="button button--primary detail__more" onClick={() => { root.current?.querySelector('h2')?.focus({ preventScroll: true }); onMore() }}>자세히</button>}
      </div>
      <header className="detail__head">
        <h2 tabIndex={-1}>{p.name}</h2>
        <p>{placeText(p)}</p>
        {onMore && <p className="sub">{shortPlace(p)}</p>}
      </header>

      <section className={`now now--${stage.phase ?? 'unknown'}`} aria-label="지금 어디까지 왔나">
        <div className="now__top">
          <p className="now__label">지금 어디까지 왔나</p>
          {now && <PhaseChip phase={stage.phase} />}
        </div>
        <p className="now__step">{now ? stepLabel(now.id, p.type) : '단계 자료 없음'}</p>
        {now && <p className="now__plain">{stepPlain(texts, now.id, p.type)}</p>}
        {now && (
          <div className="now__bar" aria-hidden>
            {PHASES.map((phase, i) => <span key={phase} className={i <= at ? 'is-on' : undefined} />)}
          </div>
        )}
        {now && <p className="now__ends" aria-hidden><span>계획</span><span>준공</span></p>}
        {stage.latest && (
          <p className="now__latest"><span>최근 일</span>{eventWhen(stage.latest)} {eventName(stage.latest)}</p>
        )}
        {stage.diagnosis && stage.diagnosis !== 'rebuild' && stage.diagnosis !== 'conditional-rebuild' && (
          <p className="now__latest"><span>최근 진단</span>{DIAGNOSIS_LABEL[stage.diagnosis]}</p>
        )}
      </section>
      {stale && <p className="warn">3년 넘게 새 기록이 없습니다(마지막 기록 {formatDay(stale.slice(0, 7))}). 사업이 멈췄는지, 자료가 갱신되지 않은 것인지는 알 수 없습니다.</p>}
      {p.conflicts.filter((c) => c.field === 'stage' || c.field === 'completion').map((c) => <Differs key={c.field} conflict={c} />)}

      <section>
        <h3>위치</h3>
        {locationText(p).map((line) => <p key={line}>{line}</p>)}
        {notes && <p>{notes}</p>}
        {addressText(p) && <p className="sub">주소 {addressText(p)}</p>}
        {p.conflicts.filter((c) => c.field === 'location').map((c) => <Differs key={c.field} conflict={c} />)}
      </section>

      <section>
        <h3>진행 단계</h3>
        <StageTimeline key={p.id} project={p} texts={texts} />
      </section>

      <section>
        <h3>규모</h3>
        <dl className="values">
          <ValueRow name="구역 면적" data={p.areaM2} format={formatArea} />
          <ValueRow name="기존 세대" data={units.existing} format={households} />
          <ValueRow name="계획 세대" data={units.planned} format={households} extra={split.join(' · ') || undefined} />
          {units.planned.state === 'missing' && units.sale.state === 'known' && <ValueRow name="분양 세대" data={units.sale} format={households} />}
          {units.planned.state === 'missing' && units.rental.state === 'known' && <ValueRow name="임대 세대" data={units.rental} format={households} />}
          {units.unspecified.state === 'known' && <ValueRow name="구역 세대수(기존인지 계획인지 자료에 없음)" data={units.unspecified} format={households} />}
          {units.officetel.state === 'known' && <ValueRow name="주거용 오피스텔" data={units.officetel} format={(n) => `${formatNumber(n)}실`} />}
          <ValueRow name="기존 주택 준공" data={p.builtYear} format={(y) => `${y}년`} />
        </dl>
      </section>

      {p.policies.length > 0 && (
        <section>
          <h3>관련 제도</h3>
          <ul className="chips">
            {p.policies.map((id) => (
              <li key={id}>
                <button type="button" className="chip" onClick={() => onPolicy(id)}>
                  {policies.find((x) => x.id === id)?.name}
                  {links.some((l) => l.projectId === p.id && l.policyId === id && l.status === 'review') && <span className="chip__flag">연결 확인 중</span>}
                </button>
              </li>
            ))}
          </ul>
          {links.some((l) => l.projectId === p.id && l.status === 'review') && <p className="sub policies__unchecked">이 제도가 이 사업에 적용되는지 저희가 아직 확인하지 못했습니다.</p>}
        </section>
      )}

      <section>
        <h3>원문 보기</h3>
        <ul className="links">
          {p.links.map((l) => (
            <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer">{LINK_NAME[l.source] ?? `${SOURCE_NAME[l.source]} 자료`}<ExternalLink size={16} strokeWidth={1.75} aria-hidden /><span className="sr-only">(새 창)</span></a></li>
          ))}
        </ul>
        <p className="sub">{formatDay(p.checkedOn)}에 자료를 가져온 곳에서 확인했습니다.</p>
      </section>
    </article>
  )
}
