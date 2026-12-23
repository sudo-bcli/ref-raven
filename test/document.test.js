import test from 'node:test'
import assert from 'node:assert/strict'
import {decodeBoard, encodeBoard, saveBlob} from '../src/document.js'

const place = (files = [], x = 0) => ({
  files, x, y:-102.25, width:321, height:243,
  pose:{q:[0, 0, 0, 1], x:0.1, y:0, zoom:1.5, projection:'ortho'}
})

test('a board preserves layout, pose, embedded bytes, shared textures and the example', async () => {
  const texture = Object.assign(new File([new Uint8Array([0, 22, 255])], '木.png', {type:'image/png'}), {
    relativePath: '箱子/材质/木.png'
  })
  const items = [
    place([new File(['a'], 'a.obj'), texture]),
    place([new File(['b'], 'b.obj'), texture], 500),
    place([], 800)
  ]
  const board = await decodeBoard(encodeBoard({items}))
  assert.deepEqual(board.items[2], items[2])
  assert.equal(board.items[0].files[1], board.items[1].files[1])
  assert.equal(board.items[0].files[1].relativePath, texture.relativePath)
  assert.equal(board.items[0].files[1].type, 'image/png')
  assert.deepEqual(await board.items[0].files[1].arrayBuffer(), await texture.arrayBuffer())
  assert.equal(board.items[1].x, 500)
  assert.deepEqual(board.items[1].pose, items[1].pose)
})

test('refuse unknown, truncated or mismatched board data', async () => {
  const blob = encodeBoard({items:[place([new File(['asset'], 'model.glb')])]})
  for (const invalid of [new Blob(['random']), blob.slice(0, -1), new Blob([blob, 'extra'])]) {
    await assert.rejects(decodeBoard(invalid), /损坏/)
  }
})

test('large files are saved in bounded chunks and interrupted writes are cancelled', async t => {
  const calls = []
  globalThis.window = {raven:{save: async (action, bytes) => {
    calls.push([action, bytes?.length])
    return true
  }}}
  t.after(() => {delete globalThis.window})
  const file = new Blob([new Uint8Array(4194305)])
  assert.equal(await saveBlob(file), true)
  assert.deepEqual(calls, [['begin',undefined],['append',4194304],['append',1],['finish',undefined]])
  const actions = []
  window.raven.save = async action => {
    actions.push(action)
    if (action === 'append') throw new Error('disk full')
    return true
  }
  await assert.rejects(saveBlob(file), /无法保存/)
  assert.deepEqual(actions, ['begin','append','cancel'])
})
