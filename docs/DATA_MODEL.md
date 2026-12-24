# 자료 모형

설계일 2026-12-23. 이 문서의 숫자는 `data/source/` 의 실제 파일을 읽어 센 값이다. 「설계 판단」이라고 적은 곳은 소유자 요구가 아니라 설계 담당이 정한 것이다. 화면 설계는 [DESIGN.md](DESIGN.md), 규칙은 [POLICY.md](POLICY.md).

## 1. 원천과 표기

| 기호 | 원천 | 기준일 | 쓰임 | 저장소 |
|---|---|---|---|---|
| C | 성남시청 「도시사업 현황」 71건 | 2026-12-23 열람 | 사업 목록, 단계별 날짜(1차 근거) | **로컬 전용**(원문 문장 포함) |
| M | 국토부 전국 도시정비사업 통합 데이터, 성남 11행 | 2026-05-18 | 단계·계획 세대 대조 | 커밋 |
| G | 경기도 일반 정비사업 추진현황, 성남 39행 | 2025-09-30 | 기존 세대·준공연도·면적, C 에 없는 재건축 예정구역 7건 | **로컬 전용**(변경 금지 표시) |
| A | 성남시 공동주택현황 433행 | 2026-07-01 | 단지 이름·지번 대조 | 커밋 |
| R | 한국부동산원 공동주택 단지 식별정보 4,708행 | 2026-08-31 | 지번→단지 이름·도로명주소·사용승인일 | 커밋 |
| O | OpenStreetMap 주거단지 면·아파트 동 | 2026-12-23 | 단지 윤곽(참고), 건물 위치 | 커밋(ODbL) |
| RM | 성남시 「리모델링 공공지원 사업」 표 | 2026-12-23 열람 | 리모델링 7단지 | 사실값만 `data/curated` |
| N2 | 비전성남 2026-12-15 | 2026-12-15 | 분당 2026년 선정 5구역 | 사실값만 `data/curated` |
| N3 | 비전성남 2026-02-24 | 2026-02-24 | 신흥3 시공자 선정 | 사실값만 `data/curated` |
| L | 국가법령정보센터 | 2026-12-23 열람 | 제도 화면 | 사실 요약만 |
| B | 대피지도의 바탕 지도 자료(건물·도로·지형) | 기록 없음 | 바탕 지도, 동 표지점, 도로 이름 | 건물은 **조건부**, 나머지 커밋 |

원천별 커밋 판정의 이유는 POLICY.md 5절에 있다.

### 자료가 지나가는 길 (설계 판단)

```
data/source/<원천>/      받은 그대로(일부는 로컬 전용)
data/curated/*.json       사람이 옮겨 적은 사실값과 연결표(커밋)
        │  scripts/data/normalize.ts   ← 로컬 전용 원천이 있을 때만 다시 만든다
        ▼
data/normalized/projects.json   사실값만 남긴 중간 자료(커밋). 원문 문장이 없다.
        │  scripts/data/build.ts       ← 공개 저장소만으로 돌아간다
        ▼
public/data/projects.json · project-shapes.geojson · dongs.json · policies.json · sources.json
```

- 공개 저장소를 받은 사람은 `data/normalized` 부터 시작한다. C·G 원본이 없으면 `normalize` 는 「원천 없음, 기존 중간 자료 사용」이라고 알리고 0 으로 끝난다.
- 원문 이력 문장은 분류에만 쓰고 어디에도 저장하지 않는다.

## 2. v1 에 싣는 사업: 70건

C 71건의 실제 분류값(`category`)을 센 결과와 처리.

| C 분류 | 건수 | 처리 |
|---|---|---|
| 재개발 | 17 | 싣는다 |
| 도시환경정비 | 2 | 싣는다(유형은 재개발, `subtype: 'urban'`) |
| 재건축 | 8 | 싣는다 |
| 가로주택정비 | 14 | 싣는다 |
| 도시재생 중 이름에 「소규모」가 있는 3건 | 3 | 싣는다(관리지역 2, 소규모주택정비 1) |
| 주거환경개선·주거환경관리 | 2 | 싣는다 |
| 노후계획도시정비 | 4 | 싣는다 |
| 공공주택 중 금광2 도심 공공주택 복합사업(id 385971) | 1 | 싣는다 |
| 공공주택지구 7 · 택지개발 1 · 도시개발 4 | 12 | **미룬다**(정비사업이 아니다. 설계 판단) |
| 도시재생 중 시설 공사 8건(청사·도서관 등) | 8 | **뺀다** |
| 합계 | 71 | 싣는 것 51 |

C 밖에서 더하는 19건.

| 묶음 | 건수 | 근거 | 비고 |
|---|---|---|---|
| 분당 2026년 선정 5구역 | 5 | N2 | 구역 지정 전. 날짜는 소식지 발행일뿐이다 |
| 리모델링 | 7 | RM | 공공지원 단지만일 수 있다. 화면에 「전체 목록이 아닐 수 있음」 |
| G 에만 있는 재건축 예정구역 | 7 | G | 선경상대원2차·청구·일성·시영(황송마을)·두산·한신·선경논골 |

**합계 70건.** G 에만 있는 완료·청산 8건(삼남·금광3·건우·삼창 재건축, 태평2·태평4·수진2·산성2 주거환경개선)은 v1 에 싣지 않는다(설계 판단).

### 유형별·구별 기대 건수

| 유형 `type` | 화면 이름 | 건수 |
|---|---|---|
| `redevelopment` | 재개발 | 19 |
| `reconstruction` | 재건축 | 15 |
| `street-housing` | 가로주택정비 | 14 |
| `special-zone` | 노후계획도시 특별정비 | 9 |
| `remodeling` | 리모델링 | 7 |
| `management-area` | 소규모주택정비 관리지역 | 2 |
| `residential-environment` | 주거환경개선·관리 | 2 |
| `small-scale` | 소규모주택정비 | 1 |
| `urban-complex` | 도심 공공주택 복합 | 1 |

구별: 수정구 22, 중원구 32, 분당구 16. 추진 방식(`track`): 조합 방식 46, 공공·지정 시행 24.

## 3. 타입 정의

`src/model/types.ts` 한 곳에 두고 앱과 변환 스크립트가 함께 쓴다.

```ts
export type ProjectType =
  | 'redevelopment' | 'reconstruction' | 'street-housing' | 'small-scale' | 'management-area'
  | 'residential-environment' | 'special-zone' | 'urban-complex' | 'remodeling'

/** association: 추진위·조합이 시행 · public: LH 등 지정 시행자, 신탁, 시 · undecided: 어느 쪽인지 자료에 없다(화면 「시행 방식 자료 없음」) */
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
```

유형과 칸의 쉬운 설명 문장은 `data/curated/texts.json`(`{ types: Record<ProjectType, { name, intro }>, steps: Record<StepId, { name, plain }>, stepsByType?: 유형 → 칸 → { plain } }`)에 둔다. 유형에 따라 설명이 달라야 하는 칸은 `stepsByType` 의 문장을 먼저 쓴다(도심복합의 후보지·지구 지정·계획 승인, 특별정비의 준비 단계와 시행자 지정, 관리지역, 리모델링). 이 문장들은 그대로 `public/data/texts.json` 으로 나간다.

`public/data/dongs.json` 은 `{ dong, gu, point: [lon, lat], count }[]` 이고, 동 등급 사업을 모아 보여 줄 자리다. 좌표는 B 의 OSM 장소 점(`place=quarter` 등)에서 온다.

## 4. 유형별 단계 모형 (설계 판단)

더주택의 6칸(정책·사업화·인허가·건설·공급·입주)은 쓰지 않는다. 추진위·조합·관리처분·이주가 뭉개지기 때문이다. 대신 유형마다 칸을 따로 두고, 지도 색은 여섯 가지 큰 단계로 모은다.

### 큰 단계 `Phase`

| 값 | 화면 이름 | 들어가는 칸 |
|---|---|---|
| `plan` | 계획·준비 | `plan`, `diagnosis` |
| `zone` | 구역 지정 | `zone` |
| `body` | 추진 주체 구성 | `committee`, `association`, `developer`, `council`, `review` |
| `approval` | 사업 인가 | `project-plan`, `management-plan` |
| `works` | 이주·공사 | `relocation`, `construction` |
| `done` | 준공 | `completion`, `transfer` |

### 유형별 칸

| 유형·방식 | 칸 순서 |
|---|---|
| 재개발 · 조합 | plan → zone → committee → association → project-plan → management-plan → relocation → construction → completion → transfer |
| 재개발 · 공공 시행 | plan → zone → developer → project-plan → management-plan → relocation → construction → completion → transfer |
| 재건축 · 조합 | plan → diagnosis → zone → committee → association → project-plan → management-plan → relocation → construction → completion → transfer |
| 재건축 · 지정 시행(공공·신탁) | plan → diagnosis → zone → developer → project-plan → management-plan → relocation → construction → completion → transfer |
| 가로주택정비 · 소규모주택정비 · 조합 | association → review → project-plan → relocation → construction → completion → transfer |
| 가로주택정비 · 소규모주택정비 · 지정 시행(공공·신탁) | developer → review → project-plan → relocation → construction → completion → transfer |
| 소규모주택정비 관리지역 | plan → zone |
| 주거환경개선·관리 | plan → zone → project-plan → construction → completion |
| 노후계획도시 특별정비 · 지정 시행 | plan → zone → developer → project-plan → management-plan → relocation → construction → completion → transfer |
| 노후계획도시 특별정비 · 조합 | plan → zone → association → project-plan → management-plan → relocation → construction → completion → transfer |
| 재개발·특별정비 · 방식 자료 없음 | plan → zone (그 뒤 칸은 만들지 않는다) |
| 도심 공공주택 복합 | plan → zone → council → project-plan → construction → completion |
| 리모델링 | association → project-plan → construction → completion |

칸의 화면 이름.

| 칸 | 기본 이름 | 유형에 따라 바꾸는 이름 |
|---|---|---|
| `plan` | 기본계획 반영 | 특별정비: 「기본계획·구역 준비」, 관리지역: 「후보지 선정」, 도심복합: 「후보지」 |
| `diagnosis` | 재건축진단(옛 안전진단) | |
| `zone` | 정비구역 지정 | 특별정비: 「특별정비구역 지정」, 관리지역: 「관리계획 승인」, 도심복합: 「복합지구 지정」 |
| `committee` | 추진위원회 승인 | |
| `association` | 조합설립인가 | |
| `developer` | 사업시행자 지정 | |
| `council` | 주민대표회의 구성 | 도심복합에만 있는 칸 |
| `review` | 건축심의 | |
| `project-plan` | 사업시행계획인가 | 리모델링: 「사업계획승인」, 도심복합: 「복합사업계획 승인」 |
| `management-plan` | 관리처분계획인가 | |
| `relocation` | 이주·철거 | |
| `construction` | 착공 | |
| `completion` | 준공인가 | 리모델링: 「사용검사」 |
| `transfer` | 이전고시 | |

- 방식 고르기(2026-12-24 개정, 이슈 #5·#6). 방식은 기준일까지 일어난 사건만으로 정한다(예정·미래 사건 제외). 위에서부터 먼저 맞는 것.
  1. 도심복합·주거환경·관리지역은 늘 `public`.
  2. 사업시행자 지정 사건이 있거나, C 의 시행자 글·G 의 사업시행자가 LH·주택공사·市 이면 `public`.
  3. 재개발·특별정비에 추진위원회 승인이나 조합설립인가 사건이 있으면 `association`.
  4. 재개발·특별정비의 나머지는 `undecided`. 구역 지정 뒤의 칸을 만들지 않고, 타임라인에 「어느 쪽인지 자료에 아직 없다」고 적는다. `undecided` 인데 사업 인가 뒤의 사건이 들어오면 변환이 멈춘다.
  5. 그 밖의 유형은 `association`.
- 특별정비를 늘 `public` 으로 두지 않는 까닭: 노후계획도시 특별법 제19조는 관계 법령에 따른 사업시행자가 시행하게 하고, 지정할 수 있는 시행자에 토지등소유자·조합을 함께 든다(시행 2026-08-04 판을 2026-12-24 에 확인). 분당 2026년 선정 5구역은 위원회 심의 사건뿐이라 방식을 모른다.
- 특별정비 조합 방식에 추진위원회 칸을 둘지는 확인하지 못했다. 칸을 두지 않고, 추진위 사건이 나오면 방식 판정에만 쓰고 「그 밖의 일」에 보인다.
- 주민대표회의 승인은 사업시행자 지정이 아니다(도시정비법 제47조와 제26조). 재개발·특별정비에서는 칸 없이 「그 밖의 일」에 보이고 방식 판정에도 쓰지 않는다. 도심복합에서는 공공주택 특별법 제40조의13 의 절차라 `council` 칸이다.
- 재건축은 예정구역 단계에서도 `association` 으로 둔다. 법의 기본 시행자가 조합이고 원천에 다른 방식의 근거가 없다. 공공·신탁 방식 재건축이 자료에 나오면 사업시행자 지정 사건으로 `public` 이 되고 `developer` 칸이 있는 순서를 쓴다.
- 시행자 지정 취소(designation-cancelled) 뒤에 다시 지정한 일이 없으면, 앞의 지정은 방식 판정과 `developer` 칸의 근거로 쓰지 않는다. 사건은 타임라인에 남는다. 상태를 `halted` 로 만들지 않는다.
- 가로주택·소규모주택정비는 원천에 관리처분 단계가 따로 적혀 있지 않다. 「사업시행인가 및 관리처분인가」 한 줄(하대원동 119)은 두 사건으로 나누되, 이 유형에서는 둘 다 `project-plan` 칸에 넣는다. 소규모주택정비법에서 두 인가가 하나로 처리되는지는 조문으로 확인하지 못했다.
- 도심 공공주택 복합사업의 칸 가운데 후보지·복합지구 지정·복합사업계획 승인·주민대표회의는 공공주택 특별법 제40조의7·제40조의8·제40조의13 의 이름과 맞췄다(2026-12-24). 그 뒤 칸과 리모델링의 칸은 원천에 나온 사건만으로 정한 것이고 조문과 대조하지 않았다.
- 2024-12-03 개정으로 재건축진단은 사업시행계획인가 전까지 할 수 있고, 2025년 선정 생활권 재개발은 추진위 승인(2025)이 구역 지정(2026)보다 앞선다. 그래서 **칸의 순서는 날짜 순서가 아니다.**

### 사건 → 칸

| 사건 | 칸 |
|---|---|
| basic-plan, candidate-selected, rights-base-date, public-review, lead-district-selected, lead-district-designated, preliminary-survey, diagnosis-requested, diagnosis-started | `plan` |
| committee-review | 가로주택·소규모주택정비는 `review`, 그 밖에는 `plan` |
| safety-diagnosis (결과가 rebuild 또는 conditional-rebuild 일 때만) | `diagnosis` |
| zone-designated, area-plan-approved | `zone` |
| promotion-committee-approved | `committee` |
| association-established | `association` |
| developer-designated | `developer` |
| residents-council-approved | `council`(도심복합에만 있는 칸. 다른 유형에서는 「그 밖의 일」) |
| project-plan-approved | `project-plan` |
| management-plan-approved | `management-plan`(가로주택·소규모주택정비는 `project-plan`) |
| relocation-started, relocation-completed, demolition-permitted, demolition-started, demolition-completed, demolition-reported | `relocation` |
| construction-started | `construction` |
| completion-approved | `completion` |
| transfer-notice | `transfer` |
| developer-agreement, contractor-selected, contractor-terminated, general-sale, quality-check, partial-completion, pre-completion-use, plan-requested, move-in, other | 칸 없음(타임라인에만 보인다) |

사업의 방식에 없는 칸으로 가는 사건은 단계 판정에서 빼고 타임라인에는 보여 준다.

## 5. 원천 이력 문구 → 사건

대상은 C 의 싣는 51건, 이력 **395줄**(「추진현황」 390줄 + 「추진단계」 목록 5줄. 목록은 17053·17054 두 쪽에만 날짜가 있다)이다. 문장은 분류에만 쓰고 버린다.

### 5.1 줄 읽기

1. 앞의 `-`, `·`, 공백을 뗀다. 실제로 `- 2024.`, `-2026.09.10.`(붙여 씀), `· 2024. 10. 31.:`, 표시 없이 `2006.11.24. :` 네 가지가 있다.
2. 네 자리 연도로 시작하지 않는 줄은 사건이 아니다. 51건에서 **3줄**이다: 17050 의 `[추진상황]`, `[추진경위]`, 13073 의 `안전진단 완료`.
3. 날짜 모양. 정밀도는 적힌 만큼만 둔다.

| 적힌 모양(실제 예) | 결과 |
|---|---|
| `2024. 8. 19.:` · `2019.05.27. :` · `2025. 12. 29 :` · `2011.12.30 :` · `2025.12.17:` · `2026. 04. 06. :` | day |
| `2012.01. :` · `2026.08. :` | month (67건) |
| `2022.08.31. ~ 09.30.:` | day, endDate 2022-09-30(뒤쪽에 없는 연·월은 앞에서 물려받는다) |
| `2009.07.~10.04. :` · `2018.03.~08.24. :` | month, endDate day |
| `2014. 03. ~ 12. :` | month, endDate 2014-12 |
| `2014.06.19.~08.14. :` | day, endDate 2014-08-14 |
| `2016. ~ :` | year, `ongoing: true` (1건) |
| `2022. 1. 6. 소규모…`(쌍점 없음) | day |

4. 날짜 뒤의 `:` 는 있어도 되고 없어도 된다.
5. 한 사업 안에서 (사건 종류, 날짜, 변경 여부)가 같으면 하나만 남긴다. 51건에서 **5건**이 줄어든다: 17050 2건, 14004 2건(같은 일을 「추진상황」「추진경위」에 두 번 적음), 13072 1건(같은 줄 반복).
6. 날짜순으로 다시 세운다. 원천은 순서가 어긋난 곳이 있다(27029: 2022-10-24 다음 줄이 2022-10-19).

### 5.2 한 줄이 두 사건인 경우 (4줄)

| 문구 | 사건 |
|---|---|
| `사업시행인가 및 관리처분인가` (13072) | project-plan-approved + management-plan-approved |
| `정비계획 변경 및 사업시행 인가 변경고시(8차)` (26011) | zone-designated(변경) + project-plan-approved(변경), noticeNo `8차` |
| `주민설명회, 공람공고, 시의회 의견청취, 도시계획(분과)위원회 심의` (26018) | public-review + committee-review |
| `주민설명회, 공람공고, 시의회 의견청취, 경관심의, 도시계획위원회 재심의` (26018) | public-review + committee-review |

`정비계획 수립 및 정비구역 지정`, `정비구역 지정(변경) 및 정비계획(변경) 및 지형도면 고시`, `특별정비계획 결정 및 특별정비구역 지정`, `주민공람 및 주민설명회` 는 한 사건이다.

### 5.3 분류 규칙

위에서부터 보고 처음 맞는 것을 쓴다. **순서가 결과를 바꾼다**(예: 「조합설립추진위원회」는 추진위가 조합보다 먼저여야 하고, 「후보지 선정 및 통보(※성남시→입안요청자)」는 후보지가 입안보다 먼저여야 한다).

**먼저 보는 규칙(뒤집는 말).** 해제·취소·실효·철회·반려·무효·부결·해지·폐지·중단·중지·보류·유예·불가·불승인·불인가·미승인·기각·각하·연기·포기·해산·불수용·반송·무산·부동의·미통과·(효력·인가·지정·사업·집행) 정지가 든 줄은 아래 표로 읽지 않는다(띄어쓰기 무시).
- 시공자·시공사 계약 해지(다른 뒤집는 말이 없을 때) → contractor-terminated.
- 정비구역·특별정비구역·복합지구의 (지정) 해제로 끝나는 줄 → zone-cancelled.
- (사업)시행자 지정 취소로 끝나는 줄 → designation-cancelled.
- 일부·예정·신청·요청·반려·철회·무효·부결·보류가 함께 있거나 그 밖의 모든 줄 → other. 새 줄이면 `data:update` 가 코드 21 로 멈춘다.

| 순서 | 찾는 글 | 사건 | 실제로 나온 변형 |
|---|---|---|---|
| 1 | 이전고시 | transfer-notice | 이전고시 |
| 2 | 일반분양, 입주자모집공고 | general-sale | 일반분양 · 입주자모집공고 |
| 3 | 입주 | move-in | 주민 입주 · 최초입주 |
| 4a | 준공인가 전 사용허가 | pre-completion-use | 준공인가 전 사용허가 |
| 4 | 부분 준공, 부분 공사완료, 건축 공사완료, 단지내 … 공사완료 | partial-completion | 부분 준공 · 공사 부분 준공 · 부분 공사완료 고시 · 부분 준공인가 (…) · 건축 공사완료(준공검사 : …) · 단지내 토목 공사완료 · 단지내 조경 공사완료 |
| 5 | 준공인가, 공사완료 고시, 공사 준공, 사업 준공 | completion-approved | 준공인가 · 공사 준공 · 공사완료 고시 · 중동3구역 공사완료 고시 · 사업 준공 |
| 6 | 품질점검 | quality-check | 품질점검 1차 |
| 7 | 철거 완료 | demolition-completed | 철거 완료 |
| 8a | 해체공사 착공신고 | demolition-reported | 기존 건축물 해체공사 착공신고 |
| 8 | 철거착수, 해체공사 착공 | demolition-started | 철거착수 |
| 9 | 해체 허가 | demolition-permitted | 기존 건축물 해체 허가 |
| 10 | 안전진단 용역 착수 | diagnosis-started | 안전진단 용역 착수 |
| 11 | 용역 착수 | other | 실시설계 용역 착수 · 2030 · 2단계 재개발 정비계획 수립 용역 착수 |
| 12 | 착공 | construction-started | 본공사 착공 · 본공사착공 · 공사 착공 · 공사착공 · 착공 · 착공신고 수리 · 토목공사 착공 · 건축공사 착공 · 정비기반시설공사 착공(시공사 : …) |
| 13 | 이주 완료(띄어쓰기 무시) | relocation-completed | 주민 이주 완료 · 이주 완료 · 이주완료 |
| 14 | 이주 개시(띄어쓰기 무시) | relocation-started | 주민이주개시 · 주민이주 개시 · 이주개시 |
| 15 | 관리처분 | management-plan-approved | 관리처분계획 인가 · 관리처분계획인가 · 관리처분계획인가(성남시고시 제2008-21호) · 관리처분계획(변경)인가 · 관리처분계획(변경)인가 고시 · 관리처분계획(변경) 인가 |
| 16 | 사업시행 + (계획) + (괄호) + 인가 또는 신고 | project-plan-approved | 사업시행계획인가 · 사업시행계획인가 고시 · 사업시행인가 고시 · 사업시행인가(성남시고시 제2007-19호) · 사업시행 인가고시 · 사업시행(변경)인가 · 사업시행(변경) 인가 · 사업시행(변경) 인가 고시 · 사업시행(변경)인가 고시 · 사업시행계획(변경)인가 · 사업시행계획(변경) 인가 · 사업시행계획(변경)인가 고시 · 사업시행계획(경미한 변경)인가 · 사업시행계획(경미한변경)인가 · 사업시행계획(경미한 변경)신고 |
| 17 | 시공자·시공사 계약 해지 | contractor-terminated | 시공사 계약 해지(GS, HDS) |
| 18 | 시공자·시공사 선정(「선전」 오타 포함) | contractor-selected | 시공자 선정(…) · 시공사 선정(…) · 시공사 선전(GS+대우) · 중1구역 시공사 선정(코오롱 글로벌) |
| 19 | 추진위원회(띄어쓰기 무시) | promotion-committee-approved | 조합설립추진위원회 구성 승인 · 추진위원회 구성 승인 · 조합설립추진위원회 구성·승인 · 조합설립 추진위원회 구성 승인 · 조합설립추진위원회 승인 |
| 20 | 조합설립(띄어쓰기 무시) | association-established | 조합설립인가 · 조합설립 인가 · 주택재개발사업 조합설립인가 · 산성구역 주택재개발정비사업 조합 설립 · 조합설립(변경)신고 수리 |
| 21 | 주민대표회의 | residents-council-approved | 주민대표회의 구성 승인 · 주민대표회의 승인 |
| 22 | 협약 | developer-agreement | 성남시 – LH 사업시행협약 · 공동시행 협약체결(성남시 ↔ LH공사) · … 업무협약 |
| 23 | 사업시행자 … 지정 | developer-designated | 사업시행자 지정 고시(한국토지주택공사:순환정비방식) · 사업시행자 지정 고시(대한주택공사 : 순환정비방식) · 사업시행자(LH공사) 지정 고시 · 사업시행자 지정(한국자산신탁) · 사업시행자 지정 |
| 24 | 선도지구 선정 | lead-district-selected | 선도지구 선정 |
| 25 | 선도지구 지정 | lead-district-designated | 선도지구 지정 고시 · 선도지구 지정 |
| 26 | 관리계획 | area-plan-approved | 소규모주택정비 관리계획 승인·고시 · 1차 소규모주택정비 관리지역 관리계획 승인·고시 (경기도) · … 관리계획 변경 고시 |
| 27 | 후보지 선정 | candidate-selected | 재개발사업 후보지 선정 및 통보(…) · 1차 소규모주택정비 관리지역 선도사업 후보지 선정 (국토교통부) |
| 28 | 입안요청, 입안신청(띄어쓰기 무시) | plan-requested | 정비계획 입안요청(…) · 정비구역지정 입안신청 · 중2구역 도시환경정비사업 정비구역지정 입안 신청 · 정비구역(변경) 지정 입안신청 |
| 29 | 공람, 주민설명회, 의견청취 | public-review | 주민공람 및 주민설명회 · 주민 설명회 및 주민공람 · 시의회 의견청취 · 정비계획 구역지정 주민공람 공고 |
| 30 | 정비구역, 특별정비구역, 복합지구 지정, 정비계획 | zone-designated | 정비구역 지정 · 정비구역 지정 고시 · 정비구역 지정·고시 · 정비구역지정 고시(경기도고시 제2006-26호) · 정비구역 결정고시 · ○○구역 주택재개발 정비구역 지정 고시 · 정비계획 수립 및 정비구역 지정 · 정비계획수립 및 정비구역 지정(고시 제2010-88호) · 정비구역(계획) 지정 및 지형도면 고시 · 정비계획 수립 고시 · 특별정비계획 결정 및 특별정비구역 지정 · 결합 특별정비계획 결정 및 특별정비구역 지정 · 도심 공공주택 복합지구 지정 / 변경: 정비계획(경미한 변경) 결정 고시 · 정비계획(변경) 결정 및 지형도면 고시 · 정비계획(경미한변경)결정 및 지형도면 고시 · 정비구역 지정(변경) 및 정비계획(변경) 및 지형도면 고시 · 정비구역 지정(경미한 변경) 고시 · 정비구역(경미한변경) 지정 및 지형도면 고시 · 정비계획·정비구역지정(변경) 및 지형도면 고시 · 정비계획(변경)수립 및 정비구역(변경) 지정(고시 제2018-207호) · … 지형도면 정정 고시 · … 지형도면 변경 고시 |
| 31 | 안전진단 요청서, 현지조사 의뢰 | diagnosis-requested | 안전진단 요청서 제출 · 안전진단요청서 제출 · 현지조사 의뢰 |
| 32 | 현지조사 | preliminary-survey | 현지조사 (결과: D등급 "안전진단 실시") · 재건축 안전진단 현지조사 (결과: C등급 "안전진단 불필요") · 현지조사(결과: "안전진단 불필요") · 현지조사 실시(결과: "안전진단 실시") · 안전진단 현지조사 ("안전진단 불필요" 판정) · 현지조사(결과: 안전진단 필요) |
| 33 | 안전진단 기준」 | other | 「주택 재건축 판정을 위한 안전진단 기준」개정 (제도가 바뀐 일이지 사업의 일이 아니다) |
| 34 | 안전진단 | safety-diagnosis | 안전진단 (결과: C등급 "유지보수") · 안전진단 재실시 (…) · 안전진단 (D등급 "조건부 재건축") · 안전진단(D등급 "조건부 재건축") · 안전진단 용역 준공 (결과: 재건축) · 안전진단 용역 준공(결과: "재건축") · 안전진단 용역 준공 (결과: 조건부 재건축) |
| 35 | 심의 | committee-review | 성남시 경관위원회 심의 · 성남시 도시계획위원회 심의 · 경관위원회 심의(조건부 의결) · 건축위원회 심의 (조건부 의결) · 도시계획위원회 심의 · 경관 심의 · 건축심의 · 건축·경관통합심의(조건부) |
| 36 | 권리의 산정 기준일 | rights-base-date | 권리의 산정 기준일 고시(※경기도청) |
| 37 | 기본계획, 정비예정구역, 생활권계획 | basic-plan | 「2030 성남시 도시·주거환경정비기본계획(변경)」 고시 · 2030 성남시 도시‧주거환경정비기본계획 고시 · 2020 도시 · 주거환경정비기본계획 고시 · 2020 도시·주거환경정비 기본계획 고시 · 도시·주거환경정비기본계획 고시 · 성남시 도시재개발기본계획 승인 · 성남시 도시재개발기본계획 반영 · 성남시 도시 및 주거환경정비기본계획 승인 · 2035 성남시 노후계획도시정비기본계획 고시 · 정비예정구역 지정 · 생활권계획 대상구역 포함 |
| 38 | 그 밖 | other | 주민협의체 모집 공고 및 선정 · 주민협의체 워크숍 개최 · 경기도 맞춤형정비사업(공모선정) · 도시활력증진지역 개발사업 공모 선정 · 경기도 맞춤형복지마을사업 선정 · 맞춤형 정비사업 지속 추진 |

덧붙이는 값.

- `change`: 글에 「경미한 변경」(띄어쓰기 무시)이 있으면 `minor`, 「정정」이면 `correction`, 그 밖의 「변경」이면 `major`. zone-designated, project-plan-approved, management-plan-approved, association-established, area-plan-approved, basic-plan, plan-requested 에만 붙인다. 「결합 특별정비계획 결정 및 특별정비구역 지정」은 변경이 아니고 `subtype: 'combined'` 의 근거다.
- `result`: 현지조사는 `survey-needed`(「안전진단 실시」「안전진단 필요」) 또는 `survey-not-needed`(「안전진단 불필요」). 안전진단은 `rebuild`(「재건축」), `conditional-rebuild`(「조건부 재건축」), `maintain`(「유지보수」). 등급 글자(C·D)는 싣지 않는다. 심의의 「조건부」는 `conditional`.
- `planRef`: 「2030」→`2030`, 「2020」→`2020`, 「2035 … 노후계획도시」→`2035-old-town`, 연도가 없거나 「도시재개발기본계획」→`legacy`.
- `party`: 시공자·시행자 괄호 안의 법인 이름. `GS+DL+코오롱` 은 그대로 한 문자열. `순환정비방식` 같은 방식 글은 뺀다.
- `noticeNo`: `제2010-88호`, `8차`.
- 사건의 `source` 는 `C`, `grade` 는 `page`.

### 5.4 기대 건수

| 항목 | 값 | 성격 |
|---|---|---|
| 읽은 줄 | 395 | 꼭 맞아야 함 |
| 사건이 아닌 줄 | 3 | 꼭 맞아야 함 |
| 두 사건으로 나뉜 줄 | 4 | 꼭 맞아야 함 |
| 겹쳐서 줄어든 사건 | 5 | 꼭 맞아야 함 |
| 남은 사건 | 391 (= 395 − 3 + 4 − 5) | 꼭 맞아야 함 |
| 그중 변경·정정 | 67 | 시제품 값 |
| 월까지만 아는 사건 | 67, 연도만 1 | 시제품 값 |
| 사건이 없는 사업 | 0 | 꼭 맞아야 함 |
| 사건이 가장 많은 사업 | c-27032, 26건 | 꼭 맞아야 함 |
| 가장 늦은 날짜 | 2026-11-30 (c-26010 사업시행계획인가) | 꼭 맞아야 함 |

종류별(시제품 값. `*` 는 변경): basic-plan 29 / 5*, candidate-selected 7, plan-requested 7 / 1*, rights-base-date 5, public-review 7, committee-review 28, lead-district-selected 4, lead-district-designated 4, preliminary-survey 8, diagnosis-requested 4, diagnosis-started 4, safety-diagnosis 8, zone-designated 32 / 26*, area-plan-approved 2 / 2*, promotion-committee-approved 11, association-established 22 / 1*, developer-designated 13, residents-council-approved 5, developer-agreement 3, contractor-selected 12, contractor-terminated 1, project-plan-approved 26 / 25*, management-plan-approved 13 / 7*, relocation-started 7, relocation-completed 3, demolition-permitted 2, demolition-started 2, demolition-reported 1, demolition-completed 1, construction-started 12, general-sale 4, quality-check 1, partial-completion 7, pre-completion-use 1, completion-approved 12, move-in 2, transfer-notice 5, other 9.

「시제품 값」은 설계 때 위 규칙을 그대로 돌려 본 결과다. 구현 결과가 다르면 어느 줄에서 갈렸는지 대조하고, 규칙표대로 한 쪽이 맞다. 규칙표가 틀렸으면 이 문서를 고치고 `docs/decisions.md` 에 남긴 뒤 `qa/baseline.json` 을 바꾼다.

### 5.5 C 밖의 사건

| 묶음 | 만드는 사건 |
|---|---|
| 리모델링 7 (RM) | association-established, project-plan-approved, construction-started. 표에 있는 칸만. 모두 month, `source: 'RM'`, `grade: 'page'` |
| 분당 2026년 선정 5 (N2) | committee-review, `result: 'passed'`, `date: '2026-12-14'`(도시계획위원회 심의일), `reportedOn: '2026-12-15'`, `grade: 'bulletin'`. 선정일(2026-09-29)은 신문 기사에만 있어 싣지 않는다 |
| G 에만 있는 예정구역 7 | basic-plan, 날짜는 `정비예정구역고시일자`(7건 모두 2019-05-27), `planRef: '2030'`, `grade: 'dataset'` |

**G 의 날짜 열은 사건으로 쓰지 않는다.** `조합설립인가일자` 칸에 사업시행인가 날짜가 들어 있는 행이 여럿이다. 산성(G 2019-04-15 = C 사업시행계획인가, C 조합 설립은 2016-05-17), 은행주공(G 2022-07-29 = C 사업시행계획인가 2022-07, C 조합설립인가는 2018-07), 신흥주공(G 2015-07-24 = C 사업시행계획인가, C 조합설립인가는 2013-09-28), 조합이 없는 LH 시행 구역인 금광1·중1·신흥2(G 2009-12-04 = C 사업시행인가 고시)에서 확인했다. `정비구역지정예정일자` 는 2028-12-31 같은 예정값이다. G 에서는 면적, 기존 준공연도, 기존 세대수, 계획·임대 세대수, 사업시행자, 위치만 쓴다.

## 6. 현재 단계 판정

1. **쓸 사건**: 날짜가 기준일(`asOf`) 이하이고, `planned` 가 아니고, `change` 가 없고, 4절 표에서 그 사업의 방식에 있는 칸으로 가는 사건. 날짜가 없는 사건(`date: null`)은 `reportedOn` 이 기준일 이하이면 쓴다.
2. **현재 칸** = 쓸 사건이 닿은 칸 가운데 칸 순서가 가장 뒤인 것. 날짜가 가장 늦은 사건이 아니다. 수진2 생활권은 가장 늦은 일이 정비구역 지정(2026-08-31)이지만 현재 칸은 추진위원회 승인이다. 화면에는 「현재 단계」와 「최근 일」을 따로 보여 준다.
3. **건너뛴 칸**: 현재 칸보다 앞인데 사건이 없는 칸은 `no-record`(「날짜 자료 없음」)이다. 하지 않았다는 뜻으로 쓰지 않는다.
4. **재건축 진단**: 결과가 `maintain` 이거나 현지조사가 `survey-not-needed` 이면 `diagnosis` 칸에 닿지 않는다. 가장 최근 결과를 `stage.diagnosis` 에 두고 화면에 그대로 보여 준다(삼익금광: 2022-06 현지조사 「안전진단 불필요」). 이것만으로 사업이 멈췄다고 적지 않는다.
5. **상태 `status`**
   - `completed`: 현재 칸이 `completion` 또는 `transfer`.
   - `halted`: zone-cancelled 가 있고 그 뒤에 변경이 아닌 새 zone-designated(관리지역은 area-plan-approved)가 없다. 시행자 지정과 변경 고시로는 풀리지 않는다. designation-cancelled 는 멈춤이 아니다(4절). 51건에는 없다(성호시장의 「시행자 지정 취소」는 미루는 12건 쪽이다).
   - `unknown`: 사건이 하나도 없다(v1 자료에는 없다). 지도·목록에 「단계 자료 없음」.
   - 그 밖은 `active`.
6. **예정일**: 원천에 「예정」이라고 적혔거나 날짜가 기준일보다 뒤면 `planned`. 단계를 올리지 않는다. 예정일이 지났는데 실적 사건이 없으면 「예정일 지남 · 실적 확인 안 됨」이라고만 적는다. 싣는 51건의 이력에는 예정 문구가 없다.
7. **변경 고시**: 타임라인의 그 칸 아래에 「변경 n회」로 접어 두고 펼치면 날짜가 나온다. 단계에는 영향이 없다.
8. **시공자 해지·교체, 분양, 품질점검, 입주**: 단계에 영향이 없다. 타임라인에만 보인다.
9. **오래된 기록**: 마지막 사건이 3년 넘게 지났고 완료가 아니면 「마지막 기록 YYYY-MM」을 눈에 띄게 적는다(상대원2: 2022-07 이주 개시 뒤 기록 없음). 지연·중단이라고 판정하지 않는다(설계 판단: 기간 추정과 지연 판정은 하지 않는다).
10. **부분 준공**: `construction` 칸에 머문다. 준공인가·공사완료 고시가 있어야 `completion`.

### 큰 단계별 기대 건수

| 큰 단계 | C 51건 | 전체 70건 |
|---|---|---|
| plan | 5 | 17 |
| zone | 3 | 3 |
| body | 17 | 18 |
| approval | 12 | 15 |
| works | 5 | 8 |
| done | 9 | 9 |
| 단계 자료 없음 | 0 | 0 |

현재 칸별(70건): plan 13, diagnosis 4, zone 3, committee 5, association 2, developer 7, council 1, review 3, project-plan 14, management-plan 1, relocation 3, construction 5, completion 4, transfer 5, 없음 0.

타임라인의 「기본계획 반영」 날짜는 기본계획 고시(변경 포함) 사건을 먼저 쓴다. 정비계획 입안 요청은 그 밖의 일이다.

다른 공식 글에서 확인한 사건은 `data/curated/added-events.json` 에 주소와 함께 적는다(지금 신흥3 시공자 선정 1건, 원천 `N3`, 비전성남 2026-02-24).

## 7. 원천끼리 다를 때

| 일 | 처리 |
|---|---|
| 단계 | C 를 쓴다. M·G 가 C 보다 **앞 단계**이고 기준일이 C 의 해당 사건보다 이르면 시차로 보고 충돌로 적지 않는다(수진1: C 관리처분계획인가 2026-06-15, M 사업시행인가·기준 2026-05-18). M·G 가 C 보다 **뒤 단계**면 `conflicts` 에 적고 화면에 「자료마다 다름」 |
| 계획 세대 | C → M → G 순으로 먼저 있는 값을 쓰고 나머지는 `alternates`. 차이가 1% 를 넘으면 `conflicts`. 신흥1: M 3,754 / G 4,148(C 에는 없음) → M 을 보이고 G 를 함께 적는다. 상대원2: C 5,090(분양 4,470 + 임대 620) / M 4,885 |
| 면적 | C 를 쓴다. 차이가 1% 를 넘으면 `conflicts`. 상대원3: C 450,470㎡ / G 427,629㎡ |
| 위치 | 원천끼리 다르고 다른 자료로 가릴 수 없으면 등급을 `dong` 으로 두고 `note: 'source-location-conflict'`, `conflicts` 에도 적는다. 수진1: 시청 「수정로342번길 15-10 일원」은 산성 재개발과 글자까지 같고 산성동의 길이라, 경기도 지번 「수진동 963」을 쓴다(`shown: 'G'`, 연결표의 `addressFrom`). 산성은 시청 주소와 G 지번이 모두 산성동이라 시청의 골목길에 점을 둔다. 태평3: C 「태평동 4085번지」 / G 「태평동 4580」. 성남동 현대는 C 3121 / G 3120 으로 다르지만 R 과 O 의 주소가 C 와 맞아 충돌로 적지 않는다. C 가 동만 적은 곳(신흥1·신흥3 등)은 G 의 지번을 `address.lot` 에 담고 출처를 G 로 적는다 |
| 준공 여부 | 단대 주거환경관리: C 는 2016년부터 「지속 추진」, G 는 사업단계 「준공」. C 를 따라 `zone` 으로 두고 `conflicts` 에 적는다 |
| 이름 | 화면 이름은 연결표(`data/curated/project-overrides.json`)의 짧은 이름, `officialName` 은 원천 그대로 |

어느 쪽이 맞는지 가려서 고쳐 쓰지 않는다. 둘 다 출처·기준일과 함께 보여 준다.

## 8. 위치

### 8.1 가진 자료로 할 수 있는 것

(8.7 에서 지번 좌표 자료 J 가 더해졌다. 아래는 그 전의 판단이다.) 지번이나 도로명을 좌표로 바꿔 주는 자료가 없다. C·M·G·A·R 어디에도 좌표가 없고, R 에는 필지번호(PNU)만 있다. 열쇠 없이 쓸 수 있는 것은 다음 넷이다.

| 길 | 방법 | 실제로 되는 정도 |
|---|---|---|
| 단지 이름 | 지번 → R·A 의 단지 이름 → O 의 주거단지 면 | 아파트 단지형만. 단독·다세대 재개발구역은 면이 없다(공사장 면 「상대원2구역」 하나) |
| 주소가 붙은 건물 | R 의 도로명주소 = O 건물의 `addr:street` + `addr:housenumber` | O 아파트 동 3,396 중 주소 태그는 528 |
| 짧은 골목길 | 원천의 도로명, 또는 지번이 정확히 같은 R 행의 도로명 → B 의 도로 선 | 길 전체가 500m 상자 안에 드는 「○○번길」만. 큰길(수정남로 2.0km, 논골로 1.2km)은 버린다 |
| 기준 시설 | 원천 위치 글에 적힌 시설(「성남여중 서측」「단대오거리 남측」) → B 의 장소 점 | 2건 |

나머지는 법정동까지만 안다.

### 8.2 등급

| 등급 | 뜻 | 어림 오차 | 붙는 방법 |
|---|---|---|---|
| `outline` | 단지 윤곽을 참고로 그릴 수 있다. **법정 정비구역 경계가 아니다** | 단지 울타리 수준 | complex, complex-group |
| `point` | 사업지 안이나 바로 옆의 한 점 | 250m 안팎 | complex-center, building, buildings, street, landmark |
| `dong` | 법정동까지만 | 동 크기 | dong |
| `none` | 동도 모름 | | (70건에는 없다) |

### 8.3 규칙

1. 연결은 `data/curated/location-links.json` 에 사람이 적는다. 이름 비슷함만으로 프로그램이 잇지 않는다(O 에는 이름에 「현대」가 든 단지 면이 아홉 곳이 넘고, 「성지아파트」는 상대원동과 분당에 하나씩 있다).
2. `complex`: 사업 이름이 단지 이름이고, 원천 지번이 R·A 의 그 단지 지번과 같고, O 면의 이름과 법정동이 맞을 때. 리모델링처럼 단지 번호까지 이름이 맞으면 지번 대조 없이 잇는다.
3. **면적 검사**: 원천 구역 면적이 있으면 O 면 넓이 합계 ÷ 원천 면적이 0.60~1.25 여야 `outline` 이다. 벗어나면 `complex-center`(점)로 낮추고 `note: 'area-mismatch'`.
4. `complex-group`(특별정비구역처럼 여러 단지 묶음): 마을 이름이 같은 O 면을 모두 묶고 면적 검사를 통과해야 한다. 원천에 면적이 없으면 `complex-center`, `note: 'no-area-in-source'`.
5. `street`: 도로 선들의 둘레 상자 대각선이 500m 이하일 때만. 기준점은 가장 긴 선의 가운데 꼭짓점.
6. `landmark`: 기준점은 그 시설의 점. 화면에 「성남여자중학교 서쪽」처럼 방향을 글로 적는다. 점을 방향 쪽으로 옮기지 않는다.
7. 행정동으로만 적힌 곳(「신흥1동 일원」「금광2동 일원」)은 숫자를 뗀 법정동으로 두고 `note: 'admin-dong-only'`.
8. 좌표를 지어내지 않는다. 구역 면적만큼의 원, 건물 묶음의 볼록 껍질, 점 둘레 완충 면을 만들지 않는다.
9. `buildingIds` 는 `outline` 에만 준다. 건물 윤곽의 중심이 단지 면 안에 드는 건물이다.

### 8.4 실제 비율

> 지번 좌표를 찾기 전의 셈이다. 지금 값은 8.7: outline 19 · point 48 · dong 3.

| 등급 | C 51건 | 전체 70건 | 완료를 뺀 61건 |
|---|---|---|---|
| outline | 9 (18%) | 19 (27%) | 18 |
| point | 15 (29%) | 18 (26%) | 14 |
| dong | 27 (53%) | 33 (47%) | 29 |
| none | 0 | 0 | 0 |

방법별(70건): complex 17, complex-group 2, complex-center 5, building 1, buildings 1, street 9, landmark 2, dong 33. 윤곽 19건이 쓰는 O 단지 면은 31개다(단일 단지 17건에 18개, 양지마을 8개, 샛별마을 5개).

유형별로 보면 차이가 크다. 재건축 15건은 outline 10·point 3·dong 2, 리모델링 7건은 outline 5·dong 2 인데, **재개발 19건은 outline 2·point 5·dong 12, 가로주택 14건은 point 3·dong 11 이다.** 신흥1·신흥3·태평3·상대원3·산성과 2026년 지정 생활권 4곳처럼 지금 움직이는 큰 재개발구역이 거의 다 동 단위다. 화면은 이 사실을 숨기지 않는다(DESIGN.md 4절).

면적 검사 결과(O 면 넓이 ÷ 원천 면적): 은행주공 0.91, 미도 0.96, 성지·궁전 1.09, 삼익금광 0.80, 은행동 현대 0.95, 단대 0.79, 상대원2 1.05, 양지마을 0.87, 샛별마을 0.77, 선경상대원2차 0.95, 청구 0.89, 황송마을 1.09, 두산 1.04, 한신 0.96 → 통과. 중3(롯데캐슬) 0.58, 선경논골 1.84 → 탈락, 점으로 낮춤.

동 등급 33건이 모이는 동(`dongs.json` 의 `count`): 금광동 8, 상대원동 3, 신흥동 3, 중앙동 3, 하대원동 3, 정자동 3, 산성동 2, 태평동 2, 서현동 2, 수진동 1, 단대동 1, 양지동 1, 이매동 1. 13개 동, 합 33.

### 8.5 등급을 올리는 길 (v1 밖)

| 길 | 필요한 것 | 올라가는 정도 | 공개 저장소 |
|---|---|---|---|
| 국토부 정비구역 SHP(브이월드 dsId 30335) | 소유자 로그인 | 법정 경계. 2026년 지정분이 들어 있는지는 받아 봐야 안다 | 비영리·변경금지 → `data/local/` 에만 |
| 도로명주소 위치정보 자료(행정안전부) 또는 주소 좌표 변환 | 받는 조건과 재배포 조건을 **확인하지 못했다** | 지번에 건물이 있으면 point 로 | 조건 확인 뒤 판정 |
| 고시문의 지번 목록 + 연속지적 | 고시문은 사람이 내려받아야 하고 지적 도형은 로그인·키 | 법정 경계에 가깝게 | 확인 필요 |
| 성남시에 정비구역 공간자료 제공 신청 | 소유자 | 공개 가능한 경계 | 받은 조건대로 |
| O 의 관계형 면(멀티폴리곤) 다시 받기 | 없음(Overpass, 열쇠 없음) | 신흥2(산성역 자이푸르지오)를 point → outline 으로. 지금 파일은 관계 3개의 꼭짓점이 빠져 있다 | 커밋 |

변환 스크립트는 `data/local/` 에 파일이 있으면 그것을 먼저 쓰는 구조로 둔다. 다만 로컬 전용 자료에서 나온 도형·좌표는 `public/data` 에 넣지 않고 `public/data-local/`(커밋 제외)로 내보낸다.

### 8.7 개정(2026-12-23): 지번 좌표

메인 세션이 [location-sources.md](research/location-sources.md) 를 보고 정했다. 8.1·8.2·8.4 와 다르면 이 절과 8.6 표가 우선한다.

- 새 원천 `J`: `data/source/jibun-location/`. 소상공인시장진흥공단 상가정보와 성남시 시설물 자료의 지번·좌표. 모두 이용허락범위 제한 없음. 커밋한다.
- `lot` 17건: 대표 지번과 같은 필지의 좌표. `lot-near` 14건: 가까운 지번들로 어림. 잰 오차 p90 이 250m 이하인 것만 올리고 `lotError` 를 싣는다.
- 두 방법 모두 **대표 지번 근처의 점이고 구역 중심이 아니다.** 화면은 「대표 지번 위치」와 「근처 지번으로 어림한 위치」로 구분해 적는다.
- `dong` 에 남는 3건: 도환중1(p90 542m), 양지동 379(p90 280m), 금광2 도심복합(지번 없음).
- 태평3 은 C 4085 / G 4580 이 다르지만 두 추정점이 184m 떨어져 어림 오차 안이다. C 의 지번으로 점을 두고 `conflicts` 는 그대로 보여 준다.
- 분당 17·22·38구역의 단지 구성은 세대수 합으로 고른 추정이다. 세대수가 가장 많은 단지의 지번에 점을 두고 `note: 'composition-inferred'`, 화면에 「단지 구성은 추정」을 적는다.
- 23구역은 서현동과 분당동에 1.7km 떨어져 나뉜 결합 구역이다. 평균 내지 않는다. 서현동 92 에 점을 두고 `note: 'split-site'`, 분당동 113 은 글로 적는다.
- 감사([audit-data.md](research/audit-data.md)) 뒤 고침: 산성은 골목길 점, 수진1 은 수진동 963 어림 점(조사표에 없어 `scripts/data/lots.ts` 가 같은 방법으로 구한다. p50 85m, p90 137m, 표본 122), 태평동 1824 관리지역은 지번 점.
- 전체 70건: outline 19 · point 48 · dong 3. 동 표지는 중앙동·양지동·금광동에 1건씩.

### 8.6 70건 기준표

검사에 그대로 쓴다. 칸: id, 화면 이름, 유형, 방식, 구·동, 현재 칸, 큰 단계, 위치 등급, 방법, 연결(O 의 way 번호·도로 이름·시설).

| id | 화면 이름 | 유형 | 방식 | 구·동 | 현재 칸 | 큰 단계 | 등급 | 방법 | 연결 |
|---|---|---|---|---|---|---|---|---|---|
| `c-385991` | 산성 생활권 | redevelopment | association | 수정구 산성동 | committee | body | point | lot-near | 산성동 74 |
| `c-385990` | 상대원1·3 생활권 | redevelopment | association | 중원구 상대원동 | committee | body | point | lot | 상대원동 817 |
| `c-385989` | 단대 생활권 | redevelopment | association | 수정구 단대동 | committee | body | point | street | 논골로47번길 |
| `c-385988` | 태평2·4 생활권 | redevelopment | association | 수정구 태평동 | committee | body | point | lot-near | 태평동 1180 |
| `c-385974` | 수진2 생활권 | redevelopment | association | 수정구 수진동 | committee | body | point | lot-near | 수진동 3603 |
| `c-385971` | 금광2 도심복합 | urban-complex | public | 중원구 금광동 | council | body | dong | dong | – |
| `c-27033` | 신흥1 | redevelopment | public | 수정구 신흥동 | project-plan | approval | point | lot | 신흥동 4900 (G) |
| `c-27032` | 신흥2 | redevelopment | public | 수정구 신흥동 | completion | done | point | buildings | 이름 「산성자이푸르지오」 동 |
| `c-27031` | 신흥3 | redevelopment | public | 수정구 신흥동 | developer | body | point | lot-near | 신흥동 2890 (G) |
| `c-27030` | 태평3 | redevelopment | public | 수정구 태평동 | developer | body | point | lot-near | 태평동 4085 |
| `c-27029` | 수진1 | redevelopment | public | 수정구 수진동 | management-plan | approval | point | lot-near | 수진동 963 (G) |
| `c-27028` | 산성 | redevelopment | association | 수정구 산성동 | construction | works | point | street | 수정로342번길 |
| `c-27026` | 미도아파트 | reconstruction | association | 수정구 단대동 | diagnosis | plan | outline | complex | way 1567501604 |
| `c-27025` | 신흥주공 | reconstruction | association | 수정구 신흥동 | transfer | done | point | lot | 신흥동 6951 (G) |
| `c-27006` | 단대 주거환경관리 | residential-environment | public | 수정구 단대동 | zone | zone | point | street | 산성대로383번길 |
| `c-27005` | 중1 | redevelopment | public | 중원구 중앙동 | transfer | done | point | lot-near | 중앙동 2979 (G) |
| `c-27004` | 금광1 | redevelopment | public | 중원구 금광동 | transfer | done | point | street | 광명로300번길 |
| `c-27003` | 상대원2 | redevelopment | association | 중원구 상대원동 | relocation | works | outline | complex | way 1431055756 |
| `c-27002` | 상대원3 | redevelopment | public | 중원구 상대원동 | developer | body | point | lot | 상대원동 2780 |
| `c-27001` | 은행주공 | reconstruction | association | 중원구 은행동 | relocation | works | outline | complex | way 240482776 |
| `c-26048` | 성지·궁전 | reconstruction | association | 중원구 상대원동 | relocation | works | outline | complex | way 240976297, 240976295 |
| `c-26018` | 도환중1 | redevelopment | association | 중원구 중앙동 | construction | works | dong | dong | – |
| `c-26017` | 도환중2 | redevelopment | association | 중원구 중앙동 | association | body | point | lot | 중앙동 196 (G) |
| `c-26016` | 삼익상대원 | reconstruction | association | 중원구 상대원동 | diagnosis | plan | point | street | 사기막골로31번길 |
| `c-26015` | 삼익금광 | reconstruction | association | 중원구 금광동 | plan | plan | outline | complex | way 240829726 |
| `c-26014` | 성남동 현대 | reconstruction | association | 중원구 성남동 | diagnosis | plan | point | building | way 468206327 |
| `c-26013` | 단대 | redevelopment | public | 수정구 단대동 | transfer | done | outline | complex | way 240819359 |
| `c-26012` | 중3 | redevelopment | public | 중원구 중앙동 | completion | done | point | complex-center | way 240829727 |
| `c-26011` | 은행2 | residential-environment | public | 중원구 은행동 | completion | done | point | street | 은행로37번길 |
| `c-26010` | 단대동 53-1 | street-housing | association | 수정구 단대동 | project-plan | approval | point | lot-near | 단대동 53-1 |
| `c-26009` | 삼두·은영 | street-housing | association | 중원구 하대원동 | completion | done | point | lot-near | 하대원동 120-1 |
| `c-26008` | 하대원동 220-1 | street-housing | association | 중원구 하대원동 | project-plan | approval | point | lot-near | 하대원동 220-1 |
| `c-26007` | 금광동 3335 | street-housing | association | 중원구 금광동 | project-plan | approval | point | lot-near | 금광동 3335 |
| `c-26006` | 금광동 3289 | street-housing | association | 중원구 금광동 | project-plan | approval | point | lot-near | 금광동 3289 |
| `c-26005` | 금광동 4232 | street-housing | association | 중원구 금광동 | project-plan | approval | point | lot | 금광동 4232 |
| `c-26004` | 금광동 3936-1 | street-housing | association | 중원구 금광동 | project-plan | approval | point | lot-near | 금광동 3936-1 |
| `c-26003` | 금광동 4246 | street-housing | association | 중원구 금광동 | project-plan | approval | point | street | 산성대로396번길 |
| `c-26002` | 금광동 2950 | street-housing | association | 중원구 금광동 | project-plan | approval | point | lot | 금광동 2950 |
| `c-26001` | 금광동 4071 | street-housing | association | 중원구 금광동 | project-plan | approval | point | lot | 금광동 4071 |
| `c-17054` | 양지동 427 | street-housing | association | 수정구 양지동 | review | body | point | street | 산성대로527번길 |
| `c-17053` | 금광동 4022 | street-housing | association | 중원구 금광동 | project-plan | approval | point | lot-near | 금광동 4022 |
| `c-17052` | 양지동 379 | street-housing | association | 수정구 양지동 | review | body | dong | dong | – |
| `c-17051` | 하대원동 111-7 | street-housing | association | 중원구 하대원동 | review | body | point | street | 둔촌대로190번길 |
| `c-17050` | 태평동 1824 관리지역 | management-area | public | 수정구 태평동 | zone | zone | point | lot | 태평동 1824 |
| `c-14004` | 중앙동 1644 관리지역 | management-area | public | 중원구 중앙동 | zone | zone | point | landmark | 단대오거리(역) 남쪽 |
| `c-14003` | 23구역 시범단지2·장안타운4 | special-zone | public | 분당구 서현동 | developer | body | point | lot | 서현동 92 (분당동 113 은 글로) |
| `c-14002` | 6구역 목련마을1·5 | special-zone | public | 분당구 야탑동 | developer | body | point | complex-center | way 968406393 |
| `c-14001` | 32구역 양지마을 | special-zone | public | 분당구 수내동 | developer | body | outline | complex-group | way 473594245, 473594246, 473595457, 473595458, 476859539, 476859540, 476859541, 1376904945 |
| `c-13074` | 31구역 샛별마을·분당동5 | special-zone | public | 분당구 분당동 | developer | body | outline | complex-group | way 472294301, 472309885, 478603024, 478610799, 986882702 |
| `c-13073` | 은행동 현대 | reconstruction | association | 중원구 은행동 | diagnosis | plan | outline | complex | way 238973943 |
| `c-13072` | 하대원동 119 | small-scale | association | 중원구 하대원동 | transfer | done | point | lot | 하대원동 119 |
| `n-bd17` | 17구역 이매촌1 | special-zone | undecided | 분당구 이매동 | plan | plan | point | lot | 이매동 100 (구성 추정) |
| `n-bd22` | 22구역 시범단지1 | special-zone | undecided | 분당구 서현동 | plan | plan | point | lot | 서현동 91 (구성 추정) |
| `n-bd33` | 33구역 파크타운 | special-zone | undecided | 분당구 수내동 | plan | plan | point | complex-center | way 476875401, 476884854, 476887056, 476909667, 1376904946, 1376904947 |
| `n-bd34` | 34구역 푸른마을 | special-zone | undecided | 분당구 수내동 | plan | plan | point | complex-center | way 476925344, 476931356, 477264788, 478583024 |
| `n-bd38` | 38구역 한솔마을2 | special-zone | undecided | 분당구 정자동 | plan | plan | point | lot | 정자동 110 (구성 추정) |
| `r-hansol5` | 한솔마을5단지 | remodeling | association | 분당구 정자동 | project-plan | approval | outline | complex | way 468719744 |
| `r-mujigae4` | 무지개마을4단지 | remodeling | association | 분당구 구미동 | construction | works | outline | complex | way 469428744 |
| `r-neuti3` | 느티마을3단지 | remodeling | association | 분당구 정자동 | construction | works | point | lot | 정자동 88 (R) |
| `r-neuti4` | 느티마을4단지 | remodeling | association | 분당구 정자동 | construction | works | point | lot | 정자동 90 (R) |
| `r-maehwa1` | 매화마을1단지 | remodeling | association | 분당구 야탑동 | project-plan | approval | outline | complex | way 428920280 |
| `r-maehwa2` | 매화마을2단지 | remodeling | association | 분당구 야탑동 | project-plan | approval | outline | complex | way 985404356 |
| `r-hansol6` | 한솔마을6단지 | remodeling | association | 분당구 정자동 | association | body | outline | complex | way 468707984 |
| `g-seonkyung2` | 선경상대원2차 | reconstruction | association | 중원구 상대원동 | plan | plan | outline | complex | way 240972968 |
| `g-cheonggu` | 청구아파트 | reconstruction | association | 수정구 신흥동 | plan | plan | outline | complex | way 770394947 |
| `g-ilseong` | 일성아파트 | reconstruction | association | 중원구 상대원동 | plan | plan | point | lot | 상대원동 178-6 (G) |
| `g-hwangsong` | 시영(황송마을) | reconstruction | association | 중원구 금광동 | plan | plan | outline | complex | way 240972971 |
| `g-doosan` | 두산아파트 | reconstruction | association | 수정구 신흥동 | plan | plan | outline | complex | way 240577847 |
| `g-hanshin` | 한신아파트 | reconstruction | association | 수정구 신흥동 | plan | plan | outline | complex | way 770394951 |
| `g-nongol` | 선경논골 | reconstruction | association | 수정구 단대동 | plan | plan | point | complex-center | way 240924121 |
- `c-` 뒤 숫자는 시청 페이지 번호다(`https://www.seongnam.go.kr/ct-pm11030403/<번호>`).
- c-27032(신흥2)의 연결은 이름이 「산성자이푸르지오」로 시작하는 O 아파트 동들의 둘레 상자 중심이다. C 위치 글에 「(산성역자이푸르지오)」가 적혀 있다.
- c-26014(성남동 현대)는 R 의 도로명주소 「둔촌대로 193」과 O 건물 주소 태그가 같다.
- c-26013(단대)은 R 에서 「산성대로437번길 7」= 단대푸르지오, c-26012(중3)는 「희망로 415」= 롯데캐슬.
- c-14002(목련마을)는 지번 「야탑동 173」= R 의 대원빌라(1단지) 하나만 근거가 있어 그 면의 중심점만 쓴다.
- n-bd33·n-bd34 는 마을 이름이 같은 단지 면들의 둘레 상자 중심이다. 원천에 면적이 없어 윤곽은 그리지 않는다.
- g-seonkyung2 는 O 이름이 「선경아파트」지만 R 의 지번 「상대원동 279-1」= 선경2차 2,510세대와 면적 검사(0.95)로 이었다.
- 연결표의 way 번호가 O 파일에 없으면 변환을 멈춘다. O 를 새로 받으면 번호가 바뀔 수 있다.

## 9. 빈 값

| 상황 | 저장 | 화면 글 |
|---|---|---|
| 원천에 칸이 없거나 비었다 | `{ state: 'missing', reason: 'not-in-source' }` | 「자료 없음」 |
| 아직 그 단계가 아니다(계획 세대, 준공일) | `not-yet` | 「아직 정해지지 않음」 |
| 그 유형에 없는 항목(리모델링의 관리처분) | `not-applicable` | 칸을 보이지 않는다 |
| 있을 수 있으나 받지 않았다(분당 구역 면적) | `not-collected` | 「받지 않은 자료」 |
| 원천 값이 0 | 0 으로 두지 않고 `not-in-source` 로 바꾸고 변환 기록에 남긴다 | 「자료 없음」 |
| 타임라인에서 사건이 없는 앞 칸 | `no-record` | 「날짜 자료 없음」 |

- `null`·빈 문자열·0 을 「없음」의 뜻으로 섞어 쓰지 않는다. 숫자 칸은 언제나 `Maybe<number>` 다.
- 합계를 만들 때 `missing` 은 0 으로 더하지 않는다. 합계 옆에 「n곳은 자료 없음」을 적는다.
- G 의 빈 문자열 칸, C 의 빈 `scale`·`developer`, C 의 「2024. 10. ~ 미정」은 모두 `not-in-source` 또는 `not-yet` 다.

### C 의 규모 글 읽기

`scale` 은 줄마다 모양이 다르다. 실제로 나온 것과 읽는 법.

| 실제 글 | 담는 곳 |
|---|---|
| `용적률 250%이하` · `용적율 249.6%` · `용적율 249.9%,` | farLimit 250 / 249.6 / 249.9. 빗금으로 둘인 `365%이하/325%이하` 는 결합구역의 두 값이므로 둘 다 싣는다(둘째는 `alternates`) |
| `분양(세대) 3,962` · `분양 1,999세대` · `분양 4,089세대` | units.sale |
| `임대(세대) 812` · `임대 412세대` | units.rental |
| `계획세대수 117(공동주택)` · `계획세대수: 250(공동주택)` · `계획세대수 2,475세대` · `계획세대 117세`(글이 잘림) | units.planned |
| `계획세대수 5,670세대/379세대(총 6,049세대)` | units.planned 6049(「총」 값) |
| `공급규모: 2,380호` · `공급규모 2,000호` | units.planned |
| `주거용 오피스텔 240실` | units.officetel |
| `건폐율 …`, `용도지역 …`, `상가 …㎡`, `주택건설용지 …㎡` 등 | v1 은 싣지 않는다 |

- 분양과 임대가 다 있고 계획 합계가 없으면 `planned = sale + rental` 로 만들고 `source: 'C'` 를 붙인다(산성 3,066 + 421 = 3,487, M·G 와 같다). 오피스텔은 더하지 않는다.
- 면적: `58,403㎡`, `210,290.5㎡`, 단위 없는 `7,424.5`(c-26007) → 숫자. 괄호가 딸린 값은 앞 숫자만.

### 세대수 기대값(표본 검사용)

| 사업 | 값 |
|---|---|
| c-27001 은행주공 | existing 2,111(G) · planned 3,198(M, G 같음) |
| c-27003 상대원2 | existing 6,075(G) · planned 5,090(C) · sale 4,470 · rental 620 · alternates M 4,885 · conflict |
| c-27033 신흥1 | existing 5,709(G) · planned 3,754(M) · alternates G 4,148 · conflict |
| c-14003 23구역 | planned 6,049(C) |
| c-26018 도환중1 | sale 1,972 · officetel 240 · existing 1,345(G) |
| n-bd34 푸른마을 | unspecified 2,598(N2). A 의 「푸른마을신성벽산쌍용」 세대수도 2,598 이라 계획인지 기존인지 가리지 못했다 |
| r-hansol5 | 세대수 모두 `not-in-source` |

분당 2026년 선정 5구역의 N2 세대수 합은 13,429 다(1,734 + 4,200 + 3,025 + 2,598 + 1,872).

## 10. 정책·제도 자료

`data/curated/policies.json`. 값은 `docs/research/data-sources.md` 4절에서 옮긴다. 거기 없는 조문 번호는 적지 않는다.

| id | 종류 | 이름 | 날짜 | 잇는 사업 |
|---|---|---|---|---|
| `law-urban-renewal` | law | 도시 및 주거환경정비법 | 현행 시행 2026-07-01 | 유형 규칙: 재개발 19 + 재건축 15 + 주거환경 2 = 36 |
| `law-old-town` | law | 노후계획도시 정비 및 지원에 관한 특별법 | 현행 시행 2026-08-04 | 유형 규칙: 특별정비 9 |
| `law-small-scale` | law | 빈집 및 소규모주택 정비에 관한 특례법 | 현행 시행 2026-07-01 | 유형 규칙: 가로주택 14 + 소규모 1 + 관리지역 2 = 17 |
| `law-public-housing` | law | 공공주택 특별법 | 현행 시행 2026-09-08 | 유형 규칙: 도심복합 1 |
| `law-housing` | law | 주택법 | 현행 시행 2026-09-08(법률 제21902호) | 유형 규칙: 리모델링 7 |
| `ordinance-seongnam` | ordinance | 성남시 도시 및 주거환경정비에 관한 조례 | 현행 시행 2026-09-28 | 유형 규칙: 재개발 19 + 재건축 15 + 주거환경 2 = 36(노후·불량 건축물 기간 표를 보여 준다) |
| `plan-2030` | plan | 2030 성남시 도시·주거환경정비기본계획 | 2019-05-27 고시, 2024-08-19 변경 | 사건에 `planRef: '2030'` 이 있는 17건(confirmed). 시청 이력 10 + 경기도 자료의 예정구역 7 |
| `plan-2035-old-town` | plan | 2035 성남시 노후계획도시정비기본계획 | 2025-06-09 고시 | 지정된 4건(confirmed) + 2026년 선정 5건(review) |
| `program-lead-district` | program | 분당 선도지구 | 2024-11-28 선정 | 4건(confirmed) |
| `program-life-zone` | program | 생활권계획 정비사업 | 2024-08-19(2030 계획 변경) | 생활권 5건 + 은행동 현대(이력에 「생활권계획 대상구역 포함」) = 6건(confirmed) |
| `program-small-area` | program | 소규모주택정비 관리지역 | 2021-04-29 후보지 선정 | 2건(confirmed) |
| `program-remodeling-support` | program | 성남시 리모델링 공공지원 | 날짜 `not-collected` | 7건(confirmed, source-list) |
| `program-urban-complex` | program | 도심 공공주택 복합사업 | 날짜 `not-collected` | 1건(confirmed) |

- 13개(법 5, 조례 1, 계획 2, 사업 방식 5). 연결은 유형 규칙 106(36 + 9 + 17 + 1 + 7 + 조례 36) + 그 밖 46(17 + 9 + 4 + 6 + 2 + 7 + 1) = **152개**.
- `plan-2030` 의 17건: c-385991, c-385990, c-385989, c-385988, c-385974, c-27033, c-27031, c-27030, c-27029, c-27002(source C), g-seonkyung2, g-cheonggu, g-ilseong, g-hwangsong, g-doosan, g-hanshin, g-nongol(source G). 계획 연결은 사건의 원천을 가리지 않고 `planRef` 로 잇고, 연결의 `source` 는 그 사건의 원천이다.
- 새로 싣는 조문은 국가법령정보센터에서 시행일과 조문을 직접 본 것만이다. 2026-12-24 에 본 것: 노후계획도시 특별법 제18조의2·제19조, 도시정비법 제26조·제47조, 공공주택 특별법 제40조의7·제40조의8·제40조의13, 주택법 제11조·제66조·제68조(현행 본문, 시행 2026-09-08)와 제15조, 주택법 시행령 제27조(시행 2026-11-24), 성남시 조례 제1조·제3조·제5조·제37조·제38조.
- 국가 주택공급 대책(더주택이 다루는 9·7, 1·29, 8·13 대책)과 성남 사업의 연결은 v1 에 넣지 않는다. 우리 원천에 근거가 없고, 더주택의 연결값을 옮기면 안 된다.
- 도시·주거환경정비 「2035」 기본계획은 고시를 확인하지 못했으므로 싣지 않는다.
- 조례의 노후·불량 건축물 기간 표는 조사 문서의 표를 그대로 옮기고, 「기간이 지났다고 재건축이 정해지는 것은 아닙니다」를 표 바로 위에 둔다.

## 11. 검사 기준값 `qa/baseline.json`

```json
{
  "projects": { "total": 70, "fromCity": 51, "extra": 19 },
  "byType": { "redevelopment": 19, "reconstruction": 15, "street-housing": 14, "special-zone": 9, "remodeling": 7, "management-area": 2, "residential-environment": 2, "small-scale": 1, "urban-complex": 1 },
  "byGu": { "수정구": 22, "중원구": 32, "분당구": 16 },
  "byTrack": { "association": 46, "public": 19, "undecided": 5 },
  "byGrade": { "outline": 19, "point": 48, "dong": 3, "none": 0 },
  "byPhase": { "plan": 17, "zone": 3, "body": 18, "approval": 15, "works": 8, "done": 9, "unknown": 0 },
  "cityEvents": { "lines": 395, "skipped": 3, "split": 4, "deduped": 5, "events": 391 },
  "dongs": 3,
  "shapes": 31,
  "policies": 13,
  "policyLinks": 152,
  "sourceRows": { "C": 71, "M": 11, "G": 39, "A": 433, "R": 4708 }
}
```

기준값과 다르면 정책 검사가 실패한다. 원천을 새로 받아 값이 바뀐 것이면 까닭을 `docs/decisions.md` 에 적고 기준값을 고친다.

## 12. 확인하지 못한 것

- 고시문·지형도면 원본. 시청 사이트의 `/fnct/` 경로는 robots.txt 가 막아 받지 않았다. 사건 날짜는 시청 페이지에 적힌 값이지 고시문과 대조한 값이 아니다. 그래서 근거 등급에 「고시 확인」이 없다.
- C 목록이 성남의 정비사업 전부인지. 가로주택·소규모재건축·지역주택조합이 빠져 있을 수 있다.
- 상대원2의 2026-12-12 임시총회 결과와 시공자. C 에 기록이 없어 싣지 않는다.
- 하대원동 119 가 소규모재건축인지 가로주택인지. 원천은 「소규모주택정비」라고만 적는다.
- N2 의 세대수가 계획인지 기존인지.
- 분당 2026년 선정 5구역의 시행 방식. 조합인지 지정 시행인지 공식 자료에 아직 없다.
- 노후계획도시 특별법·공공주택 특별법의 시행령과 주택법 시행령의 제27조 밖. 동의 비율과 절차의 세부는 보지 않았다.
- 특별정비구역에 어느 단지가 들어가는지. 양지마을·샛별마을은 마을 이름과 면적으로만 이었다.
- B 건물 자료의 원 추출일과 판본.
