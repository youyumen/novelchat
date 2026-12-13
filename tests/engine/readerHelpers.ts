import type { MessageDraft } from '../../src/core/model'
import { patText } from '../../src/core/read/input'
import { chaptersOf } from '../../src/db/queries'
import { newId, type NovelDb } from '../../src/db/schema'
import { saveSendSpeed } from '../../src/db/settings'
import { importBook } from '../../src/engine/books'
import type { Clock } from '../../src/engine/clock'
import { commitBatch, loadCharacters } from '../../src/engine/commit'
import type { ProcessorEvent, RequestResult } from '../../src/engine/processor'
import { Reader, type ReaderQueue } from '../../src/engine/reader'
import type { TimelineItem } from '../../src/engine/timeline'
import { fileOf, freshDb } from './helpers'

/** 导入时间：2026 年 12 月 4 日 21:30（本地时间） */
export const IMPORTED_AT = new Date(2026, 11, 4, 21, 30).getTime()

/** 假时钟：advance() 时按时间顺序调到点的定时器，每调一个都等 settle() 做完 */
export class FakeClock implements Clock {
  private time: number
  private timers: { at: number; order: number; fn: () => void }[] = []
  private order = 0

  constructor(start: number) {
    this.time = start
  }

  now(): number {
    return this.time
  }

  after(ms: number, fn: () => void): () => void {
    const timer = { at: this.time + ms, order: this.order++, fn }
    this.timers.push(timer)
    return () => {
      this.timers = this.timers.filter((t) => t !== timer)
    }
  }

  /** 还在等的定时器，各自还差多少毫秒 */
  get waits(): number[] {
    return this.timers.map((t) => t.at - this.time)
  }

  async advance(ms: number, settle: () => Promise<void>): Promise<void> {
    const end = this.time + ms
    await settle()
    for (;;) {
      const due = this.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.order - b.order)[0]
      if (!due) break
      this.timers = this.timers.filter((t) => t !== due)
      this.time = due.at
      due.fn()
      await settle()
    }
    this.time = end
  }
}

/** 假的预处理队列：记下调用；request()、redo() 等 finish() 给结果；batchDone() 假装存好了一批 */
export class FakeQueue implements ReaderQueue {
  books: (string | null)[] = []
  requests: string[] = []
  /** redo() 要的章节（整章重来，需求 AI-08） */
  redos: string[] = []
  refreshes = 0
  /** nudge() 调了几次（读到的章节变了） */
  nudges = 0
  /** refresh() 收到的"正在发的那一章" */
  refreshed: string[] = []
  private readonly listeners = new Set<(event: ProcessorEvent) => void>()
  private readonly waiting = new Map<string, ((result: RequestResult) => void)[]>()

  setBook(bookId: string | null): void {
    this.books.push(bookId)
  }

  request(chapterId: string): Promise<RequestResult> {
    this.requests.push(chapterId)
    return new Promise((resolve) => this.waiting.set(chapterId, [...(this.waiting.get(chapterId) ?? []), resolve]))
  }

  redo(chapterId: string): Promise<RequestResult> {
    this.redos.push(chapterId)
    return new Promise((resolve) => this.waiting.set(chapterId, [...(this.waiting.get(chapterId) ?? []), resolve]))
  }

  refresh(activeChapterId: string): void {
    this.refreshes++
    this.refreshed.push(activeChapterId)
  }

  nudge(): void {
    this.nudges++
  }

  onChange(listener: (event: ProcessorEvent) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  batchDone(bookId: string, chapterId: string): void {
    for (const listener of this.listeners) listener({ type: 'batch', bookId, chapterId })
  }

  finish(chapterId: string, result: RequestResult = { ok: true }): void {
    for (const resolve of this.waiting.get(chapterId) ?? []) resolve(result)
    this.waiting.delete(chapterId)
  }
}

/**
 * 假装 AI 处理好了一章的第 batch 批，存进数据库。
 * lines 每一项一条消息："名字：文字"是这个人说的（人物表里没有就新加），其他是旁白
 */
export async function fillBatch(db: NovelDb, chapterId: string, batch: number, lines: string[]): Promise<void> {
  const chapter = (await db.chapters.get(chapterId))!
  const characters = await loadCharacters(db, chapter.bookId)
  const narrator = characters.find((c) => c.isNarrator)!
  const newCharacters: { id: string; name: string; aliases: string[]; isNarrator: boolean }[] = []
  const messages = lines.map((line, i): MessageDraft => {
    const unitIds = [batch * 100 + i + 1]
    const said = /^(.+?)：(.+)$/.exec(line)
    if (!said) return { unitIds, kind: 'narration', text: line, speakerId: narrator.id }
    const name = said[1]!
    let who = [...characters, ...newCharacters].find((c) => c.name === name)
    if (!who) {
      who = { id: newId(), name, aliases: [], isNarrator: false }
      newCharacters.push(who)
    }
    return { unitIds, kind: 'dialogue', text: said[2]!, speakerId: who.id }
  })
  await commitBatch(db, chapterId, batch, { kind: 'ai', output: { messages, newCharacters, characterUpdates: [] } })
}

/** 测试里的速度：每条等 1 秒（档位 11），好算 */
export const TEST_SPEED = 11

/** 一本书 + 假时钟 + 假队列 + Reader（还没打开）。chapters 按顺序；速度是 TEST_SPEED */
export async function setup(text: string) {
  const db = freshDb()
  await saveSendSpeed(db, TEST_SPEED)
  const bookId = await importBook(db, fileOf('书.txt', text), '群', { now: () => IMPORTED_AT, random: () => 0.5 })
  const chapters = await chaptersOf(db, bookId)
  const clock = new FakeClock(IMPORTED_AT + 60_000)
  const queue = new FakeQueue()
  const reader = new Reader({ db, queue, clock })
  const settle = () => reader.settled()
  /** 时间往前走 ms 毫秒 */
  const wait = (ms: number) => clock.advance(ms, settle)
  return { db, bookId, chapters, clock, queue, reader, settle, wait }
}

/**
 * 聊天记录写成文字：分隔条是【章节名】，进群提示是"+名字"，换场景是"~换场景~"，你的消息前面加"我:"，改群名写成"改名:新名字"，
 * 小助手回你的话前面加"回:"，拍一拍写成灰字原样，转圈和感叹号写在后面
 */
export function shown(reader: Reader): string[] {
  return reader.timeline().map((item: TimelineItem) => {
    if (item.type === 'divider') return `【${item.title}】`
    if (item.type === 'join') return `+${reader.character(item.characterId)?.name ?? '?'}`
    if (item.type === 'gap') return '~换场景~'
    const m = item.message
    if (m.kind === 'rename') return `改名:${m.text}`
    if (m.kind === 'pat') return patText(m.targetId === 'me' ? null : m.text)
    if (m.kind === 'reply') return `回:${m.text}`
    if (m.kind === 'mine') return `我:${m.text}${m.sendState === 'sending' ? ' …' : m.sendState === 'failed' ? ' !' : ''}`
    return m.text
  })
}

/** 三章，每章一批（正文短） */
export const THREE = '第一章 夜\n正文一。\n第二章 雨\n正文二。\n第三章 晴\n正文三。'
