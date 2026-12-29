import assert = require('node:assert/strict')
import type { SmokeTools } from './smoke-tools.cjs'

type Tools = Pick<SmokeTools, 'board' | 'js' | 'click' | 'until' | 'input' | 'delay'>

/** 以悬浮窗发来的示例模型为起点。所有断言均观察实际 DOM 和用户可用的入口，
 * 不在渲染页面暴露调试接口。完成后恢复原有的选中项，继续测试双击编辑模型。
 */
async function smokeHistory({ board, js, click, until, input, delay }: Tools) {
  const item = 'document.querySelector(".rb-item")'
  const dirty = '!!document.querySelector(".rb-title.is-dirty")'
  const key = (key: string, shift = false) => js(board,
    `window.dispatchEvent(new KeyboardEvent('keydown', {key: '${key}', ctrlKey: true, shiftKey: ${shift}, cancelable: true}))`)
  const geometry = () => js<string>(board, `${item}.style.cssText`)
  const original = await geometry()

  // 保存后移动再撤销，标题栏应精确回到保存点。多个移动事件只算一次拖动。
  await click(board, '[data-action=save]')
  await until(board, `!(${dirty}) && document.querySelector('.rb-progress').hidden`)
  const { x, y } = await js<{x: number, y: number}>(board, `(() => {
    const b = ${item}.getBoundingClientRect()
    return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }
  })()`)
  input(board, 'mouseDown', x, y)
  await until(board, "!!document.querySelector('.is-dragging')", 3000)
  input(board, 'mouseMove', x + 12, y + 16)
  await until(board, dirty, 3000)
  input(board, 'mouseMove', x + 30, y + 22)
  input(board, 'mouseUp', x + 30, y + 22)
  await until(board, `${dirty} && !document.querySelector('.is-dragging')`)
  const moved = await geometry()
  assert.notEqual(moved, original)
  await key('z')
  await until(board, `!(${dirty})`)
  assert.equal(await geometry(), original)
  await key('z', true)
  assert.equal(await geometry(), moved)
  await click(board, '[data-action=undo]')

  // 连续滚轮缩放应合并成一步，并且新操作应截断先前的重做分支。
  await js(board, `(() => {
    const stage = document.querySelector('.rb-stage')
    for (let i = 0; i < 3; i++) stage.dispatchEvent(new WheelEvent('wheel', {ctrlKey: true, deltaY: -60}))
  })()`)
  assert.notEqual(await geometry(), original)
  assert.ok(await js(board, 'document.querySelector("[data-action=redo]").disabled'))
  await key('z')
  assert.equal(await geometry(), original)

  // 删除最后一项仍能保存为空工程。保存后撤销应恢复可用的图片 URL，并显示未保存标记。
  await click(board, '[data-action=remove]')
  await until(board, `!${item} && ${dirty} && !document.querySelector('[data-action=save]').disabled`)
  await key('s')
  await until(board, `!(${dirty}) && document.querySelector('.rb-progress').hidden`)
  await key('z')
  await until(board, `${dirty} && document.querySelector('.rb-item.is-selected img')?.naturalWidth > 0`)
  await key('y')
  assert.ok(await js(board, `!${item} && !(${dirty})`))
  await click(board, '[data-action=undo]')
  await until(board, "document.querySelector('.rb-item.is-selected img')?.naturalWidth > 0")
  assert.equal(await geometry(), original)
  await click(board, '[data-action=fit]')
  await delay(100)
  console.log('board history, save point and empty board OK')
}

export = smokeHistory
