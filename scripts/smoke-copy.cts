import assert = require('node:assert/strict')
import { app } from 'electron'
import type { RavenWindow } from '../electron/bridge.js'

/** 整个函数在悬浮窗页面内运行，不能引用主进程的变量。使用原来的复制按钮、
 * PNG 编码和 IPC，只有声音输出被替换。无论哪项检查失败，都在同一个页面中恢复设置。
 */
async function checkFeedback() {
  const key = 'ref-raven.copy-feedback.v1'
  const saved = localStorage.getItem(key)
  const flash = document.querySelector<HTMLInputElement>('#copy-flash')!
  const sound = document.querySelector<HTMLInputElement>('#copy-sound')!
  const copy = document.querySelector<HTMLButtonElement>('#copy')!
  const toast = document.querySelector<HTMLElement>('#toast')!
  const layer = document.querySelector<HTMLElement>('body > .copy-flash')!
  const initial = {flash: flash.checked, sound: sound.checked}
  const originalContext = Object.getOwnPropertyDescriptor(window, 'AudioContext')
  const animate = layer.animate
  const media = window.matchMedia
  let flashes = 0, shots = 0, doubleClicks = 0, reduce = false
  let lastFlash = -Infinity

  // 只检查包络，不依赖每次合成的具体噪声样本。按 3 ms 分窗取峰值，确认两个
  // 明显的瞬态之间存在衰减，同时防止空缓冲或仅一次脉冲也被当作完整快门声。
  function hasTwoPulses(buffer: AudioBuffer) {
    const samples = buffer.getChannelData(0)
    const block = Math.round(buffer.sampleRate * 0.003)
    const peaks = new Float32Array(Math.ceil(samples.length / block))
    for (let i = 0; i < samples.length; i++) {
      const k = Math.floor(i / block)
      peaks[k] = Math.max(peaks[k], Math.abs(samples[i]))
    }
    const peak = Math.max(...peaks)
    if (!Number.isFinite(peak) || peak <= 0) return false
    for (let i = 2; i < peaks.length - 2; i++) {
      const smaller = Math.min(Math.max(...peaks.subarray(0, i - 1)), Math.max(...peaks.subarray(i + 2)))
      if (smaller > peak * 0.1 && peaks[i] < smaller * 0.5) return true
    }
    return false
  }

  // 离线节点保留真实的 AudioBuffer 和连接行为。start 仅计数，同时不启动离线渲染，
  // 所以整个测试既不连接扬声器，也不读取或改变系统音量。
  class SilentContext extends OfflineAudioContext {
    constructor() { super(1, 8192, 48000) }
    override get state(): AudioContextState { return 'running' }
    async close() {}
    override createBufferSource() {
      const node = super.createBufferSource()
      node.start = () => {
        shots++
        if (node.buffer && hasTwoPulses(node.buffer)) doubleClicks++
      }
      return node
    }
  }
  function set(enabled: typeof initial) {
    if (flash.checked !== enabled.flash) flash.click()
    if (sound.checked !== enabled.sound) sound.click()
  }

  try {
    Object.defineProperty(window, 'AudioContext', {value: SilentContext, configurable: true})
    // 只替换本离屏页面对减少动态效果的查询，不改变操作系统设置。两条分支都测试，
    // 不依赖运行测试的电脑原先是否启用了减少动态效果。
    window.matchMedia = query => media.call(window,
      query.includes('prefers-reduced-motion') ? (reduce ? 'all' : 'not all') : query)
    layer.animate = (...args) => {
      lastFlash = performance.now()
      flashes++
      return animate.apply(layer, args)
    }
    if (!saved && (!initial.flash || !initial.sound)) throw new Error('首次复制应默认开启闪光与快门声')
    if (getComputedStyle(layer).opacity !== '0' || getComputedStyle(layer).pointerEvents !== 'none') {
      throw new Error('复制闪光层应默认透明且不阻挡输入')
    }
    let expectedFlashes = 0, expectedShots = 0
    // 逐次只改变一个选项，覆盖四种组合及重新启用。最后单独验证减少动态效果时
    // 快门声仍可独立播放。每次欲触发闪光都先越过 350 ms 的防频闪窗口。
    for (const [light, audio, reduced = false] of [
      [true, true], [false, true], [false, false], [true, false], [true, true], [true, true, true]
    ]) {
      reduce = reduced
      const wait = 370 - (performance.now() - lastFlash)
      if (light && wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
      set({flash: light, sound: audio})
      const stored = JSON.parse(localStorage.getItem(key) ?? '{"flash":true,"sound":true}')
      if (flash.checked !== light || sound.checked !== audio || stored.flash !== light || stored.sound !== audio) {
        throw new Error('复制开关与持久化设置不一致')
      }
      if (flashes !== expectedFlashes || shots !== expectedShots) throw new Error('修改设置不应触发复制反馈')
      // 上一次的提示可能尚未隐藏。先清空文字，确保每轮都等到本次异步复制成功，
      // 即使两项反馈均关闭，也不会因计数恰好为零而过早通过。
      toast.textContent = ''
      if (light && audio && !reduced) {
        window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, key: 'c', code: 'KeyC', cancelable: true }))
      } else copy.click()
      if (flashes !== expectedFlashes || shots !== expectedShots) throw new Error('准备复制时不应提前播放反馈')
      const end = Date.now() + 6000
      while (!toast.textContent?.includes('已复制')) {
        if (Date.now() > end) throw new Error('复制未完成：' + toast.textContent)
        await new Promise(resolve => setTimeout(resolve, 30))
      }
      if (light && !reduce) expectedFlashes++
      if (audio) expectedShots++
      if (flashes !== expectedFlashes || shots !== expectedShots || doubleClicks !== expectedShots) {
        throw new Error('复制反馈次数或快门波形异常 ' + JSON.stringify({light, audio, flashes, shots, doubleClicks}))
      }
    }
    if (document.querySelectorAll('.copy-flash').length !== 1 || layer.parentElement !== document.body) {
      throw new Error('重复复制应始终复用同一个闪光层')
    }
    for (const animation of layer.getAnimations()) animation.finish()
    if (getComputedStyle(layer).opacity !== '0') throw new Error('闪光后未恢复透明')
    // 模拟编码器无法生成 PNG。两项开关都保持开启，并避开防频闪时间，
    // 确保无反馈的原因确实是复制失败。仅在本次预期失败期间收集错误日志。
    reduce = false
    const stage = document.querySelector<HTMLCanvasElement>('#stage')!
    const report = console.error
    const errors: unknown[] = []
    try {
      console.error = error => { errors.push(error) }
      stage.toBlob = callback => callback(null)
      toast.textContent = ''
      copy.click()
      const deadline = Date.now() + 3000
      while (!toast.textContent?.includes('PNG 编码失败')) {
        if (Date.now() > deadline) throw new Error('缺少 PNG 失败提示')
        await new Promise(resolve => setTimeout(resolve, 30))
      }
      if (errors.length !== 1 || flashes !== expectedFlashes || shots !== expectedShots) {
        throw new Error('编码失败时意外触发了成功反馈')
      }
    } finally {
      Reflect.deleteProperty(stage, 'toBlob')
      console.error = report
    }
  } finally {
    Reflect.deleteProperty(layer, 'animate')
    window.matchMedia = media
    // 先关闭声音，确保生产代码不缓存本轮的离线上下文，再恢复开关及原始存储内容。
    set({...initial, sound: false})
    set(initial)
    if (originalContext) Object.defineProperty(window, 'AudioContext', originalContext)
    else Reflect.deleteProperty(window, 'AudioContext')
    if (saved === null) localStorage.removeItem(key)
    else localStorage.setItem(key, saved)
  }
}

export = async function run(main: RavenWindow) {
  // 与 electron/main.cts 的 SHOWCASE_TEST 守卫保持一致。只有开发版离屏测试会在
  // 构造 ClipboardItem 后返回 PNG 大小，提前结束复制分支，绝不写入系统剪贴板。
  assert.ok(!app.isPackaged && process.argv.includes('--showcase-test') &&
    main.webContents.isOffscreen() && !main.isVisible(), '复制测试仅可在展示模式的离屏测试中运行')
  await main.webContents.executeJavaScript(`(${checkFeedback.toString()})()`, true)
  console.log('Copy preferences, flash and offline shutter sound passed')
}
