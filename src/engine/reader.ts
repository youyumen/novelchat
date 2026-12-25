import {
  bookmarkText,
  JUMP_EMPTY_REPLY,
  jumpMissingReply,
  parseInput,
  PAUSE_REPLY,
  REDO_NOTHING_REPLY,
  redoUnprocessedReply,
} from '../core/read/input'
import { DEFAULT_SPEED, INSTANT, sendDelay, shiftSpeed, speedReply, type SendSpeed } from '../core/read/speed'
import { chaptersOf, latestBookId, messagesOf } from '../db/queries'
import type { BookRow, ChapterRow, CharacterRow, ImageRow, MessageRow, NovelDb, ReadPosition } from '../db/schema'
import { getSettings, saveSendSpeed } from '../db/settings'
import type { Clock } from './clock'
import { loadCharacters, redoReady } from './commit'
import type { Processor } from './processor'
import { applyRedo, resetBatches, sentBatches, startRedo } from './redo'
import {
  buildTimeline,
  findPosition,
  fullySent,
  isByYou,
  isGap,
  positionOf,
  readyCount,
  unreadBelow,
  visibleChapters,
  type TimelineItem,
} from './timeline'

/** Reader 用到的预处理队列的那几个方法（测试里换成假的） */
export type ReaderQueue = Pick<Processor, 'setBook' | 'request' | 'redo' | 'refresh' | 'nudge' | 'onChange'>

/** "@所有人 第N章重来"的指令（需求 AI-08）：targetId 是要重做的章节，转圈到那一章换上为止，不跟着别的消息发出去就去掉 */
const waitsForRedo = (m: MessageRow): boolean => m.kind === 'mine' && m.targetId !== undefined

export interface ReaderDeps {
  db: NovelDb
  queue: ReaderQueue
  clock: Clock
}

/** 章节列表里的一项（查找聊天记录 → 文件，设计文档第 7 节） */
export interface ChapterEntry {
  id: string
  title: string
  /** 已经进群；没进群的显示成灰色 */
  inGroup: boolean
  /** 读到的那一章（打开章节列表时滚到它） */
  current: boolean
  /** 读过：读到过最远的那一章和它前面进过群的章节，绿色（2026-12-14）；还没读过时是正在发的那一章 */
  read: boolean
}

/**
 * 阅读引擎（设计文档 6.5–6.8）。一次只管一本书：最近打开的群。
 * 把生成好的消息按速度一条条发进群里，处理你发的消息（指令和感言）、跳章、防剧透和阅读位置。
 * 数据在内存里留一份，改动排着队一个个做、写进数据库；界面用 onChange 知道要刷新。
 */
export class Reader {
  private book: BookRow | null = null
  /** 本书的章节，按顺序 */
  private chapters: ChapterRow[] = []
  /** 读进内存的章节的全部消息，按 seq、sub 排好 */
  private messages = new Map<string, MessageRow[]>()
  private characters: CharacterRow[] = []
  /** 本书的插图（epub，计划 12），按第几张找；图片是 Blob，不占多少内存 */
  private images = new Map<number, ImageRow>()
  private speedNow: SendSpeed = DEFAULT_SPEED
  /** 你在打字（输入框点开着、发出去之前）：先不按速度发（设计文档 6.6）；不存 */
  private typing = false
  /** 你发了"继续"、或者跳过来的章节：生成好的马上全部发出来，不按速度等 */
  private rushChapterId: string | null = null
  /** 在等着发的那一条，和取消定时的函数 */
  private timer: { messageId: number; cancel: () => void } | null = null
  private foreground = true
  /** 每次打开、关上书都加一：旧的定时器和请求结果看到它变了就不管了 */
  private generation = 0
  private queue: Promise<void> = Promise.resolve()
  /** 整章重来换上了几次（群聊页看到它变了，就滚回读到的那句） */
  private swapCount = 0
  private readonly listeners = new Set<() => void>()
  private readonly deps: ReaderDeps

  constructor(deps: ReaderDeps) {
    this.deps = deps
    deps.queue.onChange((event) => {
      if (event.type === 'batch' && event.bookId === this.book?.id) this.later(() => this.onBatch(event.chapterId))
    })
  }

  /** 打开着的书；没有是 null */
  get bookId(): string | null {
    return this.book?.id ?? null
  }

  /** 打开着的书的群名；没有是 null */
  get groupName(): string | null {
    return this.book?.groupName ?? null
  }

  /** 打开着的书的文件（txt 或 epub，查找聊天记录 → 文件）；没有是 null */
  get file(): { name: string; size: number; importedAt: number } | null {
    const book = this.book
    return book ? { name: book.fileName, size: book.fileSize, importedAt: book.importedAt } : null
  }

  /** 消息速度的档位（所有书共用） */
  get speed(): SendSpeed {
    return this.speedNow
  }

  /** 整章重来换上了几次（需求 AI-08）：变了说明聊天记录里有一章整章换了，群聊页滚回读到的那句 */
  get swaps(): number {
    return this.swapCount
  }

  /** 打开着的书是不是停着（发了"@所有人 停"或者拍一拍，设计文档 6.6） */
  get paused(): boolean {
    return this.book?.paused === true
  }

  /** 显示的内容变了就通知（界面用来刷新）；返回取消订阅的函数 */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** 打开一本书（进群）：这本书接着往下发，预处理也换到这本书 */
  open(bookId: string): Promise<void> {
    return this.enqueue(() => this.openNow(bookId))
  }

  /** App 启动时打开最近读的书；已经打开了别的书（界面先打开的）就不换 */
  openLatest(): Promise<void> {
    return this.enqueue(async () => {
      if (this.book) return
      const id = await latestBookId(this.deps.db)
      if (id) await this.openNow(id)
    })
  }

  /** open 的正文，只能在排着的改动里调。打开的就是这本书：只更新打开的时间，不重来；没有这本书：什么都不动 */
  private async openNow(bookId: string): Promise<void> {
    const { db, clock, queue } = this.deps
    if (this.book?.id === bookId) {
      this.book.lastReadAt = clock.now()
      await db.books.update(bookId, { lastReadAt: this.book.lastReadAt })
      this.emit()
      return
    }
    const book = await db.books.get(bookId)
    if (!book) return
    this.generation++
    this.clearTimer()
    this.book = book
    this.chapters = await chaptersOf(db, bookId)
    this.messages = new Map()
    this.characters = await loadCharacters(db, bookId)
    this.images = new Map((await db.images.where('bookId').equals(bookId).toArray()).map((i) => [i.no, i]))
    this.speedNow = (await getSettings(db)).sendSpeed
    this.rushChapterId = null
    this.typing = false
    for (const c of this.chapters) if (c.sentCount > 0 || c.id === book.activeChapterId) await this.loadMessages(c.id)
    const active = this.activeChapter()
    if (active && active.sentCount > 0 && active.sentAt === undefined) {
      active.sentAt = book.lastReadAt // 1.0.8 以前进群、没记时间：当成上次打开这本书的时候，以后就不变了
      await db.chapters.update(active.id, { sentAt: active.sentAt })
    }
    book.lastReadAt = clock.now()
    await db.books.update(bookId, { lastReadAt: book.lastReadAt })
    queue.setBook(bookId)
    await this.recover()
    this.emit()
    this.schedule()
  }

  /** 关上（比如解散了这个群）：不再发，也不再预处理 */
  close(): Promise<void> {
    return this.enqueue(async () => {
      this.generation++
      this.clearTimer()
      this.book = null
      this.chapters = []
      this.messages = new Map()
      this.characters = []
      this.images = new Map()
      this.rushChapterId = null
      this.typing = false
      this.deps.queue.setBook(null)
      this.emit()
    })
  }

  /** App 切到前台、后台：后台不发，回来接着发，离开的这段时间不补发 */
  setForeground(on: boolean): void {
    this.foreground = on
    if (on) this.schedule()
    else this.clearTimer()
  }

  /**
   * 你在打字（设计文档 6.6）：点开输入框、打字时 on，发出去、输入框收起时 off。
   * 打字时不按速度发；结束后下一条从头等（和回到前台一样）
   */
  setTyping(on: boolean): void {
    if (this.typing === on) return
    this.typing = on
    this.schedule()
  }

  /** 聊天记录里显示的东西，按顺序 */
  timeline(): TimelineItem[] {
    const book = this.book
    const active = this.activeChapter()
    if (!book || !active) return []
    const narrator = this.characters.find((c) => c.isNarrator)
    const chapters = visibleChapters(this.chapters, active.index)
    return buildTimeline(chapters, (id) => this.messages.get(id) ?? [], narrator?.id ?? '', book.lastReadAt, book.fakeTimeSeed)
  }

  /** 群成员（九宫格）：旁白和你读到过的人物，不含你自己；群人数是它的长度 + 1 */
  members(): CharacterRow[] {
    return this.characters.filter((c) => c.isNarrator || c.seen)
  }

  /** 打开着的书的第 no 张插图；没有是 undefined */
  image(no: number): ImageRow | undefined {
    return this.images.get(no)
  }

  /** 人物，按 id 找（显示名字、头像用） */
  character(id: string): CharacterRow | undefined {
    return this.characters.find((c) => c.id === id)
  }

  /** 章节列表：没进群的是灰色，读过的绿色；往回翻、跳回前面，读过的不变回来 */
  chapterList(): ChapterEntry[] {
    const book = this.book
    const reading = book?.readPosition?.chapterId ?? book?.activeChapterId
    const farthest = Math.max(this.chapterIndex(reading), this.chapterIndex(book?.farthestChapterId))
    return this.chapters.map((c) => ({
      id: c.id,
      title: c.title,
      inGroup: c.sentCount > 0,
      current: c.id === reading,
      read: c.id === reading || (c.sentCount > 0 && c.index <= farthest),
    }))
  }

  /** 上次读到的那条消息的 id（打开群时滚到这里）；没读过、或者那一章现在不显示，返回 null */
  positionMessageId(): number | null {
    const position = this.book?.readPosition
    const active = this.activeChapter()
    if (!position || !active) return null
    const chapter = visibleChapters(this.chapters, active.index).find((c) => c.id === position.chapterId)
    if (!chapter) return null
    return findPosition(position, (this.messages.get(chapter.id) ?? []).slice(0, chapter.sentCount))
  }

  /** 右下角"N 条新消息"，按记下的阅读位置算 */
  unread(): { count: number; lastId: number | null } {
    return unreadBelow(this.timeline(), this.positionMessageId())
  }

  /**
   * 记下读到的那条消息（屏幕上最后一条完整显示的）：只往后走，往回翻、从章节列表或者搜索回头看前面，都不改（2026-12-14）。
   * 读进了新的一章，预处理范围跟着往后挪（设计文档 6.5）
   */
  savePosition(messageId: number): Promise<void> {
    return this.enqueue(async () => {
      const book = this.book
      const found = this.findSent(messageId)
      if (!book || !found) return
      const position = positionOf(found.message, found.all)
      if (book.readPosition && !this.isAfter(position, book.readPosition)) return
      const newChapter = book.readPosition?.chapterId !== position.chapterId
      book.readPosition = position
      await this.deps.db.books.update(book.id, { readPosition: position })
      if (newChapter) this.deps.queue.nudge()
      this.emit()
    })
  }

  /** 这些人的消息在屏幕上出现过了：从此算进群成员（防剧透，设计文档第 5 节） */
  markSeen(characterIds: (string | null)[]): Promise<void> {
    return this.enqueue(async () => {
      const fresh = this.characters.filter((c) => !c.seen && characterIds.includes(c.id))
      if (fresh.length === 0) return
      const { db } = this.deps
      await db.transaction('rw', db.characters, async () => {
        for (const c of fresh) await db.characters.update(c.id, { seen: true })
      })
      for (const c of fresh) c.seen = true
      this.emit()
    })
  }

  /**
   * 你在群里发消息（设计文档 6.6–6.8）：带"@所有人"的继续、快点、慢点、停、停下、跳第几章、重来、第几章重来是指令，其他都是感言。只有空白的不发。
   * 快点、慢点、停后面小助手回一句；停着的时候"继续"只是恢复，没停的时候是"现在就要"。
   * 返回跳到的章节 id（群聊页滚到那一章）；没跳章是 null
   */
  async send(text: string): Promise<string | null> {
    const input = parseInput(text)
    if (input === null) return null
    let jumped: string | null = null
    await this.enqueue(async () => {
      const chapter = this.activeChapter()
      if (!chapter) return
      if (typeof input === 'object' && 'jump' in input) {
        jumped = await this.typedJump(chapter, text, input.jump)
      } else if (input === 'redo') {
        await this.redoUnsent(chapter, text)
      } else if (typeof input === 'object') {
        await this.redoChapter(chapter, text, input.redo)
      } else {
        const mine = await this.addMine(chapter, text)
        if (input === 'faster' || input === 'slower') {
          const step = input === 'faster' ? 1 : -1
          const before = this.speedNow
          this.speedNow = shiftSpeed(before, step)
          await saveSendSpeed(this.deps.db, this.speedNow)
          await this.addReply(chapter, speedReply(before, this.speedNow, step))
          this.clearTimer() // 正在等的这一条按新速度重新等
        } else if (input === 'pause') {
          await this.setPaused(true)
          await this.addReply(chapter, PAUSE_REPLY)
        } else if (input === 'continue') {
          if (this.paused) await this.setPaused(false)
          else await this.rush(chapter, mine)
        }
      }
      this.emit()
      this.schedule()
    })
    return jumped
  }

  /**
   * 拍一拍（设计文档 6.8）：双击头像。target：人物 id；你自己是 'me'；某人是 null。
   * 灰字接在已经发出的最后一条后面；没停就停，停着就继续。小助手不回
   */
  pat(target: string | null): Promise<void> {
    return this.enqueue(async () => {
      const chapter = this.activeChapter()
      if (!chapter) return
      const name = target === 'me' ? '' : target === null ? '某人' : (this.character(target)?.name ?? '某人')
      await this.addMine(chapter, name, 'pat', target === null ? {} : { targetId: target })
      await this.setPaused(!this.paused)
      this.emit()
      this.schedule()
    })
  }

  /**
   * 改群名（计划 8）：只改打开着的这本书。名字去掉首尾空白；空的、和现在一样就不改。
   * 群名存进数据库，正在发的那一章已经发出的最后一条后面加一条灰字 你修改群名为“X”（和你发的消息一样排）
   */
  rename(bookId: string, name: string): Promise<void> {
    const groupName = name.trim()
    return this.enqueue(async () => {
      const book = this.book
      const chapter = this.activeChapter()
      if (!book || book.id !== bookId || !chapter || groupName === '' || groupName === book.groupName) return
      await this.addMine(chapter, groupName, 'rename')
      book.groupName = groupName
      this.emit()
    })
  }

  /**
   * 跳章（设计文档 6.7）：点章节列表里的一章。
   * - 已经进群：见 jumpInGroup。
   * - 还没进群：你发一条书签"@所有人 从第N章开始"，从这一章开始生成，生成好的马上全部发出来。
   */
  jumpTo(chapterId: string): Promise<void> {
    return this.enqueue(async () => {
      const target = this.chapters.find((c) => c.id === chapterId)
      const active = this.activeChapter()
      if (!target || !active) return
      if (target.sentCount > 0) {
        await this.jumpInGroup(target, active)
        return
      }
      await this.jumpOutside(target, bookmarkText(target.title))
      this.emit()
      this.schedule()
    })
  }

  /** 点红色感叹号：重新生成（"第N章重来"的：接着做那一章，它在哪一章都行） */
  retry(messageId: number): Promise<void> {
    return this.enqueue(async () => {
      const redo = [...this.messages.values()].flat().find((m) => m.id === messageId && waitsForRedo(m))
      if (redo?.sendState === 'failed') {
        const target = this.chapters.find((c) => c.id === redo.targetId)
        if (target?.redo) {
          await this.setSendState(redo, 'sending')
          this.redoFor(target)
        } else {
          await this.setSendState(redo, undefined) // 已经换上了
        }
        this.emit()
        return
      }
      const chapter = this.activeChapter()
      const message = chapter && this.messages.get(chapter.id)?.find((m) => m.id === messageId)
      if (!chapter || !message || message.sendState !== 'failed') return
      if (chapter.status === 'done') {
        await this.setSendState(message, undefined) // 已经好了（比如联网后自己接着做完了）
        this.rushChapterId = chapter.id
      } else {
        await this.setSendState(message, 'sending')
        this.rushChapterId = chapter.id
        this.requestFor(chapter)
      }
      this.emit()
      this.schedule()
    })
  }

  /** 排着的改动都做完了（测试用）：中间新排进来的也等 */
  async settled(): Promise<void> {
    let last: Promise<void> | null = null
    while (last !== this.queue) {
      last = this.queue
      await last
      await new Promise((resolve) => setTimeout(resolve, 0)) // 让刚有结果的请求、事件把后面的改动排进来
    }
  }

  // ---- 下面是内部的 ----

  private activeChapter(): ChapterRow | undefined {
    const id = this.book?.activeChapterId
    return this.chapters.find((c) => c.id === id)
  }

  /** 这一章是第几章（index）；没有这一章是 -1 */
  private chapterIndex(chapterId: string | undefined): number {
    return this.chapters.find((c) => c.id === chapterId)?.index ?? -1
  }

  /** a 在 b 后面：章节靠后，或者同一章里小块靠后，或者同一个小块里靠后 */
  private isAfter(a: ReadPosition, b: ReadPosition): boolean {
    const ai = this.chapterIndex(a.chapterId)
    const bi = this.chapterIndex(b.chapterId)
    if (ai !== bi) return ai > bi
    return a.unitId !== b.unitId ? a.unitId > b.unitId : (a.nth ?? Infinity) > (b.nth ?? Infinity)
  }

  /**
   * 看正在发的那一章：有能发的就定好下一条什么时候发；整章发完了就换下一章。
   * 停着、打字时不按速度发（设计文档 6.6），但"继续"、跳章要的"马上发"照样发
   */
  private schedule(): void {
    const chapter = this.activeChapter()
    const messages = chapter && this.messages.get(chapter.id)
    if (!chapter || !messages || !this.foreground) return this.clearTimer()
    if (chapter.sentCount < readyCount(chapter, messages)) {
      const holding = this.paused || this.typing
      if (this.rushChapterId === chapter.id || (this.speedNow === INSTANT && !holding)) {
        this.clearTimer()
        this.later(() => this.sendReady(chapter))
        return
      }
      if (holding) return this.clearTimer()
      const next = messages[chapter.sentCount]!
      if (this.timer?.messageId === next.id) return // 已经在等这一条了：别的章节存好一批、你发感言，都不用重新等
      this.clearTimer()
      const generation = this.generation
      const cancel = this.deps.clock.after(sendDelay(this.speedNow), () => {
        this.timer = null
        if (generation === this.generation) this.later(() => this.sendNext(chapter, next.id))
      })
      this.timer = { messageId: next.id, cancel }
      return
    }
    this.clearTimer()
    if (fullySent(chapter, messages)) this.later(() => this.nextChapter(chapter))
  }

  private clearTimer(): void {
    this.timer?.cancel()
    this.timer = null
  }

  /** 定时到了：发出等着的那一条（中间你发了消息也没关系，它还是下一条） */
  private async sendNext(chapter: ChapterRow, messageId: number): Promise<void> {
    const messages = this.messages.get(chapter.id)
    if (this.activeChapter() !== chapter || !messages) return
    if (messages[chapter.sentCount]?.id === messageId) await this.sendUpTo(chapter, chapter.sentCount + 1)
    this.schedule()
  }

  /** 能发的全部马上发出来（"继续"、跳过来的章节、速度是"立刻"） */
  private async sendReady(chapter: ChapterRow): Promise<void> {
    const messages = this.messages.get(chapter.id)
    if (this.activeChapter() !== chapter || !messages) return
    await this.sendUpTo(chapter, readyCount(chapter, messages))
    this.schedule()
  }

  /**
   * 发到第 count 条为止（不超过能发的）。发出了别人的消息，你前面消息的转圈、感叹号就去掉。
   * 记下发进群的时间：这一章的第一条记在章节上，换场景的行记在它自己上
   */
  private async sendUpTo(chapter: ChapterRow, count: number): Promise<void> {
    const { db, clock } = this.deps
    const messages = this.messages.get(chapter.id)!
    const target = Math.min(count, readyCount(chapter, messages))
    if (target <= chapter.sentCount) return
    const sent = messages.slice(chapter.sentCount, target)
    const now = clock.now()
    const first = chapter.sentCount === 0
    chapter.sentCount = target
    if (first) chapter.sentAt = now
    await db.chapters.update(chapter.id, first ? { sentCount: target, sentAt: now } : { sentCount: target })
    for (const m of sent.filter(isGap)) {
      m.sentAt = now
      await db.messages.update(m.id, { sentAt: now })
    }
    if (sent.some((m) => !isByYou(m))) {
      for (const m of messages.slice(0, target)) if (m.sendState !== undefined && !waitsForRedo(m)) await this.setSendState(m, undefined)
    }
    this.emit()
  }

  /** 这一章发完了：换到后面第一个没发完的章节，中间以前整章发过的章节直接显示出来 */
  private async nextChapter(chapter: ChapterRow): Promise<void> {
    if (this.activeChapter() !== chapter || !(await this.isFullySent(chapter))) return
    const next = await this.firstUnsentFrom(chapter.index + 1)
    if (next) await this.setActive(next)
  }

  /** 从第 index 章往后第一个没发完的章节；都发完了就是最后一章；后面没有章节了是 undefined */
  private async firstUnsentFrom(index: number): Promise<ChapterRow | undefined> {
    const later = this.chapters.filter((c) => c.index >= index)
    for (const c of later) if (!(await this.isFullySent(c))) return c
    return later[later.length - 1]
  }

  private async isFullySent(chapter: ChapterRow): Promise<boolean> {
    return chapter.status === 'done' && fullySent(chapter, await this.loadMessages(chapter.id))
  }

  /**
   * 打字跳章（设计文档 6.7）：第 n 章是章节列表里第 n 个，"开头"不算。
   * 没填数字（n 是 null）、没有这一章：你这条当感言，小助手回一句，不跳。
   * 还没进群：你这条就是书签（jumpOutside）；已经进群：你这条照常发在最底，再照章节列表的规则换章（jumpInGroup）。
   * 返回跳到的章节 id；没跳是 null
   */
  private async typedJump(active: ChapterRow, text: string, n: number | null): Promise<string | null> {
    const numbered = this.chapters.filter((c) => !c.isPreface)
    const target = n === null ? undefined : numbered[n - 1]
    if (!target) {
      await this.addMine(active, text)
      await this.addReply(active, n === null ? JUMP_EMPTY_REPLY : jumpMissingReply(n, numbered.length))
      return null
    }
    if (target.sentCount === 0) {
      await this.jumpOutside(target, text)
    } else {
      await this.addMine(active, text)
      await this.jumpInGroup(target, active)
    }
    return target.id
  }

  /**
   * 跳到已经进群的章节：整章发完、没排在正在发的那一章后面，不用改（界面直接滚过去）；
   * 不然从这一章往后第一个没发完的章节接着发
   */
  private async jumpInGroup(target: ChapterRow, active: ChapterRow): Promise<void> {
    if (target.index <= active.index && (await this.isFullySent(target))) return
    const next = await this.firstUnsentFrom(target.index)
    if (next && next !== active) {
      await this.setActive(next)
      await this.followJump(target)
    }
  }

  /** 跳到还没进群的章节：bookmark 是书签消息，放在这一章最前面；从这一章开始生成，生成好的马上全部发出来 */
  private async jumpOutside(target: ChapterRow, bookmark: string): Promise<void> {
    await this.setActive(target)
    await this.followJump(target)
    const mine = await this.addMine(target, bookmark)
    await this.rush(target, mine)
  }

  /** 跳回前面以后，读到的那一章排在正在发的这一章后面、不显示了：阅读位置跟到跳去的那一章开头 */
  private async followJump(target: ChapterRow): Promise<void> {
    const book = this.book!
    const active = this.activeChapter()
    const read = this.chapters.find((c) => c.id === book.readPosition?.chapterId)
    if (!active || !read || read.index <= active.index) return
    // 原来读到的那一章记下来，章节列表里读过的还是绿的
    if (read.index > this.chapterIndex(book.farthestChapterId)) book.farthestChapterId = read.id
    book.readPosition = { chapterId: target.id, unitId: 0 }
    await this.deps.db.books.update(book.id, { readPosition: book.readPosition, farthestChapterId: book.farthestChapterId })
    this.emit()
  }

  /**
   * "@所有人 重来"（需求 AI-08）：整本书里已经生成好、一条都还没发进群的批全部重做（发了一部分的那一批不动），
   * 之后和"继续"一样马上发。没有能重做的：你这条当感言，小助手回一句
   */
  private async redoUnsent(active: ChapterRow, text: string): Promise<void> {
    let count = 0
    for (const c of this.chapters) {
      const sent = c.sentCount > 0 ? sentBatches(await this.loadMessages(c.id), c.sentCount) : []
      count += await this.reset(c, c.doneBatches.filter((b) => !sent.includes(b)))
    }
    // 重做会重新读消息，你这条在后面发，不然内存里拿着的是旧的那份
    const mine = await this.addMine(active, text)
    if (count === 0) return this.addReply(active, REDO_NOTHING_REPLY)
    this.deps.queue.nudge()
    await this.rush(active, mine)
  }

  /**
   * "@所有人 第N章重来"（需求 AI-08）：整章重做，第 n 章和跳章一样数。没有这一章、没填数字、还没处理过：你这条当感言，小助手回一句。
   * - 还没有 AI 的消息发进群：整章删掉重做；它就是正在发的那一章时和"重来"一样马上发，别的章节到了预处理范围再做。
   * - 有：还没发的批删掉重做；发了的批新结果先存着，全好了一次换上（swap）。你这条转圈到换上为止
   */
  private async redoChapter(active: ChapterRow, text: string, n: number | null): Promise<void> {
    const numbered = this.chapters.filter((c) => !c.isPreface)
    const target = n === null ? undefined : numbered[n - 1]
    if (!target || target.doneBatches.length === 0) {
      await this.addMine(active, text)
      const reply = n === null ? JUMP_EMPTY_REPLY : target ? redoUnprocessedReply(n) : jumpMissingReply(n, numbered.length)
      return this.addReply(active, reply)
    }
    const sent = target.sentCount > 0 ? sentBatches(await this.loadMessages(target.id), target.sentCount) : []
    // 重做会重新读消息，你这条都在后面发，不然内存里拿着的是旧的那份
    if (sent.length === 0) {
      await this.reset(target, target.doneBatches)
      const mine = await this.addMine(active, text)
      if (target === active) await this.rush(active, mine)
      else this.deps.queue.nudge()
      return
    }
    await this.reset(target, target.doneBatches.filter((b) => !sent.includes(b)))
    await startRedo(this.deps.db, target.id, sent)
    await this.reloadChapter(target.id)
    const mine = await this.addMine(active, text, 'mine', { targetId: target.id })
    await this.setSendState(mine, 'sending')
    this.redoFor(target)
  }

  /** 重做这一章的这几批（删掉旧消息，见 resetBatches），更新内存里的这一章；返回重做了几批 */
  private async reset(chapter: ChapterRow, batches: number[]): Promise<number> {
    const count = await resetBatches(this.deps.db, chapter.id, batches)
    if (count > 0) await this.reloadChapter(chapter.id)
    return count
  }

  /** 让预处理先做这一章的整章重来；做完了换上，停下了把等它的指令改成感叹号 */
  private redoFor(chapter: ChapterRow): void {
    const generation = this.generation
    void this.deps.queue.redo(chapter.id).then((result) => {
      if (generation !== this.generation || (!result.ok && result.error.kind === 'cancelled')) return
      this.later(async () => {
        if (result.ok) return this.swap(chapter.id)
        const waiting = this.redoWaiting(chapter.id).filter((m) => m.sendState === 'sending')
        for (const m of waiting) await this.setSendState(m, 'failed')
        if (waiting.length > 0) this.emit()
      })
    })
  }

  /** 在等这一章换上的指令（转圈或者感叹号） */
  private redoWaiting(chapterId: string): MessageRow[] {
    return [...this.messages.values()].flat().filter((m) => waitsForRedo(m) && m.targetId === chapterId && m.sendState !== undefined)
  }

  /** 整章重来的新结果都好了：换上（applyRedo），重新读这一章和人物，等它的指令不转圈了。没在等换上的什么都不做 */
  private async swap(chapterId: string): Promise<void> {
    const book = this.book
    if (!book || !(await applyRedo(this.deps.db, chapterId))) return
    await this.reloadChapter(chapterId)
    this.characters = await loadCharacters(this.deps.db, book.id)
    for (const m of this.redoWaiting(chapterId)) await this.setSendState(m, undefined)
    this.swapCount++
    this.emit()
    this.schedule()
  }

  /** 换正在发的那一章：存进数据库，预处理跟着换；原来那一章的转圈、感叹号不再有用，去掉（"第N章重来"的留到那一章换上） */
  private async setActive(chapter: ChapterRow): Promise<void> {
    const book = this.book!
    const old = this.activeChapter()
    if (old && old !== chapter) {
      for (const m of this.messages.get(old.id) ?? []) if (m.sendState !== undefined && !waitsForRedo(m)) await this.setSendState(m, undefined)
    }
    book.activeChapterId = chapter.id
    this.rushChapterId = null
    await this.loadMessages(chapter.id)
    await this.deps.db.books.update(book.id, { activeChapterId: chapter.id })
    this.deps.queue.refresh(chapter.id) // 预处理按新的"正在发的那一章 + 后面 10 章"来
    this.emit()
    this.schedule()
  }

  /** "继续"和跳章：这一章生成好的马上全部发出来；还要等生成的，你的消息旁边转圈，失败了显示感叹号 */
  private async rush(chapter: ChapterRow, mine: MessageRow): Promise<void> {
    this.rushChapterId = chapter.id
    if (chapter.status === 'done') return
    if (readyCount(chapter, this.messages.get(chapter.id)!) <= chapter.sentCount) await this.setSendState(mine, 'sending')
    this.requestFor(chapter)
  }

  /** 让预处理先做这一章；做不成（连不上、Key 不对……）就把还在转圈的消息改成感叹号 */
  private requestFor(chapter: ChapterRow): void {
    const generation = this.generation
    void this.deps.queue.request(chapter.id).then((result) => {
      if (generation !== this.generation || result.ok || result.error.kind === 'cancelled') return
      this.later(async () => {
        if (this.activeChapter() !== chapter) return
        const waiting = (this.messages.get(chapter.id) ?? []).filter((m) => m.sendState === 'sending')
        for (const m of waiting) await this.setSendState(m, 'failed')
        if (waiting.length > 0) this.emit()
      })
    })
  }

  /**
   * 你发的消息放在正在发的那一章已经发出的最后一条后面（设计文档第 5 节的 seq、sub），马上算发出。
   * kind 是 rename 时是改群名的灰字：同一个事务里把书的群名改成 text。
   * pat（拍一拍的灰字）、reply（小助手回你的话）也这样排；extra 是它们的 targetId、speakerId
   */
  private async addMine(
    chapter: ChapterRow,
    text: string,
    kind: 'mine' | 'rename' | 'pat' | 'reply' = 'mine',
    extra: Partial<Pick<MessageRow, 'speakerId' | 'targetId'>> = {},
  ): Promise<MessageRow> {
    const { db, clock } = this.deps
    const messages = this.messages.get(chapter.id)!
    const seq = messages[chapter.sentCount - 1]?.seq ?? -1
    const sub = Math.max(0, ...messages.filter((m) => m.seq === seq).map((m) => m.sub)) + 1
    const row = { bookId: chapter.bookId, chapterId: chapter.id, seq, sub, unitIds: [], kind, text, speakerId: null, ...extra }
    const first = chapter.sentCount === 0 // 跳到没进群的章节：书签是这一章的第一条
    const now = clock.now()
    const id = await db.transaction('rw', [db.messages, db.chapters, db.books], async () => {
      const added = await db.messages.add(row)
      await db.chapters.update(chapter.id, first ? { sentCount: 1, sentAt: now } : { sentCount: chapter.sentCount + 1 })
      if (kind === 'rename') await db.books.update(chapter.bookId, { groupName: text })
      return added
    })
    const message: MessageRow = { ...row, id }
    messages.splice(chapter.sentCount, 0, message)
    chapter.sentCount += 1
    if (first) chapter.sentAt = now
    return message
  }

  /** 小助手回你的话（需求 READ-23）：紧接在你那条后面，说话的是旁白 */
  private async addReply(chapter: ChapterRow, text: string): Promise<void> {
    const narrator = this.characters.find((c) => c.isNarrator)
    await this.addMine(chapter, text, 'reply', { speakerId: narrator?.id ?? null })
  }

  /** 停下或者接着发（设计文档 6.6）：存在书上，重新打开还是这样 */
  private async setPaused(on: boolean): Promise<void> {
    const book = this.book!
    if (on) book.paused = true
    else delete book.paused
    await this.deps.db.books.update(book.id, { paused: on ? true : undefined })
  }

  private async setSendState(message: MessageRow, state: 'sending' | 'failed' | undefined): Promise<void> {
    if (state === undefined) delete message.sendState
    else message.sendState = state
    await this.deps.db.messages.update(message.id, { sendState: state })
  }

  /** 预处理存好了一批：更新这一章，消息重新读，人物也重新读（可能有新人物、改了名字）；整章重来全好了就换上 */
  private async onBatch(chapterId: string): Promise<void> {
    const chapter = await this.reloadChapter(chapterId)
    if (!this.book || !chapter) return
    this.characters = await loadCharacters(this.deps.db, this.book.id)
    if (redoReady(chapter)) await this.swap(chapterId)
    this.emit()
    this.schedule()
  }

  /** 这一章在数据库里变了（存好一批、重做、换上）：更新内存里的这一章；消息读进过内存的重新读 */
  private async reloadChapter(chapterId: string): Promise<ChapterRow | undefined> {
    const chapter = this.chapters.find((c) => c.id === chapterId)
    const fresh = await this.deps.db.chapters.get(chapterId)
    if (!chapter || !fresh) return undefined
    chapter.doneBatches = fresh.doneBatches
    chapter.status = fresh.status
    chapter.rawFallback = fresh.rawFallback
    chapter.failReason = fresh.failReason
    chapter.sentCount = fresh.sentCount
    if (fresh.redo) chapter.redo = fresh.redo
    else delete chapter.redo
    if (this.messages.has(chapterId)) {
      this.messages.delete(chapterId)
      await this.loadMessages(chapterId)
    }
    return chapter
  }

  /**
   * 打开时收拾上次留下的转圈、感叹号：别的章节的去掉；正在发的那一章的感叹号留着，等你点。
   * 正在发的那一章还在转圈（上次的"继续"没等到）：生成好的马上全部发出来；没生成完就接着要，生成完了就不用转圈了。
   * 整章重来（需求 AI-08）：全好了没换上的换上，没做完的接着做；"第N章重来"的转圈、感叹号留到那一章换上
   */
  private async recover(): Promise<void> {
    const active = this.activeChapter()
    for (const [chapterId, list] of this.messages) {
      for (const m of list) {
        if (m.sendState === undefined) continue
        if (waitsForRedo(m)) {
          if (!this.chapters.find((c) => c.id === m.targetId)?.redo) await this.setSendState(m, undefined)
        } else if (chapterId !== active?.id) await this.setSendState(m, undefined)
        else if (m.sendState === 'sending') this.rushChapterId = chapterId
      }
    }
    for (const c of this.chapters) {
      if (!c.redo) continue
      if (redoReady(c)) await this.swap(c.id)
      else this.redoFor(c)
    }
    if (!active || this.rushChapterId !== active.id) return
    if (active.status !== 'done') return this.requestFor(active)
    for (const m of this.messages.get(active.id)!) if (m.sendState === 'sending' && !waitsForRedo(m)) await this.setSendState(m, undefined)
  }

  private async loadMessages(chapterId: string): Promise<MessageRow[]> {
    const loaded = this.messages.get(chapterId)
    if (loaded) return loaded
    const list = await messagesOf(this.deps.db, chapterId)
    this.messages.set(chapterId, list)
    return list
  }

  /** 已经发出的消息里按 id 找，连同它那一章已经发出的消息 */
  private findSent(messageId: number): { message: MessageRow; all: MessageRow[] } | null {
    for (const c of this.chapters) {
      const all = this.messages.get(c.id) ?? []
      const message = all.slice(0, c.sentCount).find((m) => m.id === messageId)
      if (message) return { message, all }
    }
    return null
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener()
      } catch (e) {
        console.error('Reader 的监听函数出错', e) // 界面的问题不能让发消息停下
      }
    }
  }

  /** 改动一个接一个做（前一个出错不影响后一个）。出错写进日志，返回的 Promise 也带着这个错误 */
  private enqueue(task: () => Promise<void>): Promise<void> {
    const run = this.queue.then(task)
    this.queue = run.catch((e: unknown) => console.error('Reader 出错', e))
    return run
  }

  /** 排进去就不管了（出错已经写进日志） */
  private later(task: () => Promise<void>): void {
    this.enqueue(task).catch(() => undefined)
  }
}
