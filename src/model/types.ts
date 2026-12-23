// docs/DATA_MODEL.md 3절의 타입. 'J'(지번 좌표, 8.7)를 SourceId 에 더했다.

export type ProjectType =
  | 'redevelopment' | 'reconstruction' | 'street-housing' | 'small-scale' | 'management-area'
  | 'residential-environment' | 'special-zone' | 'urban-complex' | 'remodeling'

/** association: 추진위·조합이 시행 · public: LH 등 지정 시행자, 신탁, 시 · undecided: 어느 쪽인지 자료에 없다 */
export type Track = 'association' | 'public' | 'undecided'

/** 지도 색에 쓰는 큰 단계. 모든 유형이 같이 쓴다. */
export type Phase = 'plan' | 'zone' | 'body' | 'approval' | 'works' | 'done'

/** 상세 화면 타임라인의 칸. 유형마다 쓰는 칸이 다르다(4절). */
export type StepId =
  | 'plan' | 'diagnosis' | 'zone' | 'committee' | 'association' | 'developer' | 'council' | 'review'
  | 'project-plan' | 'management-plan' | 'relocation' | 'construction' | 'completion' | 'transfer'

export type Status = 'active' | 'completed' | 'halted' | 'unknown'

export type SourceId = 'C' | 'M' | 'G' | 'A' | 'R' | 'O' | 'RM' | 'N2' | 'N3' | 'L' | 'B' | 'J'

/** page: 기관 공식 페이지에 적힌 값 · dataset: 기관 공개 데이터 · bulletin: 시 소식지 · openmap: 공개 지도 */
export type EvidenceGrade = 'page' | 'dataset' | 'bulletin' | 'openmap'

export type DatePrecision = 'year' | 'month' | 'day'
/** 'YYYY' | 'YYYY-MM' | 'YYYY-MM-DD'. 정밀도를 넘겨 채우지 않는다(월만 있으면 1일로 만들지 않는다). */
export interface DateValue { value: string; precision: DatePrecision }

export type EventKind =
  // 계획·준비
  | 'basic-plan' | 'candidate-selected' | 'plan-requested' | 'rights-base-date' | 'public-review'
  | 'committee-review' | 'lead-district-selected' | 'lead-district-designated'
  | 'preliminary-survey' | 'diagnosis-requested' | 'diagnosis-started' | 'safety-diagnosis'
  // 구역
  | 'zone-designated' | 'area-plan-approved'
  // 추진 주체
  | 'promotion-committee-approved' | 'association-established' | 'developer-designated'
  | 'residents-council-approved' | 'developer-agreement' | 'contractor-selected' | 'contractor-terminated'
  // 인가
  | 'project-plan-approved' | 'management-plan-approved'
  // 이주·공사
  | 'relocation-started' | 'relocation-completed' | 'demolition-permitted' | 'demolition-started'
  | 'demolition-completed' | 'demolition-reported' | 'construction-started' | 'general-sale' | 'quality-check'
  // 준공
  | 'partial-completion' | 'pre-completion-use' | 'completion-approved' | 'move-in' | 'transfer-notice'
  // 멈춤(51건 원천에는 없다. 낱말만 마련해 둔다)
  | 'zone-cancelled' | 'designation-cancelled'
  | 'other'

export type DiagnosisResult = 'rebuild' | 'conditional-rebuild' | 'maintain' | 'survey-needed' | 'survey-not-needed'

export interface ProjectEvent {
  kind: EventKind
  /** 날짜를 모르면 null. 그때는 reportedOn(알려진 날)이 꼭 있다. */
  date: DateValue | null
  /** 기간으로 적힌 사건의 끝 */
  endDate?: DateValue
  /** 끝이 열린 기간(「2016. ~」) */
  ongoing?: true
  reportedOn?: string
  /** 변경·경미한 변경·정정 고시. 단계를 앞으로 보내지 않는다. */
  change?: 'major' | 'minor' | 'correction'
  /** 원천이 「예정」이라고 적었거나 기준일보다 뒤인 날짜. 단계를 앞으로 보내지 않는다. */
  planned?: true
  result?: DiagnosisResult | 'passed' | 'conditional'
  /** 기본계획 사건이 가리키는 계획 */
  planRef?: '2020' | '2030' | '2035-old-town' | 'legacy'
  /** 시공자·시행자 법인 이름. 사람 이름은 싣지 않는다. */
  party?: string
  /** 고시 번호(「제2010-88호」), 차수(8) 같은 사실값 */
  noticeNo?: string
  source: SourceId
  grade: EvidenceGrade
}

export type MissingReason =
  | 'not-in-source'   // 원천에 칸이 없거나 비어 있다
  | 'not-yet'         // 아직 그 단계가 아니다
  | 'not-applicable'  // 이 유형에는 없는 항목이다
  | 'not-collected'   // 자료가 있을 수 있으나 받지 않았다

export type Maybe<T> =
  | { state: 'known'; value: T; source: SourceId; asOf: string; alternates?: { value: T; source: SourceId; asOf: string }[] }
  | { state: 'missing'; reason: MissingReason }

export interface Units {
  existing: Maybe<number>        // 기존 세대(G)
  planned: Maybe<number>         // 계획 세대 합계
  sale: Maybe<number>            // 분양
  rental: Maybe<number>          // 임대
  /** N2 처럼 계획·기존 구분을 확인하지 못한 세대수 */
  unspecified: Maybe<number>
  officetel: Maybe<number>       // 실
}

export type LocationGrade = 'outline' | 'point' | 'dong' | 'none'
export type LocationMethod =
  | 'complex'         // 사업 = 단지 하나(또는 이름이 적힌 둘). OSM 주거단지 면
  | 'complex-group'   // 같은 마을 이름의 단지 면 묶음, 면적 검사 통과
  | 'complex-center'  // 단지 면은 찾았으나 면적 검사 탈락 또는 면적 없음 → 면 중심점만
  | 'building'        // 주소가 일치하는 건물 하나
  | 'buildings'       // 이름이 일치하는 건물 묶음의 중심
  | 'street'          // 짧은 골목길(번길)의 중간점
  | 'landmark'        // 원천 위치 글에 적힌 기준 시설
  | 'lot'             // 대표 지번과 같은 필지의 공공자료 좌표(8.7)
  | 'lot-near'        // 같은 동의 가까운 지번들로 어림한 좌표(8.7)
  | 'dong'            // 법정동까지만

export interface ProjectLocation {
  grade: LocationGrade
  method: LocationMethod | null
  gu: '수정구' | '중원구' | '분당구'
  /** 법정동 */
  dong: string
  /** 원천이 행정동으로 적었을 때(「신흥1동」) */
  adminDong?: string
  /** 원천의 지번·도로명을 나눠 담은 것. 화면 글은 여기서 만든다. */
  address: { lot?: string; road?: string; landmark?: string; direction?: '동' | '서' | '남' | '북' }
  /** point: 기준점 · outline: 이름표를 둘 면 중심. dong·none 은 없다. */
  anchor?: [number, number]
  /** project-shapes.geojson 의 feature id */
  shapeIds?: string[]
  /** 지도 타일의 건물 번호. outline 만 */
  buildingIds?: number[]
  areaCheck?: { osmM2: number; sourceM2: number; ratio: number }
  /** 원천끼리 위치가 달라 낮은 등급으로 둔 까닭 */
  /** lot-near 만: 같은 조건에서 잰 오차(m) */
  lotError?: { p50: number; p90: number; samples: number }
  note?: 'composition-inferred' | 'split-site' | 'source-location-conflict' | 'area-mismatch' | 'no-area-in-source' | 'admin-dong-only' | 'relation-geometry-missing'
  sources: SourceId[]
}

export interface StageState {
  track: Track
  /** 가장 멀리 간 칸. 사건이 하나도 없으면 null */
  step: StepId | null
  phase: Phase | null
  status: Status
  /** 날짜가 가장 늦은 사건(변경 고시 포함) */
  latest: ProjectEvent | null
  /** 재건축 진단의 가장 최근 결과 */
  diagnosis?: DiagnosisResult
  /** 타임라인 칸마다의 상태 */
  steps: { id: StepId; state: 'done' | 'current' | 'next' | 'no-record'; date?: DateValue; changes: number }[]
}

export interface Conflict {
  field: 'stage' | 'units.planned' | 'area' | 'location' | 'completion'
  values: { source: SourceId; asOf: string; text: string }[]
  /** 화면에 무엇을 쓰기로 했는지 */
  shown: SourceId
}

export interface Project {
  id: string                      // 'c-27001' | 'n-bd33' | 'r-hansol5' | 'g-cheonggu'
  name: string                    // 화면용 짧은 이름
  officialName: string            // 원천의 사업명
  type: ProjectType
  subtype?: 'urban' | 'life-zone' | 'combined'
  location: ProjectLocation
  areaM2: Maybe<number>
  units: Units
  builtYear: Maybe<string>        // 기존 주택 준공연도. 'YYYY' 또는 'YYYY~YYYY'
  farLimit: Maybe<number>         // 용적률(% 이하)
  developerKind: Maybe<'association' | 'LH' | 'trust' | 'city' | 'other'>
  events: ProjectEvent[]          // 날짜순
  stage: StageState
  conflicts: Conflict[]
  policies: string[]              // PolicyLink.policyId
  /** 상세 화면 「원문 보기」 */
  links: { source: SourceId; url: string }[]
  /** 이 사업 자료를 원천에서 본 날 */
  checkedOn: string
}

export interface ProjectFile {
  generated: string
  asOf: string                    // 단계 판정 기준일 = 가장 늦게 받은 원천의 날짜
  counts: { total: number; byType: Record<ProjectType, number>; byGrade: Record<LocationGrade, number>; byPhase: Record<Phase | 'unknown', number> }
  projects: Project[]
}

export interface Policy {
  id: string
  kind: 'law' | 'ordinance' | 'plan' | 'program'
  name: string
  /** 쉬운 말 한두 문장. 법령 문장을 그대로 옮기지 않는다. */
  summary: string
  effective: Maybe<string>        // 시행일 또는 고시일
  facts: { label: string; value: string; article?: string }[]
  /** 조례의 노후·불량 건축물 기간 표처럼 표로 보여 줄 것 */
  table?: { caption: string; warning: string; columns: string[]; rows: string[][] }
  url: string
  checkedOn: string
  appliesTo: ProjectType[]
}

export interface PolicyLink {
  policyId: string
  projectId: string
  /** source-event: 사업 이력에 그 계획이 적혀 있다 · source-list: 기관 목록에 그 사업이 있다 · type-rule: 유형으로 정해진다 */
  basis: 'source-event' | 'source-list' | 'type-rule'
  status: 'confirmed' | 'review'
  source: SourceId
}

export interface SourceInfo {
  id: SourceId
  title: string
  provider: string
  url: string
  retrieved: string               // 받은 날
  asOf: string | null             // 자료 기준일. null 은 기록이 없다는 뜻(B)
  license: string
  grade: EvidenceGrade
  inRepo: 'committed' | 'local-only' | 'facts-only' | 'conditional'
  rows: number
}
