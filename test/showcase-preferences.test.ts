import assert from 'node:assert/strict'
import test from 'node:test'
import { defaults, readSettings, writeSettings, type ShowcaseSettings } from '../src/showcase/preferences.ts'
import { formats } from '../src/showcase/turntable.ts'

function restore(value: unknown) {
  return readSettings({getItem: () => JSON.stringify(value)})
}

test('首次打开、空值与损坏 JSON 均使用独立的默认设置', () => {
  const expected = {
    backdrop: 'studio', color: '#699491', fit: 'cover', axis: 'y', direction: 1, duration: 6,
    shape: 'square', format: 'gif', options: {gif: {size: 480, fps: 15}, mp4: {size: 1080, fps: 30}}
  }
  const modified = defaults()
  modified.options.gif.fps = 20
  modified.options.mp4.size = 720
  assert.deepEqual(defaults(), expected)
  for (const raw of [null, '', '{', 'null', 'true', '[]', '"studio"']) {
    assert.deepEqual(readSettings({getItem: () => raw}), expected)
  }
})

test('重启恢复背景、旋转轴、方向、时长和两组独立参数，只覆盖同一个版本键，不写入图片内容', () => {
  const entries = new Map<string, string>()
  const storage = {
    setItem(key: string, value: string) { entries.set(key, value) },
    getItem(key: string) { return entries.get(key) ?? null }
  }
  const settings: ShowcaseSettings = {
    backdrop: 'image', color: '#ABC123', fit: 'contain', axis: 'z', direction: -1, duration: 12,
    shape: 'tall', format: 'mp4', options: {gif: {size: 960, fps: 20}, mp4: {size: 1440, fps: 24}}
  }
  const withExtras = {...settings, image: new Uint8Array([1, 2, 3]), name: '背景.png',
    options: {...settings.options, gif: {...settings.options.gif, extra: true}}}
  assert.equal(writeSettings(defaults(), storage), true)
  assert.equal(writeSettings(withExtras, storage), true)
  assert.deepEqual([...entries.keys()], ['ref-raven.showcase.v1'])
  assert.deepEqual(JSON.parse(entries.get('ref-raven.showcase.v1')!), settings)
  assert.deepEqual(readSettings(storage), settings)
})

test('旧配置与损坏的旋转轴回退到 Y，保持其他转台设置', () => {
  const old = {direction: -1, duration: 9, shape: 'wide'}
  const expected = {...defaults(), ...old}
  assert.deepEqual(restore(old), expected)
  for (const axis of [null, 1, 'X', 'constructor', ['z']]) {
    assert.deepEqual(restore({...old, axis}), expected)
  }
  for (const axis of ['x', 'y', 'z']) {
    assert.deepEqual(restore({...old, axis}), {...expected, axis})
  }
})

test('无效字段各自回退，数字字符串、跨格式参数和非法颜色均被拒绝', () => {
  assert.deepEqual(restore({
    backdrop: 'sunset', color: '#abc', fit: 'stretch', direction: '-1', duration: 3,
    shape: 'wide', format: 'constructor', options: {gif: {size: 1080, fps: 12}, mp4: {size: 720, fps: 20}}
  }), {
    ...defaults(), backdrop: 'sunset', duration: 3, shape: 'wide',
    options: {gif: {size: 480, fps: 12}, mp4: {size: 720, fps: 30}}
  })
  assert.deepEqual(restore({
    backdrop: 'unknown', shape: [], color: 'red', options: {gif: null, mp4: {size: '1440', fps: 24}}
  }), {...defaults(), options: {gif: {size: 480, fps: 15}, mp4: {size: 1080, fps: 24}}})
  for (const duration of [2, 3.5, 13, '8', null]) {
    assert.deepEqual(restore({backdrop: 'mist', duration, options: []}), {...defaults(), backdrop: 'mist'})
  }
})

test('导出菜单允许的尺寸和帧率都能单独恢复', () => {
  for (const format of ['gif', 'mp4'] as const) {
    const {sizes, rates} = formats[format]
    for (const size of sizes) {
      for (const fps of rates) {
        const settings = restore({backdrop: 'color', options: {[format]: {size, fps}}})
        assert.equal(settings.backdrop, 'color')
        assert.deepEqual(settings.options[format], {size, fps})
      }
    }
  }
})

test('存储属性不可访问、读取受限和写入配额不足时均可继续使用', () => {
  function denied(): never { throw new DOMException('disabled', 'SecurityError') }
  assert.deepEqual(readSettings({getItem: denied}), defaults())
  assert.equal(writeSettings(defaults(), {
    setItem() { throw new DOMException('full', 'QuotaExceededError') }
  }), false)

  // 禁用存储时，浏览器也可能在调用 getItem/setItem 之前就拒绝读取全局属性。
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  try {
    Object.defineProperty(globalThis, 'localStorage', {get: denied, configurable: true})
    assert.deepEqual(readSettings(), defaults())
    assert.equal(writeSettings(defaults()), false)
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})
