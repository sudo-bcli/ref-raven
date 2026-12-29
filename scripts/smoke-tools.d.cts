import type { BrowserWindow } from 'electron'

/** 仅在本地集成测试中传递的窗口和辅助函数，不属于暴露给渲染层的原生接口。 */
export interface SmokeTools {
  board: BrowserWindow
  js<T = unknown>(win: BrowserWindow, source: string): Promise<T>
  click(win: BrowserWindow, selector: string): Promise<void>
  until(win: BrowserWindow, source: string, ms?: number): Promise<void>
  input(win: BrowserWindow, type: 'mouseDown' | 'mouseMove' | 'mouseUp', x: number, y: number, clickCount?: number): void
  delay(ms: number): Promise<void>
  out(name: string): string
}
