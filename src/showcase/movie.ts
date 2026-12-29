/**
 * 两个编码器只消费同一条确定性时间轴。draw 返回的画布下一次调用就会被覆盖，
 * 因此编码器要在继续前取走像素或提交 VideoFrame，不要缓存 HTMLCanvasElement 数组。
 * write 在主进程落盘后才完成，便于慢磁盘向上游施加背压。progress 的单位是已完成帧数。
 */
export interface MovieSource {
  width: number
  height: number
  fps: number
  frames: number
  signal: AbortSignal
  draw(index: number): HTMLCanvasElement
  write(bytes: Uint8Array<ArrayBuffer>): Promise<void>
  progress(done: number): void
}
