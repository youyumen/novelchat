import type { AiError, AiErrorKind } from '../core/ai/chat'
import { chapterRange } from '../db/queries'
import type { ChapterRow } from '../db/schema'
import { pendingBatches } from './commit'
import { runBatch, type RunDeps } from './runBatch'

/** 最多同时这么多个请求（设计文档 6.5） */
export const MAX_CONCURRENT = 2
/** 读到的那一章后面再预处理这么多章 */
export const AHEAD_CHAPTERS = 10
/** 连不上这类问题隔这么久重试；都失败了就停下 */
export const RETRY_DELAYS_MS = [2000, 8000, 30000]
/** 过一会儿可能就好了的问题；其他问题（Key 不对、余额不足、设置不对……）重试也没用 */
const RETRYABLE: ReadonlySet<AiErrorKind> = new Set<AiErrorKind>(['network', 'timeout', 'rateLimit', 'server', 'badResponse'])

/** batch：一章又存好了一批；status：停下了或者接着做了（看 error） */
export type ProcessorEvent = { type: 'batch'; bookId: string; chapterId: string } | { type: 'status' }

export type RequestResult = { ok: true } | { ok: false; error: AiError }

export interface ProcessorDeps extends Omit<RunDeps, 'serialize'> {
  sleep: (ms: number) => Promise<void>
}

interface Job {
  bookId: string
  chapterId: string
  batch: number
}

const keyOf = (chapterId: string, batch: number) => `${chapterId}#${batch}`

/**
 * 预处理队列（设计文档 6.5）。一次只管一本书：先做 request() 要的章节，再做整章重来的章节（redo()），
 * 再做正在发的那一章，再做读到的那一章和后面 10 章。
 * 连不上就退避重试；还不行，或者 Key 不对这类问题，就停下（error 写明原因），等 resume()。
 */
export class Processor {
  /** 停下的原因；null = 没停 */
  get error(): AiError | null {
    return this.stopError
  }

  private stopError: AiError | null = null
  private bookId: string | null = null
  /** request() 要的章节，越靠前越先做 */
  private urgent: string[] = []
  /** 整章重来的章节（需求 AI-08），先要的先做；换章不取消，换书清掉 */
  private redoIds: string[] = []
  private readonly running = new Set<string>()
  private pumping = false
  private pumpAgain = false
  private readonly waiters = new Map<string, ((result: RequestResult) => void)[]>()
  private idleWaiters: (() => void)[] = []
  /** 正在退避等待的请求：resume() 叫醒它们马上重试 */
  private readonly wakers = new Set<() => void>()
  private readonly listeners = new Set<(event: ProcessorEvent) => void>()
  /** serialize 用的队尾 */
  private lock: Promise<unknown> = Promise.resolve()
  private readonly deps: ProcessorDeps

  constructor(deps: ProcessorDeps) {
    this.deps = deps
  }

  /** 进度或状态变了就通知（界面用来刷新）；返回取消订阅的函数 */
  onChange(listener: (event: ProcessorEvent) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /**
   * 换一本书（null = 什么都不做）。正在跑的请求跑完照样存，但不再为旧书开新的、也不再重试。
   * 停下的状态不变（设置页还要显示原因）；要重试调 resume()。
   */
  setBook(bookId: string | null): void {
    if (bookId === this.bookId) return
    this.bookId = bookId
    this.urgent = []
    this.redoIds = []
    this.notifyAll({ ok: false, error: { kind: 'cancelled', message: '换了一本书' } })
    for (const wake of [...this.wakers]) wake() // 旧书在退避等待的请求醒来发现换书了就结束，不再占着名额
    this.pump()
  }

  /** 先处理这一章（跳章、点"继续"时用）。这一章每批都好了、或者停下了才返回 */
  request(chapterId: string): Promise<RequestResult> {
    if (this.bookId === null) return Promise.resolve({ ok: false, error: { kind: 'cancelled', message: '没有打开的书' } })
    this.urgent = [chapterId, ...this.urgent.filter((id) => id !== chapterId)]
    const result = new Promise<RequestResult>((resolve) => {
      this.waiters.set(chapterId, [...(this.waiters.get(chapterId) ?? []), resolve])
    })
    this.resume()
    return result
  }

  /**
   * 整章重来（需求 AI-08）：这一章要做的批（没存过的，和要换、还没有新结果的）排在 request() 要的后面先做。
   * 和 request() 一样清掉停下的原因接着做；不一样的是换章不取消，换书才清掉。这一章没有要做的批了、或者停下了才返回
   */
  redo(chapterId: string): Promise<RequestResult> {
    if (this.bookId === null) return Promise.resolve({ ok: false, error: { kind: 'cancelled', message: '没有打开的书' } })
    if (!this.redoIds.includes(chapterId)) this.redoIds.push(chapterId)
    const result = new Promise<RequestResult>((resolve) => {
      this.waiters.set(chapterId, [...(this.waiters.get(chapterId) ?? []), resolve])
    })
    this.resume()
    return result
  }

  /** 清掉停下的原因，接着处理（设置改了、联网了、点了重试） */
  resume(): void {
    if (this.stopError) {
      this.stopError = null
      this.emit({ type: 'status' })
    }
    for (const wake of [...this.wakers]) wake()
    this.pump()
  }

  /**
   * 正在发的那一章变了：按新的范围（这一章，加上读到的那一章和后面 10 章）接着预处理。
   * 之前 request() 要的别的章节不再优先（跳章跳过去的，设计文档 6.7），等它们的 request() 返回"取消"；已经在跑的批照样跑完。
   * 停下了不重试，退避等待也不叫醒（只有 resume() 会，设计文档 6.5）
   */
  refresh(activeChapterId: string): void {
    const dropped = this.urgent.filter((id) => id !== activeChapterId)
    this.urgent = this.urgent.filter((id) => id === activeChapterId)
    for (const id of dropped) this.notify(id, { ok: false, error: { kind: 'cancelled', message: '换了一章' } })
    this.pump()
  }

  /**
   * 读到的章节变了（设计文档 6.5）：范围跟着往后挪，接着预处理。
   * 和 refresh() 一样不重试停下的、不叫醒退避等待；也不取消 request() 要的章节
   */
  nudge(): void {
    this.pump()
  }

  /** 没有要开的、也没有在跑的请求时返回（测试用） */
  whenIdle(): Promise<void> {
    return new Promise((resolve) => {
      this.idleWaiters.push(resolve)
      this.checkIdle()
    })
  }

  private emit(event: ProcessorEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event)
      } catch (e) {
        console.error('Processor 的监听函数出错', e) // 界面的问题不能让队列停下
      }
    }
  }

  /** 让任务一个接一个跑（前一个出错不影响后一个） */
  private serialize<T>(task: () => Promise<T>): Promise<T> {
    const result = this.lock.then(task)
    this.lock = result.catch(() => undefined)
    return result
  }

  /** 有空位就开新请求。同一时间只有一个 fill 在跑；跑的时候又有变化，跑完再来一遍 */
  private pump(): void {
    if (this.pumping) {
      this.pumpAgain = true
      return
    }
    this.pumping = true
    this.pumpAgain = false
    void this.fill()
      .catch((e: unknown) => this.stop({ kind: 'internal', message: String(e) }))
      .finally(() => {
        this.pumping = false
        if (this.pumpAgain) this.pump()
        else this.checkIdle()
      })
  }

  private async fill(): Promise<void> {
    // 没有空位也要看一遍：request() 要的章节可能已经好了，要马上告诉它，不能等正在跑的请求
    while (!this.stopError) {
      const job = await this.nextJob()
      if (!job || this.stopError || this.running.size >= MAX_CONCURRENT) return
      this.start(job)
    }
  }

  /**
   * 下一批要处理的：先 request() 要的章节，再整章重来的章节，再正在发的那一章，再读到的那一章和后面 10 章；每章从前往后。
   * 读到的那一章是阅读位置所在的章节，还没读过就用正在发的那一章
   */
  private async nextJob(): Promise<Job | null> {
    const bookId = this.bookId
    if (bookId === null) return null
    const { db } = this.deps
    const urgentIds = [...this.urgent]
    const redoIds = [...this.redoIds]
    const book = await db.books.get(bookId)
    const active = book ? await db.chapters.get(book.activeChapterId) : undefined
    const readId = book?.readPosition?.chapterId
    const reading = (readId === undefined ? undefined : await db.chapters.get(readId)) ?? active
    const ahead = reading ? await chapterRange(db, bookId, reading.index, reading.index + AHEAD_CHAPTERS) : []
    const asked = await db.chapters.bulkGet([...urgentIds, ...redoIds])
    if (bookId !== this.bookId) return null

    const candidates: ChapterRow[] = []
    ;[...urgentIds, ...redoIds].forEach((id, i) => {
      const chapter = asked[i]
      if (chapter && chapter.bookId === bookId) candidates.push(chapter)
      else this.finish(id, { ok: false, error: { kind: 'cancelled', message: '找不到这一章' } })
    })
    for (const chapter of [...candidates, ...(active ? [active] : []), ...ahead]) {
      const pending = pendingBatches(chapter)
      if (pending.length === 0) {
        this.finish(chapter.id, { ok: true })
        continue
      }
      for (const batch of pending) {
        if (!this.running.has(keyOf(chapter.id, batch))) return { bookId, chapterId: chapter.id, batch }
      }
    }
    return null
  }

  private start(job: Job): void {
    const key = keyOf(job.chapterId, job.batch)
    this.running.add(key)
    void this.run(job).finally(() => {
      this.running.delete(key)
      this.pump()
    })
  }

  private async run({ bookId, chapterId, batch }: Job): Promise<void> {
    const { db, chat } = this.deps
    const deps: RunDeps = { db, chat, serialize: (task) => this.serialize(task) }
    try {
      for (let retry = 0; ; retry++) {
        const outcome = await runBatch(deps, chapterId, batch)
        if (outcome.type === 'done') break
        if (RETRYABLE.has(outcome.error.kind) && retry < RETRY_DELAYS_MS.length) {
          await this.wait(RETRY_DELAYS_MS[retry]!)
          if (this.stopError || this.bookId !== bookId) return // 别的请求已经让队列停下了，或者换了一本书
          continue
        }
        await db.chapters.update(chapterId, { failReason: outcome.error.kind })
        if (this.bookId === bookId) this.stop(outcome.error) // 旧书的问题不让新书停下
        return
      }
      const chapter = await db.chapters.get(chapterId)
      if (!chapter) return
      this.emit({ type: 'batch', bookId: chapter.bookId, chapterId })
      if (pendingBatches(chapter).length === 0) this.finish(chapterId, { ok: true })
    } catch (e) {
      this.stop({ kind: 'internal', message: String(e) })
    }
  }

  /** 退避等待 ms 毫秒；resume() 会提前叫醒 */
  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        this.wakers.delete(done)
        resolve()
      }
      this.wakers.add(done)
      void this.deps.sleep(ms).then(done, done) // sleep 失败了也当等完了，不然会一直卡在这里
    })
  }

  /** 停下：记下第一个原因，等着的 request() 都返回这个原因 */
  private stop(error: AiError): void {
    const reason = this.stopError ?? error
    if (!this.stopError) {
      this.stopError = reason
      this.emit({ type: 'status' })
    }
    this.notifyAll({ ok: false, error: reason })
  }

  /** 这一章好了（或者找不到了）：不再优先，告诉等它的 request()、redo() */
  private finish(chapterId: string, result: RequestResult): void {
    this.urgent = this.urgent.filter((id) => id !== chapterId)
    this.redoIds = this.redoIds.filter((id) => id !== chapterId)
    this.notify(chapterId, result)
  }

  private notify(chapterId: string, result: RequestResult): void {
    const list = this.waiters.get(chapterId)
    if (!list) return
    this.waiters.delete(chapterId)
    for (const resolve of list) resolve(result)
  }

  private notifyAll(result: RequestResult): void {
    for (const chapterId of [...this.waiters.keys()]) this.notify(chapterId, result)
  }

  private checkIdle(): void {
    if (this.pumping || this.running.size > 0) return
    const list = this.idleWaiters
    this.idleWaiters = []
    for (const resolve of list) resolve()
  }
}
