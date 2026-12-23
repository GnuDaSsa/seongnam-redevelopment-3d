import type { FeatureCollection, Point } from 'geojson'
import type { ExpressionSpecification, GeoJSONSource, Map as GlMap, PointLike } from 'maplibre-gl'
import { PHASE_LABEL } from '../model/labels.ts'
import type { Phase, Project, ProjectFile } from '../model/types.ts'
import type { DongBadge } from './api.ts'
import { BADGE_IMAGE, BADGE_QUIET_IMAGE, BLOCKER_IMAGE, DONE_IMAGE, addProjectImages } from './icons.ts'
import { PALETTE, PHASE_COLORS } from './palette.ts'

// 사업 70건을 그리는 레이어 (docs/DESIGN.md 4절). 법정 경계가 아니므로 실선 테두리는 어디에도 두지 않는다.

export type PhaseKey = Phase | 'unknown' | 'halted'
export const phaseKey = (p: Project): PhaseKey => (p.stage.status === 'halted' ? 'halted' : (p.stage.phase ?? 'unknown'))
const phaseName = (key: PhaseKey) => (key === 'halted' ? '해제' : PHASE_LABEL[key])
/** 고른 사업이 있을 때 나머지 사업의 불투명도 */
export const DIMMED = 0.55
/** 겹칠 때 위에 둘 차례: 지금 움직이는 곳이 위, 끝난 곳이 아래 */
const RANK: Record<PhaseKey, number> = { works: 7, approval: 6, body: 5, zone: 4, plan: 3, unknown: 2, done: 1, halted: 0 }

export interface AreaProps { projectId: string; phase: PhaseKey; alpha: number; selected: boolean }
export interface PointProps extends AreaProps { name: string; phaseName: string; hollow: boolean; grade: 'outline' | 'point'; rank: number }
export interface ProjectSources {
  /** outline 등급의 단지 면 */
  areas: FeatureCollection
  /** point 등급의 원 */
  points: FeatureCollection<Point, PointProps>
  /** outline·point 의 이름표 자리 */
  labels: FeatureCollection<Point, PointProps>
  /** 동 표지. count 가 0 인 동은 뺀다 */
  badges: FeatureCollection<Point, { dong: string; text: string }>
  /** 지도 타일 건물 번호 → 색 상태. outline 에서만 나온다 */
  buildings: Map<number, PhaseKey | `${PhaseKey}-dim`>
}

const collection = <F>(features: F[]) => ({ type: 'FeatureCollection' as const, features })

/** 자료·필터·선택에서 레이어 원천을 만든다. 지도 없이 검사할 수 있는 순수 함수다. */
export function buildProjectSources(
  file: ProjectFile, shapes: FeatureCollection, dongs: DongBadge[],
  visible: ReadonlySet<string> | null, selected: string | null,
): ProjectSources {
  const shown = file.projects.filter((p) => !visible || visible.has(p.id))
  // 도형이 없는 사업(동 단위)을 골랐거나 고른 사업이 걸러졌으면 다른 도형을 흐리게 하지 않는다.
  const focused = shown.find((p) => p.id === selected && (p.location.grade === 'outline' || p.location.grade === 'point'))
  const areas: ProjectSources['areas']['features'] = []
  const points: ProjectSources['points']['features'] = []
  const labels: ProjectSources['labels']['features'] = []
  const buildings: ProjectSources['buildings'] = new Map()

  for (const p of shown) {
    const { grade, anchor, method } = p.location
    if (grade !== 'outline' && grade !== 'point') continue
    const phase = phaseKey(p)
    const isSelected = p === focused
    const dim = !!focused && !isSelected
    const alpha = dim ? DIMMED : 1
    if (grade === 'outline') {
      const ids = new Set(p.location.shapeIds)
      for (const f of shapes.features)
        if (ids.has(String(f.id ?? f.properties?.id)))
          areas.push({ type: 'Feature', geometry: f.geometry, properties: { projectId: p.id, phase, alpha, selected: isSelected } satisfies AreaProps })
      for (const id of p.location.buildingIds ?? []) buildings.set(id, dim ? `${phase}-dim` : phase)
    }
    if (!anchor) continue
    const feature = {
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: anchor },
      properties: { projectId: p.id, phase, alpha, selected: isSelected, name: p.name, phaseName: phaseName(phase), hollow: method === 'lot-near', grade, rank: RANK[phase] },
    }
    labels.push(feature)
    if (grade === 'point') points.push(feature)
  }

  const badges = dongs.flatMap((d) => {
    const count = shown.filter((p) => p.location.grade === 'dong' && p.location.dong === d.dong && p.location.gu === d.gu).length
    return count ? [{ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: d.point }, properties: { dong: d.dong, text: `${d.dong} ${count}곳` } }] : []
  })

  return { areas: collection(areas), points: collection(points), labels: collection(labels), badges: collection(badges), buildings }
}

type Px = [number, number]
export interface BadgeObstacles { dots: Px[]; rings: Px[][] }
/** 이 확대 미만에서는 표지를 작고 조용하게 그린다. */
const BADGE_ZOOM = 14

const inRing = ([x, y]: Px, ring: Px[]) => ring.reduce((inside, [ax, ay], i) => {
  const [bx, by] = ring[(i + ring.length - 1) % ring.length]
  return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside
}, false)

/**
 * 동 표지를 원·윤곽·다른 표지에 안 걸리는 가장 가까운 자리로 옮길 화면 간격(px).
 * 표지는 동 이름 자리의 묶음이라 정확한 위치를 뜻하지 않는다. 원은 옮기지 않는다.
 */
export function placeBadges(badges: { at: Px; width: number; height: number }[], { dots, rings }: BadgeObstacles): Px[] {
  const steps: Px[] = []
  for (let x = -96; x <= 96; x += 6) for (let y = -72; y <= 72; y += 6) steps.push([x, y])
  steps.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
  const taken: { x: number; y: number; w: number; h: number }[] = []
  return badges.map(({ at, width, height }) => {
    const w = width / 2
    const h = height / 2
    const cost = ([dx, dy]: Px) => {
      const x = at[0] + dx
      const y = at[1] + dy
      // 원 반지름과 틈을 더한 12px. 원을 덮는 것이 윤곽에 걸치는 것보다 훨씬 나쁘다.
      let n = 100 * dots.filter(([px, py]) => Math.hypot(Math.max(Math.abs(px - x) - w, 0), Math.max(Math.abs(py - y) - h, 0)) < 12).length
      n += 100 * taken.filter((t) => Math.abs(t.x - x) < t.w + w + 2 && Math.abs(t.y - y) < t.h + h + 2).length
      for (const ring of rings) {
        if (ring.some(([px, py]) => Math.abs(px - x) <= w && Math.abs(py - y) <= h)) n += 1
        else if ([-w, 0, w].some((ox) => [-h, h].some((oy) => inRing([x + ox, y + oy], ring)))) n += 1
      }
      return n
    }
    let best = steps[0]
    let bestCost = Infinity
    for (const step of steps) {
      const c = cost(step)
      if (c < bestCost) [best, bestCost] = [step, c]
      if (!c) break
    }
    taken.push({ x: at[0] + best[0], y: at[1] + best[1], w, h })
    return best
  })
}

const phaseColor = ['match', ['get', 'phase'], ...Object.entries(PHASE_COLORS).flat(), PHASE_COLORS.unknown] as unknown as ExpressionSpecification
const alpha: ExpressionSpecification = ['get', 'alpha']
const selectedOr = (yes: number, no: number): ExpressionSpecification => ['case', ['get', 'selected'], yes, no]
/** 원의 크기는 화면 기준이다. 첫 화면처럼 멀리서 볼 때만 조금 줄여 원도심에서 덜 겹치게 한다. */
const sized = (far: number, near: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 12.6, far, 14, near]
const LABEL_MINZOOM = 11.5
/** 준공은 원 대신 체크 그림으로 그린다. 원은 누르기 판정에만 남는다. */
const unlessDone = (value: ExpressionSpecification): ExpressionSpecification => ['case', ['==', ['get', 'phase'], 'done'], 0, value]
const dotDiameter = (zoom: number) => 17 + 5 * Math.min(1, Math.max(0, (zoom - 12.6) / 1.4))

/**
 * 누른 자리에서 고를 수 있는 사업들(가까운 순). 22px 안의 원 가운데 가장 가까운 것과
 * 화면에서 서로 겹쳐 이어지는 것만 묶는다. 둘 이상이면 고르는 창을 띄운다.
 */
export function overlapping(tap: { x: number; y: number }, dots: { id: string; x: number; y: number }[], diameter: number): string[] {
  const near = dots.map((d) => ({ ...d, far: Math.hypot(d.x - tap.x, d.y - tap.y) })).filter((d) => d.far <= 22).sort((a, b) => a.far - b.far)
  const group = near.slice(0, 1)
  for (let i = 0; i < group.length; i++)
    for (const d of near)
      if (!group.some((g) => g.id === d.id) && Math.hypot(d.x - group[i].x, d.y - group[i].y) < diameter) group.push(d)
  return group.sort((a, b) => a.far - b.far).map((d) => d.id)
}
const NAVY = PALETTE.city

export class ProjectLayers {
  private buildings: ProjectSources['buildings'] = new Map()
  private sources: ProjectSources | null = null
  private owners = new Map<number, string>()
  private readonly map: GlMap

  constructor(map: GlMap) {
    this.map = map
    addProjectImages(map)
    for (const id of ['areas', 'points', 'labels', 'badges']) map.addSource(`project-${id}`, { type: 'geojson', data: collection([]) })
    this.addLayers()
  }

  private addLayers() {
    const map = this.map
    // 면은 건물 밑에 깐다. 점선은 건물 위에 그려 입체에서도 단지 모양이 끊기지 않게 한다.
    map.addLayer({ id: 'project-area', type: 'fill', source: 'project-areas', paint: { 'fill-color': phaseColor, 'fill-opacity': ['*', alpha, selectedOr(0.6, 0.35)] } }, 'building-shadow')
    map.addLayer({ id: 'project-outline', type: 'line', source: 'project-areas', paint: { 'line-color': NAVY, 'line-width': selectedOr(3, 1.5), 'line-opacity': alpha, 'line-dasharray': [3, 2] } })

    const dot = { type: 'circle' as const, source: 'project-points' }
    const screen = { 'circle-pitch-scale': 'viewport' as const, 'circle-pitch-alignment': 'viewport' as const }
    const order = { 'circle-sort-key': ['case', ['get', 'selected'], 100, ['get', 'rank']] as ExpressionSpecification }
    // 둘레의 옅은 테 44px. 멀리서는 서로 번져 탁해지므로 거의 감춘다.
    map.addLayer({ ...dot, id: 'project-halo', layout: order, paint: { ...screen, 'circle-radius': 22, 'circle-color': phaseColor, 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 12.8, ['case', ['get', 'selected'], 0.34, 0], 14, ['*', alpha, selectedOr(0.34, 0.18)]] } })
    // 준공은 가장 아래 차례라 다른 점들 밑에 한 레이어로 깐다.
    map.addLayer({ id: 'project-done', type: 'symbol', source: 'project-points', filter: ['==', ['get', 'phase'], 'done'], layout: { 'icon-image': ['case', ['get', 'hollow'], `${DONE_IMAGE}-hollow`, DONE_IMAGE], 'icon-size': ['interpolate', ['linear'], ['zoom'], 12.6, ['case', ['get', 'selected'], 1, 17 / 22], 14, ['case', ['get', 'selected'], 1.25, 1]], 'icon-allow-overlap': true, 'icon-ignore-placement': true }, paint: { 'icon-opacity': alpha } })
    // 원: 남색 테두리 1.5px 까지 지름 22px. lot-near 는 흰 속에 단계 색 고리 4px.
    map.addLayer({ ...dot, id: 'project-dot', layout: order, paint: { ...screen, 'circle-radius': sized(7, 9.5), 'circle-color': ['case', ['get', 'hollow'], '#ffffff', phaseColor], 'circle-opacity': unlessDone(alpha), 'circle-stroke-color': NAVY, 'circle-stroke-width': selectedOr(3, 1.5), 'circle-stroke-opacity': unlessDone(alpha) } })
    map.addLayer({ ...dot, id: 'project-ring', filter: ['all', ['get', 'hollow'], ['!=', ['get', 'phase'], 'done']], layout: order, paint: { ...screen, 'circle-radius': sized(3, 5.5), 'circle-opacity': 0, 'circle-stroke-color': phaseColor, 'circle-stroke-width': sized(3.5, 4), 'circle-stroke-opacity': alpha } })

    const text = {
      'text-field': ['format', ['get', 'name'], {}, '\n', {}, ['get', 'phaseName'], { 'text-color': PALETTE.textSoft }] as ExpressionSpecification,
      'text-size': 13, 'text-line-height': 1.25, 'text-max-width': 14,
    }
    const paint = { 'text-color': NAVY, 'text-halo-color': PALETTE.halo, 'text-halo-width': 2 }
    const label = { type: 'symbol' as const, source: 'project-labels', minzoom: LABEL_MINZOOM }
    // 두 등급을 한 레이어에 두어야 단계 차례(rank)가 서로에게도 통한다. 점은 원 둘레에, 윤곽은 가운데부터 놓는다.
    const anchors = ['case', ['==', ['get', 'grade'], 'point'],
      ['literal', ['top', [0, 0.95], 'bottom', [0, -0.95], 'left', [0.95, 0], 'right', [-0.95, 0]]],
      ['literal', ['center', [0, 0], 'top', [0, 0.8], 'bottom', [0, -0.8], 'left', [0.9, 0], 'right', [-0.9, 0]]],
    ] as unknown as ExpressionSpecification
    map.addLayer({ ...label, id: 'project-label', filter: ['!', ['get', 'selected']], layout: { ...text, 'symbol-sort-key': ['-', 0, ['get', 'rank']], 'text-variable-anchor-offset': anchors, 'text-justify': 'auto' }, paint })

    // 동 표지의 자리는 placeBadges 가 원·윤곽을 비켜 정한다.
    map.addLayer({
      id: 'project-badge', type: 'symbol', source: 'project-badges',
      layout: {
        'icon-image': ['step', ['zoom'], BADGE_QUIET_IMAGE, BADGE_ZOOM, BADGE_IMAGE], 'icon-text-fit': 'both',
        'icon-text-fit-padding': ['step', ['zoom'], ['literal', [0, 1, 0, 1]], BADGE_ZOOM, ['literal', [3, 6, 3, 6]]],
        'text-field': ['get', 'text'], 'text-size': ['step', ['zoom'], 13, BADGE_ZOOM, 14], 'icon-allow-overlap': true, 'text-allow-overlap': true,
      },
      paint: { 'text-color': ['step', ['zoom'], PALETTE.textSoft, BADGE_ZOOM, NAVY] },
    })
    // 원은 글자 충돌 계산에 들지 않으므로, 투명한 그림을 같은 자리에 두어 이름표와 표지가 원을 덮지 않게 한다.
    // 위 레이어부터 자리를 잡으므로 표지·이름표보다 뒤에 더한다.
    map.addLayer({ id: 'project-blocker', type: 'symbol', source: 'project-points', layout: { 'icon-image': BLOCKER_IMAGE, 'icon-size': sized(0.7, 1), 'icon-allow-overlap': true, 'icon-padding': 0 } })
    map.addLayer({ ...label, id: 'project-label-selected', filter: ['get', 'selected'], layout: { ...text, 'text-size': 15, 'text-variable-anchor-offset': anchors, 'text-justify': 'auto', 'text-allow-overlap': true }, paint })
  }

  /** 기울이면 먼 글자가 원근으로 작아지므로 이름표를 키운다(DESIGN 9절의 13~15px). */
  setTilted(tilted: boolean) {
    this.map.setLayoutProperty('project-label', 'text-size', tilted ? 15 : 13)
  }

  /** 지금 화면에서 표지 자리를 다시 잡는다. 확대·기울임이 바뀔 때마다 부른다. */
  placeBadges() {
    if (!this.sources) return
    const { areas, points, badges } = this.sources
    const map = this.map
    const px = (c: number[]): Px => {
      const p = map.project(c as Px)
      return [p.x, p.y]
    }
    const size = map.getZoom() < BADGE_ZOOM ? 13 : 14
    const pad = map.getZoom() < BADGE_ZOOM ? [10, 8] : [16, 12]
    const offsets = placeBadges(
      badges.features.map((f) => ({
        at: px(f.geometry.coordinates),
        width: [...f.properties.text].reduce((n, c) => n + (c === ' ' ? 0.3 : /\d/.test(c) ? 0.65 : 1) * size, pad[0]),
        height: size + pad[1],
      })),
      {
        dots: points.features.map((f) => px(f.geometry.coordinates)),
        rings: areas.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates[0].map(px)] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.map((c) => c[0].map(px)) : [])),
      },
    )
    // 화면 간격만큼 옮긴 자리를 좌표로 바꿔 넣는다(배열 속성은 배치 식에 넘길 수 없다).
    map.getSource<GeoJSONSource>('project-badges')?.setData(collection(badges.features.map((f, i) => {
      const [x, y] = px(f.geometry.coordinates)
      const moved = map.unproject([x + offsets[i][0], y + offsets[i][1]])
      return { ...f, geometry: { type: 'Point' as const, coordinates: [moved.lng, moved.lat] } }
    })))
  }

  update(sources: ProjectSources, file: ProjectFile) {
    this.sources = sources
    for (const id of ['areas', 'points', 'labels'] as const)
      this.map.getSource<GeoJSONSource>(`project-${id}`)?.setData(sources[id])
    this.placeBadges()
    const target = (id: number) => ({ source: 'city', sourceLayer: 'building', id })
    for (const id of this.buildings.keys()) if (!sources.buildings.has(id)) this.map.removeFeatureState(target(id), 'phase')
    for (const [id, state] of sources.buildings) if (this.buildings.get(id) !== state) this.map.setFeatureState(target(id), { phase: state })
    this.buildings = sources.buildings
    this.owners = new Map(file.projects.flatMap((p) => (p.location.buildingIds ?? []).map((id) => [id, p.id] as const)))
  }

  /** 마우스를 올렸을 때 보일 「이름 · 단계」 */
  describe(ids: string[]): { name: string; phaseName: string }[] {
    const features = this.sources?.labels.features ?? []
    return ids.flatMap((id) => features.filter((f) => f.properties.projectId === id).map((f) => f.properties))
  }

  /** 눌린 것. 순서: 동 표지 → 점 → 이름표 → 단지의 건물·면 */
  hit(point: { x: number; y: number }): { projectId: string } | { projectIds: string[] } | { dong: string } | null {
    const map = this.map
    const at: PointLike = [point.x, point.y]
    const badge = map.queryRenderedFeatures(at, { layers: ['project-badge'] })[0]
    if (badge) return { dong: String(badge.properties.dong) }
    // 누르는 곳 44px: 둘레 22px 안의 점. 겹친 점이 여럿이면 함께 돌려준다.
    const dots = map.queryRenderedFeatures([[point.x - 22, point.y - 22], [point.x + 22, point.y + 22]], { layers: ['project-dot'] })
      .map((f) => ({ id: String(f.properties.projectId), ...map.project((f.geometry as Point).coordinates as [number, number]) }))
    const ids = overlapping(point, [...new Map(dots.map((d) => [d.id, d])).values()], dotDiameter(map.getZoom()))
    if (ids.length > 1) return { projectIds: ids }
    if (ids.length) return { projectId: ids[0] }
    // 작게 그린 표지도 누르는 곳은 44px
    const around = map.queryRenderedFeatures([[point.x - 22, point.y - 22], [point.x + 22, point.y + 22]], { layers: ['project-badge'] })[0]
    if (around) return { dong: String(around.properties.dong) }
    const label = map.queryRenderedFeatures(at, { layers: ['project-label-selected', 'project-label'] })[0]
    if (label) return { projectId: String(label.properties.projectId) }
    const building = map.queryRenderedFeatures(at, { layers: ['building'] })[0]
    const owner = building && this.buildings.has(Number(building.id)) ? this.owners.get(Number(building.id)) : undefined
    if (owner) return { projectId: owner }
    const area = map.queryRenderedFeatures(at, { layers: ['project-area'] })[0]
    return area ? { projectId: String(area.properties.projectId) } : null
  }
}
