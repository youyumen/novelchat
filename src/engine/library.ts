import { bubbleText } from '../core/read/display'
import { isSceneBreak } from '../core/read/sceneBreak'
import { chaptersOf, messagesOf } from '../db/queries'
import type { CharacterRow, MessageRow, NovelDb } from '../db/schema'
import { loadCharacters } from './commit'
import { isByYou, visibleChapters } from './timeline'

/** 聊天列表里一本书的一行（设计文档第 7 节） */
export interface BookSummary {
  id: string
  groupName: string
  /** 群成员：旁白和读到过的人物，按出场顺序（群头像用，不含你） */
  members: CharacterRow[]
  /** 群人数：成员加上你 */
  memberCount: number
  /** 最后一条发进群的消息：人物的写成"林晚：……"，你发的不带名字，改群名写成 你修改群名为“X”；换场景的行不算；一条都没发是空的 */
  preview: string
  /** 聊天列表的时间和排序 */
  lastReadAt: number
}

/** 所有书的摘要，最近读的在前面 */
export async function bookSummaries(db: NovelDb): Promise<BookSummary[]> {
  const books = await db.books.orderBy('lastReadAt').reverse().toArray()
  return Promise.all(
    books.map(async (book): Promise<BookSummary> => {
      const characters = await loadCharacters(db, book.id)
      const members = characters.filter((c) => c.isNarrator || c.seen)
      const chapters = await chaptersOf(db, book.id)
      const active = chapters.find((c) => c.id === book.activeChapterId)
      const shown = active ? visibleChapters(chapters, active.index) : []
      let last: MessageRow | undefined
      for (let i = shown.length - 1; i >= 0 && last === undefined; i--) {
        const chapter = shown[i]!
        const sent = (await messagesOf(db, chapter.id)).slice(0, chapter.sentCount)
        for (let j = sent.length - 1; j >= 0 && last === undefined; j--) {
          const m = sent[j]!
          if (!(m.kind === 'narration' && isSceneBreak(m.text))) last = m
        }
      }
      return {
        id: book.id,
        groupName: book.groupName,
        members,
        memberCount: members.length + 1,
        preview: last ? previewOf(last, characters) : '',
        lastReadAt: book.lastReadAt,
      }
    }),
  )
}

/** 聊天列表里最后一条消息的写法：人物的前面加"名字："，"某人"也一样；你发的不带名字；改群名是 你修改群名为“X” */
export function previewOf(m: MessageRow, characters: CharacterRow[]): string {
  if (m.kind === 'rename') return `你修改群名为“${m.text}”`
  const text = bubbleText(m)
  if (isByYou(m)) return text
  const name = m.speakerId === null ? '某人' : (characters.find((c) => c.id === m.speakerId)?.name ?? '某人')
  return `${name}：${text}`
}
