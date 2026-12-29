import assert from 'node:assert/strict'
import { readCopyFeedback, shutterSamples } from '../src/copy-feedback.ts'
import test from 'node:test'
import { copyFeedbackText } from '../src/locales/copy-feedback.ts'
import { languages } from '../shared/language.ts'

test('闪白与快门独立保存，损坏或不可读的配置恢复默认值', () => {
  const read = (raw: string | null) => readCopyFeedback({ getItem: () => raw })
  const defaults = {flash: true, sound: true}
  for (const raw of [null, '{', '[]', '1', 'null', '{"flash":"false","sound":0}']) {
    assert.deepEqual(read(raw), defaults)
  }
  assert.deepEqual(readCopyFeedback({getItem() { throw new Error('denied') }}), defaults)
  assert.deepEqual(read('{"flash":false}'), {flash: false, sound: true})
  assert.deepEqual(read('{"flash":"off","sound":false}'), {flash: true, sound: false})
  assert.deepEqual(read('{"flash":false,"sound":false}'), {flash: false, sound: false})
})

test('不同采样率下快门保持双击间隔、低电平和静音尾部，无需打开音频设备', () => {
  for (const rate of [8000, 44100, 48000, 96000]) {
    const samples = shutterSamples(rate)
    const peak = (from: number, to: number) => {
      const interval = samples.subarray(Math.round(rate * from / 1000), Math.round(rate * to / 1000))
      return Math.max(...interval.map(Math.abs))
    }
    assert.equal(samples.length, rate / 10)
    assert.deepEqual(samples, shutterSamples(rate))
    assert.ok(peak(0, 100) < 0.23)
    assert.ok(peak(0, 5) > 0.06)
    assert.equal(peak(40, 47), 0)
    assert.ok(peak(47, 52) > 0.06)
    assert.equal(peak(98, 100), 0)
  }
})

test('每种界面语言都提供独立的闪白和声音标签', () => {
  const {flash, sound} = copyFeedbackText
  for (const i of languages.keys()) {
    assert.ok(flash[i].trim() && sound[i].trim())
    assert.notEqual(flash[i], sound[i])
  }
})
