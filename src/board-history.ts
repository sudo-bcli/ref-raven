import type { BoardItem, Preview } from './types.ts'

/** 顺序即图层顺序。选中项只记录下标，历史记录不引用 DOM，也不拥有画布视口。 */
interface Snapshot {
  items: readonly Readonly<BoardItem>[]
  selected: number
  label: string
  saved: boolean
}

function sameLayout(before: Snapshot, items: readonly BoardItem[]): boolean {
  return before.items.length === items.length && before.items.every((a, i) => {
    const b = items[i]
    return a.preview === b.preview && a.files === b.files && a.x === b.x && a.y === b.y &&
      a.width === b.width && a.height === b.height
  })
}

/**
 * 按操作保存布局快照。每个快照只复制可变的矩形坐标，共享不可变的文件组和预览。
 * 这样拖动一个大模型只需记录排版，撤销时不需要重新解压、上传纹理或渲染模型。
 * 运行时持有的素材始终对应当前快照，第一次添加和打开工程成功时移交预览所有权。
 */
export class BoardHistory {
  private states: Snapshot[] = []
  private cursor = 0
  private readonly limit: number
  private readonly uses = new Map<Preview, number>()
  private wheelUntil = -Infinity

  constructor(limit = 50) {
    this.limit = limit
    this.reset([])
  }

  private get current() { return this.states[this.cursor] }
  get dirty() { return !this.current.saved }
  get undoLabel() { return this.cursor > 0 ? this.current.label : '' }
  get redoLabel() { return this.states[this.cursor + 1]?.label ?? '' }

  /** 选中或取消选中不会产生编辑步骤。删除前的选择保存在旧快照里，撤销后可以继续操作。 */
  select(index: number) {
    if (this.current.selected !== index) this.wheelUntil = -Infinity
    this.current.selected = index
  }

  /** 只有写盘成功或整份工程加载成功才能调用。保存点属于具体快照，
   * 这样从旧版本分叉编辑，即使回到同一个下标，也不会被误判为已保存。
   */
  markSaved() {
    for (const state of this.states) state.saved = state === this.current
    this.wheelUntil = -Infinity
  }

  private capture(items: readonly BoardItem[], selected: number, label: string): Snapshot {
    const copies = items.map(({ x, y, width, height, files, preview }) => {
      this.uses.set(preview, (this.uses.get(preview) ?? 0) + 1)
      return { x, y, width, height, files, preview }
    })
    return { items: copies, selected, label, saved: false }
  }

  // 删除项、替换模型视角都可能让 URL 暂时离开画面，但撤销或重做仍会使用它。
  // 只有旧记录被淘汰、重做分支被截断或切换工程，且最后一个引用消失，才真正释放。
  private release(states: Snapshot[]) {
    for (const state of states) {
      for (const { preview } of state.items) {
        const count = this.uses.get(preview)
        if (count && count > 1) this.uses.set(preview, count - 1)
        else {
          this.uses.delete(preview)
          preview.dispose()
        }
      }
    }
  }

  reset(items: readonly BoardItem[]) {
    const first = this.capture(items, -1, '')
    this.release(this.states)
    this.states = [first]
    this.cursor = 0
    this.markSaved()
  }

  /** 拖动在松手时记录一次。Ctrl + 滚轮没有对应的结束事件，用同一选中项上
   * 相邻 350 ms 的滚动作为一次连续缩放。保存、切换选择、历史跳转都会结束合并。
   */
  record(items: readonly BoardItem[], selected: number, label: string, wheelTime?: number) {
    if (sameLayout(this.current, items)) return
    const merge = wheelTime !== undefined && wheelTime <= this.wheelUntil &&
      this.current.selected === selected && this.current.items[selected]?.preview === items[selected]?.preview
    // 同一次滚动先放大再缩回原尺寸时，去掉整步操作，保留原来的保存标记。
    if (merge && this.cursor > 0 && sameLayout(this.states[this.cursor - 1], items)) {
      this.release(this.states.splice(this.cursor))
      this.cursor--
      this.wheelUntil = -Infinity
      return
    }
    this.wheelUntil = wheelTime === undefined ? -Infinity : wheelTime + 350

    // 先增加新快照的引用，再移除旧记录，确保滚轮合并时不会短暂释放仍在用的预览。
    const next = this.capture(items, selected, label)
    const start = merge ? this.cursor : this.cursor + 1
    this.release(this.states.splice(start, this.states.length, next))
    // N 步撤销需要保留 N+1 个状态，其中一个是最早可退回的起点。
    if (this.states.length > this.limit + 1) this.release(this.states.splice(0, 1))
    this.cursor = this.states.length - 1
  }

  step(direction: -1 | 1): Readonly<Snapshot> | undefined {
    const next = this.states[this.cursor + direction]
    if (!next) return
    this.wheelUntil = -Infinity
    this.cursor += direction
    return next
  }
}
