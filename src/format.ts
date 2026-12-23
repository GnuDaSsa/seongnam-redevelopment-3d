// 화면에 쓰는 날짜·숫자 글과, 사건·기관 이름.
import type { DateValue, DiagnosisResult, EventKind, EvidenceGrade, ProjectEvent, SourceId } from './model/types.ts'

export const formatNumber = (n: number) => Math.trunc(n).toLocaleString('ko-KR')
export const formatArea = (m2: number) => `${formatNumber(Math.floor(m2))}㎡`

/** 'YYYY' | 'YYYY-MM' | 'YYYY-MM-DD' 를 적힌 정밀도대로 읽는다. */
export function formatDay(value: string): string {
  const [y, m, d] = value.split('-')
  return `${y}년${m ? ` ${Number(m)}월` : ''}${d ? ` ${Number(d)}일` : ''}`
}
export const formatDate = (date: DateValue) => formatDay(date.value)
/** 글 속의 'YYYY-MM-DD' 만 우리말 날짜로 바꾼다. */
export const koreanDates = (text: string) => text.replace(/\d{4}-\d{2}-\d{2}/g, formatDay)

/** 사건의 때. 날짜를 모르면 알려진 날을 적는다. */
export function eventWhen(event: ProjectEvent): string {
  if (event.date) return `${formatDate(event.date)}${event.endDate ? ` ~ ${formatDate(event.endDate)}` : event.ongoing ? '부터' : ''}`
  return event.reportedOn ? `${formatDay(event.reportedOn)}에 알려짐` : '날짜 자료 없음'
}

const EVENT_LABEL: Record<EventKind, string> = {
  'basic-plan': '기본계획 반영',
  'candidate-selected': '후보지 선정',
  'plan-requested': '정비계획 입안 요청',
  'rights-base-date': '권리산정 기준일',
  'public-review': '주민 공람·설명회',
  'committee-review': '위원회 심의',
  'lead-district-selected': '선도지구 선정',
  'lead-district-designated': '선도지구 지정',
  'preliminary-survey': '현지조사',
  'diagnosis-requested': '재건축진단 요청',
  'diagnosis-started': '재건축진단 착수',
  'safety-diagnosis': '재건축진단',
  'zone-designated': '정비구역 지정',
  'area-plan-approved': '관리계획 승인',
  'promotion-committee-approved': '추진위원회 승인',
  'association-established': '조합설립인가',
  'developer-designated': '사업시행자 지정',
  'residents-council-approved': '주민대표회의 승인',
  'developer-agreement': '사업시행 약정',
  'contractor-selected': '시공자 선정',
  'contractor-terminated': '시공자 계약 해지',
  'project-plan-approved': '사업시행계획인가',
  'management-plan-approved': '관리처분계획인가',
  'relocation-started': '이주 개시',
  'relocation-completed': '이주 완료',
  'demolition-permitted': '해체 허가',
  'demolition-started': '철거 시작',
  'demolition-completed': '철거 완료',
  'demolition-reported': '해체공사 착공신고',
  'construction-started': '착공',
  'general-sale': '일반분양',
  'quality-check': '품질점검',
  'partial-completion': '부분 준공',
  'pre-completion-use': '준공 전 사용허가',
  'completion-approved': '준공인가',
  'move-in': '입주',
  'transfer-notice': '이전고시',
  'zone-cancelled': '정비구역 해제',
  'designation-cancelled': '지정 취소',
  other: '그 밖의 절차',
}

export const DIAGNOSIS_LABEL: Record<DiagnosisResult, string> = {
  rebuild: '재건축 판정',
  'conditional-rebuild': '조건부 재건축',
  maintain: '유지·보수',
  'survey-needed': '안전진단 필요',
  'survey-not-needed': '안전진단 불필요',
}

const RESULT_LABEL = { ...DIAGNOSIS_LABEL, passed: '통과', conditional: '조건부' }

/** 「시공자 선정(포스코이앤씨)」「정비구역 지정 변경」처럼 사건 하나의 이름 */
export function eventName(event: ProjectEvent): string {
  const change = event.change === 'correction' ? ' 정정' : event.change ? ' 변경' : ''
  const result = event.result ? ` · ${RESULT_LABEL[event.result]}` : ''
  return `${EVENT_LABEL[event.kind]}${change}${event.party ? `(${event.party})` : ''}${result}${event.planned ? ' · 예정' : ''}`
}

export const SOURCE_NAME: Record<SourceId, string> = {
  C: '성남시', M: '국토부', G: '경기도', A: '성남시', R: '한국부동산원', O: 'OpenStreetMap',
  RM: '성남시', N2: '비전성남', N3: '비전성남', L: '국가법령정보센터', B: 'OpenStreetMap', J: '공공 지번 자료',
}

export const GRADE_NAME: Record<EvidenceGrade, string> = { page: '기관 페이지', dataset: '기관 데이터', bulletin: '시 소식지', openmap: '공개 지도' }
