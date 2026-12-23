import type { FeatureCollection } from 'geojson'
import type { ProjectFile } from '../model/types.ts'

export interface DongBadge { dong: string; gu: string; point: [number, number]; count: number }
export interface MapEvents {
  onReady(): void
  onSelectProject(id: string): void
  onSelectDong(dong: string): void
  /** 겹친 점 여럿을 한 번에 눌렀을 때. 화면 좌표(px)는 지도 상자 기준 */
  onChooseProjects(ids: string[], at: { x: number; y: number }): void
  /** 빈 곳을 눌렀을 때 */
  onClear(): void
}
export interface MapApi {
  setData(file: ProjectFile, shapes: FeatureCollection, dongs: DongBadge[]): void
  /** 필터를 통과한 사업 id. 나머지는 지도에서 사라지고 동 표지의 숫자도 줄어든다. */
  setVisible(ids: ReadonlySet<string>): void
  select(id: string | null): void
  /** projectIds: 걸러진 사업이 모두 보이게 맞춘다(패널 여백 포함). 동까지만 아는 사업은 동 표지 자리로 센다. */
  focus(target: { projectId: string } | { projectIds: readonly string[] } | { dong: string } | 'home'): void
  setPadding(padding: { top: number; right: number; bottom: number; left: number }): void
  setView(view: 'top' | 'tilt'): void
  zoomBy(delta: 1 | -1): void
  destroy(): void
}
