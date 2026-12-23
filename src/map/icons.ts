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
