// 위치 등급 판정. docs/DATA_MODEL.md 8절.
// 연결은 data/curated/location-links.json 에 사람이 적는다. 새 근거가 생기면 그 자료만 고친다.
import type { LocationGrade, LocationMethod, ProjectLocation, SourceId } from './types.ts'

/** 근거 낱말과 그 근거가 기대는 원천. 새 근거 종류는 여기 한 줄을 더한다. */
export const EVIDENCE = {
  'lot-R-name': ['R', 'O'],
  'lot-R-road': ['R', 'B'],
  'source-road': ['B'],
  'R-road-name': ['R', 'O'],
  'R-road-O-addr': ['R', 'O'],
  'source-text': [],
  'name-number': ['O'],
  'osm-name': ['O'],
  'group-name-area': ['O'],
  'group-name': ['O'],
  // 같은 필지 · 가까운 지번의 공공자료 좌표(8.7)
  'same-lot': ['J'],
  'near-lot': ['J'],
} as const satisfies Record<string, readonly SourceId[]>
export type Evidence = keyof typeof EVIDENCE

interface Base { projectId: string; evidence: Evidence; note?: 'composition-inferred' | 'split-site' | 'source-location-conflict' }
export type LocationLink = Base & (
  | { method: 'complex' | 'complex-group' | 'complex-center' | 'building'; osm: string[] }
  | { method: 'buildings'; namePrefix: string }
  | { method: 'street'; road: string }
  | { method: 'landmark'; poi: string; direction: '동' | '서' | '남' | '북' }
  | { method: 'lot' | 'lot-near'; dong: string; lot: string }
)

/** lot-near 는 잰 오차 p90 이 이 값(m) 이하일 때만 점으로 올린다. */
export const LOT_NEAR_LIMIT_M = 250

export const AREA_RATIO = { min: 0.6, max: 1.25 } as const

/** 면적 검사. 원천 면적이 없으면 null. */
export function areaCheck(osmM2: number, sourceM2: number | null): NonNullable<ProjectLocation['areaCheck']> | null {
  if (sourceM2 === null) return null
  return { osmM2: Math.round(osmM2), sourceM2, ratio: Math.round((osmM2 / sourceM2) * 1000) / 1000 }
}

export interface Decision { grade: LocationGrade; method: LocationMethod; note?: ProjectLocation['note'] }

/** 연결 방법과 면적 검사 → 등급. */
export function decide(method: LocationMethod, ratio: number | null): Decision {
  if (method === 'complex' || method === 'complex-group') {
    if (ratio === null) {
      // 단지 번호까지 이름이 맞는 단일 단지는 면적 없이도 윤곽. 묶음은 점으로 낮춘다.
      return method === 'complex' ? { grade: 'outline', method } : { grade: 'point', method: 'complex-center', note: 'no-area-in-source' }
    }
    if (ratio < AREA_RATIO.min || ratio > AREA_RATIO.max) return { grade: 'point', method: 'complex-center', note: 'area-mismatch' }
    return { grade: 'outline', method }
  }
  if (method === 'dong') return { grade: 'dong', method }
  return { grade: 'point', method }
}
