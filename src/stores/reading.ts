import { defineStore } from 'pinia'
import { getCurrentScope, onScopeDispose, shallowRef } from 'vue'
import type { SendSpeed } from '../core/read/speed'
import type { CharacterRow } from '../db/schema'
import { reader as appReader } from '../engine/app'
import type { ChapterEntry, Reader } from '../engine/reader'
import { messagesBy, searchMessages, unreadBelow, type FoundMessage, type TimelineItem } from '../engine/timeline'

/** 群聊里显示一张插图要的：图片地址（object URL）和原图大小 */
export interface ChatImage {
  src: string
  width: number
  height: number
}

/**
 * 正在读的书（群聊页用）：包一层 reader，reader 每次变化都重新取一遍，存进 shallowRef
 * （不让 Vue 深层追踪几万条消息）。动作直接转给 reader。
 */
export function makeReading(reader: Reader) {
  const bookId = shallowRef<string | null>(null)
  const groupName = shallowRef('')
  const timeline = shallowRef<TimelineItem[]>([])
  /** 群成员（不含你）；群人数是它的长度 + 1 */
  const members = shallowRef<CharacterRow[]>([])
  /** 上次读到的那条消息；null = 还没读过 */
  const positionId = shallowRef<number | null>(null)
  /** 右下角"N条新消息" */
  const unread = shallowRef<{ count: number; lastId: number | null }>({ count: 0, lastId: null })
  /** 章节列表（查找聊天记录 → 文件 → 打开 txt） */
  const chapters = shallowRef<ChapterEntry[]>([])
  /** 这本书的文件（txt 或 epub）：文件名、大小、导入时间 */
  const file = shallowRef<{ name: string; size: number; importedAt: number } | null>(null)
  /** 发消息的速度档位（"选择指令"的灰字用） */
  const speed = shallowRef<SendSpeed>(reader.speed)
  /** 这本书停着没有（"选择指令"的灰字用） */
  const paused = shallowRef(reader.paused)
  /** 整章重来换上了几次（需求 AI-08）：变了群聊页就滚回读到的那句 */
  const swaps = shallowRef(reader.swaps)
  /** 跳章以后，群聊页要把这一章的分隔条滚到顶上 */
  let scrollTarget: string | null = null
  /** 插图的 object URL：只留打开着的这本书的，换书、不用了就释放（计划 12） */
  let urls = { bookId: null as string | null, byNo: new Map<number, string>() }
  const releaseUrls = () => {
    for (const url of urls.byNo.values()) URL.revokeObjectURL(url)
    urls = { bookId: null, byNo: new Map() }
  }

  const pull = () => {
    bookId.value = reader.bookId
    groupName.value = reader.groupName ?? ''
    timeline.value = reader.timeline()
    members.value = reader.members()
    positionId.value = reader.positionMessageId()
    unread.value = unreadBelow(timeline.value, positionId.value)
    chapters.value = reader.chapterList()
    file.value = reader.file
    speed.value = reader.speed
    paused.value = reader.paused
    swaps.value = reader.swaps
  }
  const stop = reader.onChange(pull)
  if (getCurrentScope())
    onScopeDispose(() => {
      stop()
      releaseUrls()
    })
  pull()

  return {
    bookId,
    groupName,
    timeline,
    members,
    positionId,
    unread,
    chapters,
    file,
    speed,
    paused,
    swaps,
    /** 人物，按 id 找（名字、头像） */
    character: (id: string) => reader.character(id),
    /** 查找聊天记录：按关键字找群里显示着的消息，新的在前 */
    search: (keyword: string): FoundMessage[] => searchMessages(timeline.value, keyword),
    /** 查找聊天记录 → 群成员：这个人（你自己是 'me'）在群里显示着的消息，新的在前 */
    messagesBy: (who: string): FoundMessage[] => messagesBy(timeline.value, who),
    /** 打开着的书的第 no 张插图；找不到是 null */
    image(no: number): ChatImage | null {
      const row = reader.image(no)
      if (!row) return null
      if (urls.bookId !== reader.bookId) {
        releaseUrls()
        urls.bookId = reader.bookId
      }
      let src = urls.byNo.get(no)
      if (src === undefined) {
        src = URL.createObjectURL(row.data)
        urls.byNo.set(no, src)
      }
      return { src, width: row.width, height: row.height }
    },
    open: (id: string) => reader.open(id),
    /** 你在群里发消息；打字跳章时返回跳到的章节 id（群聊页滚过去），不然是 null */
    send: (text: string) => reader.send(text),
    /** 点开输入框、打字时 true，发出去、输入框收起时 false：打字时先不按速度发 */
    setTyping: (on: boolean) => reader.setTyping(on),
    /** 双击头像拍一拍：target 是人物 id，你自己是 'me'，某人是 null；没停就停，停着就继续 */
    pat: (target: string | null) => reader.pat(target),
    /** 改群名（计划 8）：只改打开着的这本书 */
    rename: (id: string, name: string) => reader.rename(id, name),
    retry: (messageId: number) => reader.retry(messageId),
    savePosition: (messageId: number) => reader.savePosition(messageId),
    markSeen: (characterIds: (string | null)[]) => reader.markSeen(characterIds),
    /** 章节列表里点一章（设计文档 6.7）；做完以后群聊页滚到这一章 */
    async jumpTo(chapterId: string): Promise<void> {
      await reader.jumpTo(chapterId)
      scrollTarget = chapterId
    },
    /** 群聊页取一次要滚到的章节（取了就清掉）；没有是 null */
    takeScrollTarget(): string | null {
      const target = scrollTarget
      scrollTarget = null
      return target
    },
  }
}

export const useReadingStore = defineStore('reading', () => makeReading(appReader))
