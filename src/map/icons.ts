import type { Map as GlMap } from 'maplibre-gl'
import { PALETTE } from './palette.ts'

/** SVG 문자열을 지도에 등록할 수 있는 그림으로 바꾼다. 그림 자체는 쓰는 쪽(계약 04)이 더한다. */
export async function rasterize(svg: string, size: number): Promise<ImageData> {
  const image = new Image(size, size)
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  context.drawImage(image, 0, 0, size, size)
  return context.getImageData(0, 0, size, size)
}

export const BADGE_IMAGE = 'project-badge'
export const BADGE_QUIET_IMAGE = 'project-badge-quiet'
export const BLOCKER_IMAGE = 'project-blocker'

/** 동 표지 바탕(흰 둥근 네모, 남색 테두리)과, 원 자리를 비워 두는 투명 그림을 지도에 더한다. */
export function addProjectImages(map: GlMap) {
  const ratio = 2
  const size = 32 * ratio
  // 멀리서 쓰는 조용한 표지는 테두리를 가늘고 옅게 한다.
  for (const [name, stroke, width] of [[BADGE_IMAGE, PALETTE.city, 1.5], [BADGE_QUIET_IMAGE, PALETTE.gu, 1]] as const) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const context = canvas.getContext('2d')!
    context.beginPath()
    context.roundRect(ratio, ratio, size - 2 * ratio, size - 2 * ratio, 8 * ratio)
    context.fillStyle = '#ffffff'
    context.fill()
    context.strokeStyle = stroke
    context.lineWidth = width * ratio
    context.stroke()
    // 모서리는 두고 가운데만 늘린다.
    map.addImage(name, context.getImageData(0, 0, size, size), {
      pixelRatio: ratio,
      stretchX: [[12 * ratio, 20 * ratio]],
      stretchY: [[12 * ratio, 20 * ratio]],
      content: [6 * ratio, 6 * ratio, 26 * ratio, 26 * ratio],
    })
  }
  map.addImage(BLOCKER_IMAGE, { width: 24, height: 24, data: new Uint8Array(24 * 24 * 4) })
}
