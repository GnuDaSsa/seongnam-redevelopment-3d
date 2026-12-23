import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { CITY_BOUNDS } from '../config/city.ts'
import { PALETTE as p, PHASE_COLORS } from './palette.ts'

const zoomed = (...stops: number[]): ExpressionSpecification => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops] as unknown as ExpressionSpecification
const is = (key: string, value: string | number): ExpressionSpecification => ['==', ['get', key], value]

/** 도로 등급: 0 고속·도시고속 1 주간선 2 보조간선 3 집산 4 주택가 5 이면 6 보행로 7 계단 */
function roadLayers(): LayerSpecification[] {
  const width: Record<string, number[]> = {
    path: [14, 0.6, 16, 1.6, 18, 4],
    service: [13, 0.4, 15, 2, 18, 13],
    local: [12, 0.4, 14, 2.2, 16, 7, 18, 22],
    collector: [11, 0.6, 14, 3.6, 16, 10, 18, 30],
    major: [10, 0.8, 13, 3.4, 16, 15, 18, 44],
    motorway: [10, 1.2, 13, 4, 16, 17, 18, 48],
  }
  const groups: [string, ExpressionSpecification, string, string, number][] = [
    ['service', is('c', 5), p.minor, p.minorEdge, 14],
    ['local', is('c', 4), p.minor, p.minorEdge, 13],
    ['collector', is('c', 3), p.major, p.majorEdge, 12],
    ['major', ['match', ['get', 'c'], [1, 2], true, false], p.major, p.majorEdge, 10],
    ['motorway', is('c', 0), p.motorway, p.motorwayEdge, 10],
  ]
  const surface: ExpressionSpecification = ['!', ['has', 't']]
  const line = (id: string, filter: ExpressionSpecification, minzoom: number, color: string, w: number[], extra = {}): LayerSpecification => ({
    id, type: 'line', source: 'city', 'source-layer': 'road', filter, minzoom,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': zoomed(...w), ...extra },
  })
  return [
    line('road-path', ['all', surface, is('c', 6)], 14.5, p.foot, width.path, { 'line-dasharray': [2, 1.4] }),
    line('road-steps', ['all', surface, is('c', 7)], 15, p.steps, [15, 1.5, 18, 6], { 'line-dasharray': [0.5, 0.5] }),
    ...groups.map(([id, f, , edge, min]) => line(`road-${id}-edge`, ['all', surface, f], min, edge, width[id].map((v, i) => (i % 2 ? v + Math.min(2.4, 0.7 + v * 0.12) : v)))),
    ...groups.map(([id, f, fill, , min]) => line(`road-${id}`, ['all', surface, f], min, fill, width[id])),
  ]
}

/** 다른 사업을 골랐을 때의 색: 단계 색을 밝은 지붕색과 섞는다(건물 불투명도는 동마다 줄 수 없다). */
const fade = (color: string, base: string, amount: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * amount + parseInt(base.slice(i, i + 2), 16) * (1 - amount)).toString(16).padStart(2, '0')).join('')}`

/**
 * 건물 색. `feature-state` 의 `phase` 가 있으면 그 단계 색(`-dim` 은 흐린 색), 없으면 높이별 회청색.
 * 회청색은 멀리서는 진하게, 가까이서는 밝게 바뀐다.
 */
const byPhase = (low: string, mid: string, high: string, top: string) => [
  'match', ['coalesce', ['feature-state', 'phase'], ''],
  ...Object.entries(PHASE_COLORS).flatMap(([key, color]) => [key, color, `${key}-dim`, fade(color, p.roofMid, 0.55)]),
  ['interpolate', ['linear'], ['get', 'h'], 6, low, 25, mid, 60, high, 120, top],
]
export const BUILDING_COLOR = [
  'interpolate', ['linear'], ['zoom'],
  13, byPhase(p.farLow, p.farMid, p.farHigh, p.farTop),
  14.8, byPhase(p.roofLow, p.roofMid, p.roofHigh, p.roofTop),
] as unknown as ExpressionSpecification

export function baseLayers(): LayerSpecification[] {
  return [
    { id: 'ground', type: 'background', paint: { 'background-color': p.ground } },
    { id: 'landcover', type: 'fill', source: 'city', 'source-layer': 'landcover', paint: { 'fill-color': ['match', ['get', 'k'], 'wood', p.wood, 'park', p.park, 'pitch', p.pitch, p.grass] } },
    { id: 'hillshade', type: 'hillshade', source: 'dem', paint: { 'hillshade-exaggeration': 0.42, 'hillshade-shadow-color': p.hillShadow, 'hillshade-highlight-color': p.hillLight, 'hillshade-accent-color': p.hillShadow, 'hillshade-illumination-direction': 315 } },
    { id: 'waterway', type: 'line', source: 'city', 'source-layer': 'waterway', layout: { 'line-cap': 'round' }, paint: { 'line-color': p.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, ['match', ['get', 'k'], 'river', 1.4, 0.4], 16, ['match', ['get', 'k'], 'river', 7, 2.4]] } },
    { id: 'water', type: 'fill', source: 'city', 'source-layer': 'water', paint: { 'fill-color': p.water } },
    { id: 'rail', type: 'line', source: 'city', 'source-layer': 'rail', minzoom: 13, paint: { 'line-color': p.rail, 'line-width': zoomed(13, 0.5, 18, 2.4), 'line-dasharray': [5, 3], 'line-opacity': 0.55 } },
    ...roadLayers(),
    { id: 'building-shadow', type: 'fill', source: 'city', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': p.shadow, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, p.shadowOpacity], 'fill-translate': ['interpolate', ['linear'], ['zoom'], 14, ['literal', [1, 1]], 17, ['literal', [7, 8]], 19, ['literal', [18, 20]]], 'fill-translate-anchor': 'map', 'fill-antialias': false } },
    {
      id: 'building', type: 'fill-extrusion', source: 'city', 'source-layer': 'building', minzoom: 12,
      paint: {
        'fill-extrusion-color': BUILDING_COLOR,
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 12, 0, 13, ['get', 'h']],
        'fill-extrusion-vertical-gradient': false,
      },
    },
    { id: 'veil', type: 'fill', source: 'city', 'source-layer': 'veil', paint: { 'fill-color': p.veil, 'fill-opacity': p.veilOpacity, 'fill-antialias': false } },
    { id: 'boundary-gu', type: 'line', source: 'city', 'source-layer': 'boundary', filter: is('k', 'gu'), paint: { 'line-color': p.gu, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 16, 2], 'line-dasharray': [3, 2], 'line-opacity': 0.7 } },
    { id: 'boundary-city', type: 'line', source: 'city', 'source-layer': 'boundary', filter: is('k', 'city'), layout: { 'line-join': 'round' }, paint: { 'line-color': p.city, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.4, 16, 3] } },
  ]
}

// 지도 글자는 13px 보다 작게 두지 않는다 (docs/POLICY.md 6.1).
export function labelLayers(): LayerSpecification[] {
  const halo = { 'text-halo-color': p.halo, 'text-halo-width': 1.5 }
  return [
    { id: 'label-road', type: 'symbol', source: 'city', 'source-layer': 'road', minzoom: 14, filter: ['all', ['has', 'n'], ['<=', ['get', 'c'], 4]], layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': ['get', 'n'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 13, 18, 14], 'text-max-angle': 30 }, paint: { 'text-color': p.textSoft, ...halo } },
    { id: 'label-poi', type: 'symbol', source: 'city', 'source-layer': 'label', minzoom: 15, filter: ['match', ['get', 'k'], ['hospital', 'school'], true, false], layout: { 'text-field': ['get', 'n'], 'text-size': 13, 'symbol-sort-key': ['get', 'r'], 'text-max-width': 7 }, paint: { 'text-color': p.textSoft, ...halo } },
    { id: 'label-dong', type: 'symbol', source: 'city', 'source-layer': 'label', minzoom: 12, maxzoom: 16.5, filter: is('k', 'dong'), layout: { 'text-field': ['get', 'n'], 'text-size': ['interpolate', ['linear'], ['zoom'], 12, 13, 15, 15], 'text-letter-spacing': 0.06 }, paint: { 'text-color': p.textSoft, ...halo } },
    { id: 'label-station', type: 'symbol', source: 'city', 'source-layer': 'label', minzoom: 11.5, filter: ['match', ['get', 'k'], ['station', 'office'], true, false], layout: { 'text-field': ['get', 'n'], 'text-size': ['interpolate', ['linear'], ['zoom'], 11, 13, 16, 15], 'symbol-sort-key': ['get', 'r'], 'text-padding': 4 }, paint: { 'text-color': p.text, ...halo } },
  ]
}

export function buildStyle(): StyleSpecification {
  const base = new URL(import.meta.env.BASE_URL, location.href).href
  const bounds = [...CITY_BOUNDS] as [number, number, number, number]
  return {
    version: 8,
    light: { anchor: 'map', position: [1.3, 210, 38], color: p.light, intensity: p.lightIntensity },
    sources: {
      city: { type: 'vector', tiles: [`${base}tiles/city/{z}/{x}/{y}.pbf`], minzoom: 10, maxzoom: 14, bounds, attribution: '© OpenStreetMap contributors · Overture Maps Foundation · East Asian Buildings (CC BY 4.0)' },
      dem: { type: 'raster-dem', tiles: [`${base}tiles/dem/{z}/{x}/{y}.png`], tileSize: 256, encoding: 'terrarium', minzoom: 10, maxzoom: 12, bounds },
    },
    layers: [...baseLayers(), ...labelLayers()],
  }
}
