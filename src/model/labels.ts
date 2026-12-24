// 화면에 쓰는 우리말 이름. docs/DATA_MODEL.md 2·4·8.7·9절.
import type { LocationMethod, MissingReason, Phase, ProjectLocation, ProjectType, Status, StepId, Track } from './types.ts'

export const TYPE_LABEL: Record<ProjectType, string> = {
  redevelopment: '재개발',
  reconstruction: '재건축',
  'street-housing': '가로주택정비',
  'small-scale': '소규모주택정비',
  'management-area': '소규모주택정비 관리지역',
  'residential-environment': '주거환경개선·관리',
  'special-zone': '노후계획도시 특별정비',
  'urban-complex': '도심 공공주택 복합',
  remodeling: '리모델링',
}

export const TRACK_LABEL: Record<Track, string> = { association: '조합 방식', public: '공공·지정 시행', undecided: '시행 방식 자료 없음' }

export const PHASE_LABEL: Record<Phase | 'unknown', string> = {
  plan: '계획·준비', zone: '구역 지정', body: '추진 주체 구성', approval: '사업 인가', works: '이주·공사', done: '준공', unknown: '단계 자료 없음',
}

export const STATUS_LABEL: Record<Status, string> = { active: '진행 중', completed: '준공', halted: '해제', unknown: '단계 자료 없음' }

const STEP_LABEL: Record<StepId, string> = {
  plan: '기본계획 반영',
  diagnosis: '재건축진단(옛 안전진단)',
  zone: '정비구역 지정',
  committee: '추진위원회 승인',
  association: '조합설립인가',
  developer: '사업시행자 지정',
  council: '주민대표회의 구성',
  review: '건축심의',
  'project-plan': '사업시행계획인가',
  'management-plan': '관리처분계획인가',
  relocation: '이주·철거',
  construction: '착공',
  completion: '준공인가',
  transfer: '이전고시',
}

const STEP_BY_TYPE: Partial<Record<ProjectType, Partial<Record<StepId, string>>>> = {
  'special-zone': { plan: '기본계획·구역 준비', zone: '특별정비구역 지정' },
  'management-area': { plan: '후보지 선정', zone: '관리계획 승인' },
  'urban-complex': { plan: '후보지', zone: '복합지구 지정', 'project-plan': '복합사업계획 승인' },
  remodeling: { 'project-plan': '사업계획승인', completion: '사용검사' },
}

export const stepLabel = (step: StepId, type: ProjectType) => STEP_BY_TYPE[type]?.[step] ?? STEP_LABEL[step]

/** 점이 어떻게 찍혔는지. 지번 점은 구역 중심이 아니다(8.7). */
export const LOCATION_METHOD_LABEL: Record<LocationMethod, string> = {
  complex: '단지 윤곽(참고)',
  'complex-group': '단지 묶음 윤곽(참고)',
  'complex-center': '단지 가운데 위치',
  building: '주소가 같은 건물 위치',
  buildings: '이름이 같은 건물들의 가운데 위치',
  street: '골목길 위치',
  landmark: '기준 시설 위치',
  lot: '대표 지번 위치',
  'lot-near': '근처 지번으로 어림한 위치',
  dong: '동까지만 확인',
}

export const LOCATION_NOTE_LABEL: Record<NonNullable<ProjectLocation['note']>, string> = {
  'composition-inferred': '단지 구성은 추정',
  'split-site': '떨어진 두 곳을 묶은 구역',
  'source-location-conflict': '자료마다 위치가 다름',
  'area-mismatch': '단지 넓이가 구역 면적과 다름',
  'no-area-in-source': '구역 면적 자료 없음',
  'admin-dong-only': '행정동까지만 적힘',
  'relation-geometry-missing': '단지 모양 자료 없음',
}

/** not-applicable 은 칸을 보이지 않으므로 빈 글이다. */
export const MISSING_LABEL: Record<MissingReason, string> = {
  'not-in-source': '자료 없음',
  'not-yet': '아직 정해지지 않음',
  'not-applicable': '',
  'not-collected': '받지 않은 자료',
}
