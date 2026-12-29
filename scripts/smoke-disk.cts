import assert = require('node:assert/strict')
import { readFile, utimes } from 'node:fs/promises'
import path = require('node:path')
import type { SmokeTools } from './smoke-tools.cjs'

type DiskTools = Pick<SmokeTools, 'board' | 'js' | 'click' | 'until' | 'out'>

async function smokeDisk({board, js, click, until, out}: DiskTools) {
  const file = out('参考板.raven')
  assert.equal(file, path.resolve('.smoke', '参考板.raven'))
  // 只修改刚生成的测试工程。把时间调早，确保即使文件系统时间精度低，
  // 第一次覆盖保存也会改变时间戳，使失效的原文件切片能被稳定检测到。
  const earlier = new Date('2000-01-01T00:00:00Z')
  await utimes(file, earlier, earlier)

  // 用字节构造的 File 与磁盘无关，无法覆盖原文件被替换的场景。
  // 通过 Chromium 测试接口让隐藏输入框选中真实的工程，之后走正常拖入流程。
  const protocol = board.webContents.debugger
  protocol.attach()
  try {
    await js(board, `(() => {
      const input = document.createElement('input')
      input.type = 'file'
      input.id = 'smoke-disk'
      input.hidden = true
      document.body.append(input)
    })()`)
    const {root}: {root: {nodeId: number}} = await protocol.sendCommand('DOM.getDocument')
    const {nodeId}: {nodeId: number} = await protocol.sendCommand('DOM.querySelector', {nodeId: root.nodeId, selector: '#smoke-disk'})
    await protocol.sendCommand('DOM.setFileInputFiles', {nodeId, files: [file]})
    await js(board, `(() => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(document.querySelector('#smoke-disk').files[0])
      document.querySelector('.rb-item').dataset.beforeOpen = ''
      document.querySelector('#app').dispatchEvent(new DragEvent('drop', {dataTransfer, bubbles: true}))
    })()`)
  } finally {
    protocol.detach()
    await js(board, 'document.querySelector("#smoke-disk")?.remove()')
  }

  // 前后工程数量和素材名相同，额外检查旧节点已移除，避免把旧页面误判为就绪。
  const ready = `document.querySelectorAll('.rb-item').length === 2 &&
    document.querySelector('.rb-item img[alt="参考图.png"]')?.naturalWidth > 0 &&
    document.querySelector('[data-action=undo]').disabled && document.querySelector('[data-action=redo]').disabled &&
    document.querySelector('.rb-selection').hidden && !document.querySelector('.rb-title.is-dirty') &&
    document.querySelector('.rb-progress').hidden`
  await until(board, `!document.querySelector('[data-before-open]') && ${ready}`)

  async function overwrite() {
    // 清空上一次提示，确保每次保存都产生新的成功反馈。
    await js(board, 'document.querySelector("#toast").textContent = ""')
    await click(board, '[data-action=save]')
    await until(board, 'document.querySelector("#toast").textContent && document.querySelector(".rb-progress").hidden')
    assert.match(await js<string>(board, 'document.querySelector("#toast").textContent'), /已保存/)
    return readFile(file)
  }
  const first = await overwrite()
  // 模拟序列化中途失败。主进程应丢弃临时文件、释放保存事务，
  // 已提交的磁盘内容必须完整，下一次正常保存也应能继续。
  await js(board, `(async () => {
    if (!await window.raven.save('begin')) throw new Error('测试保存被取消')
    await window.raven.save('append', new Uint8Array([1, 2, 3]))
    await window.raven.save('cancel')
  })()`)
  assert.ok(first.equals(await readFile(file)), 'Cancelling a write must preserve the original file')
  const second = await overwrite()
  assert.ok(first.length && first.equals(second), 'Repeated saves must preserve the complete archive')
  assert.ok(await js(board, ready))
  console.log('disk-backed board and repeated overwrite OK')
}

export = smokeDisk
