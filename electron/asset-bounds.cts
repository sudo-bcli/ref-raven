import type { Rectangle } from 'electron'

/**
 * 按悬浮窗当前所在显示器的工作区计算右侧子窗边界。Electron 的窗口与屏幕
 * 坐标都以 DIP 为单位，不需要再乘 Windows 的缩放倍数。默认在右边打开，右边放
 * 不下时优先使用左边更大的空隙，避免遮住贴在右边缘的参考图。悬浮窗本身不移动。
 */
export function assetBounds(parent: Rectangle, area: Rectangle): Rectangle {
  const width = Math.min(342, area.width)
  const height = Math.min(area.height, Math.max(410, parent.height))
  const end = area.x + area.width
  const right = end - (parent.x + parent.width)
  const left = parent.x - area.x
  const x = right < width + 8 && left > right ? parent.x - width - 8 : parent.x + parent.width + 8
  return {
    width, height,
    x: Math.max(area.x, Math.min(x, end - width)),
    y: Math.max(area.y, Math.min(parent.y, area.y + area.height - height)),
  }
}
