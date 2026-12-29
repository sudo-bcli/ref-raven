// gifenc 1.0.3 未附类型声明。这里只描述导出动画用到的手动分帧接口。
declare module 'gifenc' {
  type Palette = number[][]
  export function quantize(rgba: Uint8Array, colors: number, options: { format: 'rgb565' | 'rgb444' }): Palette
  export function GIFEncoder(options: { auto: false }): {
    reset(): void
    writeHeader(): void
    writeFrame(indices: Uint8Array, width: number, height: number, options: {
      first: boolean
      palette?: Palette
      colorDepth: number
      repeat: number
      delay: number
      dispose: number
      transparent: boolean
      transparentIndex: number
    }): void
    finish(): void
    bytes(): Uint8Array<ArrayBuffer>
  }

  // Vite 的 ESM 入口默认导出工厂，Node 原生加载 CommonJS 入口时默认导出整个模块。
  const entry: typeof GIFEncoder | { GIFEncoder: typeof GIFEncoder, quantize: typeof quantize }
  export default entry
}
