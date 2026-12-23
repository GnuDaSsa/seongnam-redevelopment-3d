declare module 'vt-pbf' {
  const vtpbf: { fromGeojsonVt(layers: Record<string, unknown>, options?: { version?: number }): Uint8Array }
  export default vtpbf
}
declare module 'subset-font' {
  export default function subsetFont(font: Buffer, text: string, options?: Record<string, unknown>): Promise<Buffer>
}
