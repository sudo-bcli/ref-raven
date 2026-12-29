import { onLanguageChange, t } from './i18n.ts'
import { copyFeedbackText } from './locales/copy-feedback.ts'

const storageKey = 'ref-raven.copy-feedback.v1'

/** 只在悬浮窗中使用。配置缺失或损坏时两项默认开启，旧版仅保存了一项时，
 * 仍尊重该项明确保存的 false。读取 localStorage 本身也可能触发权限异常。
 */
export function readCopyFeedback(storage?: Pick<Storage, 'getItem'>) {
  try {
    const saved: unknown = JSON.parse((storage ?? localStorage).getItem(storageKey) ?? 'null')
    if (saved && typeof saved === 'object') {
      return {
        flash: !('flash' in saved && saved.flash === false),
        sound: !('sound' in saved && saved.sound === false),
      }
    }
  } catch { /* 存储不可用时仍可在本次会话内调整开关。 */ }
  return {flash: true, sound: true}
}

/** 合成约 100 毫秒的单声道机械快门。锁扣弹开时较亮，回弹时更轻、更低。
 * 两次碰撞共用一个缓冲区，间隔由采样帧决定，不受渲染线程繁忙或计时器精度影响。
 */
export function shutterSamples(rate: number) {
  const samples = new Float32Array(Math.ceil(rate * 0.1))
  let seed = 1771
  function strike(start: number, duration: number, frequency: number, level: number) {
    const offset = Math.round(start * rate)
    const length = Math.round(duration * rate)
    for (let i = 0; i < length; i++) {
      const time = i / rate
      const phase = time * frequency * 2 * Math.PI
      // 固定种子的短噪声模拟金属接触，两次不同频率的阻尼振动模拟壳体余响。
      // 起始约 0.1 毫秒平滑起音，尾端收至零，避免额外爆音。振幅直接限制在低电平。
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const snap = (seed / 0x80000000 - 1) * 0.56 * Math.exp(-time * 390)
      const ring = (0.52 * Math.sin(phase) + 0.25 * Math.sin(phase * 2.57)) * Math.exp(-time * 148)
      const envelope = (1 - Math.exp(-time * 9600)) * (1 - i / length)
      samples[offset + i] = level * envelope * (snap + ring)
    }
  }
  strike(0, 0.04, 1310, 0.17)
  strike(0.047, 0.05, 805, 0.13)
  return samples
}

export function mountCopyFeedback(slot: HTMLElement): {prepare(): void, success(): void} {
  const settings = readCopyFeedback()
  slot.replaceChildren()
  for (const key of ['flash', 'sound'] as const) {
    const label = document.createElement('label')
    const caption = document.createElement('span')
    const toggle = document.createElement('input')
    toggle.type = 'checkbox'
    toggle.id = 'copy-' + key
    toggle.checked = settings[key]
    label.append(caption, toggle)
    slot.append(label)
    const translate = () => { caption.textContent = t(copyFeedbackText[key]) }
    translate()
    onLanguageChange(translate)
    toggle.onchange = () => {
      settings[key] = toggle.checked
      if (!settings.sound) closeAudio()
      try { localStorage.setItem(storageKey, JSON.stringify(settings)) }
      catch { /* 不因存储配额或权限问题撤销当前窗口的选择。 */ }
    }
  }

  // 设置菜单自身会隐藏、滚动并受 transform 限制。闪白层直接挂在 body 下，
  // 与工具栏、模型透明度和实际写入剪贴板的像素内容完全独立。
  const flash = document.createElement('div')
  flash.className = 'copy-flash'
  flash.setAttribute('aria-hidden', 'true')
  document.body.append(flash)
  let lastFlash = -Infinity
  function blink() {
    const now = performance.now()
    // 连续快速复制时避免频闪。实时读取系统偏好，无需重启窗口或改写用户选择。
    if (now - lastFlash < 350 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    lastFlash = now
    flash.animate([{opacity: 0.86}, {opacity: 0}], {
      duration: 275, easing: 'cubic-bezier(.16,.64,.3,1)',
    })
  }

  let audio: AudioContext | undefined
  let buffer: AudioBuffer | undefined
  let ready: Promise<void> | undefined
  function closeAudio() {
    const current = audio
    audio = buffer = ready = undefined
    try { void current?.close().catch(() => {}) }
    catch { /* 设备已经断开时无需重试关闭。 */ }
  }

  // 复制按钮或快捷键仍有用户激活权限时请求音频。这里绝不播放声音，
  // 也不让设备初始化阻塞截图、编码或主进程写入剪贴板。
  function prepare() {
    if (!settings.sound) return
    try {
      if (!audio || audio.state === 'closed') {
        audio = new AudioContext({latencyHint: 'interactive'})
        buffer = undefined
      }
      ready = audio.state === 'running' ? undefined : audio.resume().catch(() => {})
    } catch { closeAudio() }
  }

  async function play() {
    const current = audio
    if (!settings.sound || !current) return
    try {
      // 首次启动设备可能晚于剪贴板写入。只允许短暂延迟，避免恢复音频时补播旧提示。
      const deadline = performance.now() + 180
      if (current.state !== 'running') await ready
      if (current !== audio || current.state !== 'running' || performance.now() > deadline) return
      if (!buffer) {
        const samples = shutterSamples(current.sampleRate)
        buffer = current.createBuffer(1, samples.length, current.sampleRate)
        buffer.getChannelData(0).set(samples)
      }
      // AudioBuffer 可复用，但每个播放节点只能启动一次，结束后由 Web Audio 回收。
      const source = current.createBufferSource()
      source.buffer = buffer
      source.connect(current.destination)
      source.start()
    } catch {
      // 设备断开或权限变化不应令已完成的复制报错。下次用户主动复制时可以重试。
      if (current === audio) closeAudio()
    }
  }

  function success() {
    if (settings.flash) {
      try { blink() } catch { /* 动画不可用时仍可播放快门声。 */ }
    }
    void play()
  }
  return {prepare, success}
}
