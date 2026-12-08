import type { BookRow, ChapterRow, CharacterRow, DmRow, FriendRow, ImageRow, MessageRow, UsageRow } from '../../src/db/schema'

/** 备份测试用的假行（计划 10）：一本书 = 书、一章、旁白、一条消息 */

export const book = (id: string, over: Partial<BookRow> = {}): BookRow => ({
  id,
  title: `书${id}`,
  fileName: `书${id}.txt`,
  fileSize: 100,
  groupName: `群${id}`,
  readPosition: { chapterId: `${id}-c1`, unitId: 1 },
  activeChapterId: `${id}-c1`,
  lastReadAt: 1000,
  importedAt: 900,
  fakeTimeSeed: 7,
  ...over,
})

export const chapter = (bookId: string): ChapterRow => ({
  id: `${bookId}-c1`,
  bookId,
  index: 0,
  title: '第一章',
  rawText: '林晚推开门。',
  isPreface: false,
  batchCount: 1,
  doneBatches: [0],
  status: 'done',
  sentCount: 1,
  rawFallback: false,
})

export const narrator = (bookId: string): CharacterRow => ({
  id: `${bookId}-n`,
  bookId,
  name: '小助手',
  aliases: [],
  colorIndex: 0,
  isNarrator: true,
  seen: true,
})

export const message = (bookId: string, id = 1): MessageRow => ({
  id,
  bookId,
  chapterId: `${bookId}-c1`,
  seq: 0,
  sub: 0,
  unitIds: [1],
  kind: 'narration',
  text: '林晚推开门。',
  speakerId: `${bookId}-n`,
})

export const friend = (id: string): FriendRow => ({ id, name: `朋友${id}`, wxid: 'wxid_aaaaaaaaaaaaaa', avatar: 2, addedAt: 500 })

export const dm = (chatId: string, at: number, text: string, id = 1): DmRow => ({ id, chatId, at, text })

export const usage = (at: number, chapterId: string, id = 1): UsageRow => ({
  id,
  at,
  bookId: 'b1',
  chapterId,
  groupName: '群b1',
  model: 'deepseek-chat',
  hit: 0,
  miss: 10,
  output: 5,
  total: 15,
})

/** 一整本书的四种行 */
export const wholeBook = (id: string) => ({ book: book(id), chapter: chapter(id), narrator: narrator(id), message: message(id) })

/** 书 bookId 的第 no 张插图（计划 12）：图片就是 bytes 这几个字节 */
export const image = (bookId: string, no: number, bytes = [no, 1, 2]): ImageRow => ({
  bookId,
  no,
  data: new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
  type: 'image/png',
  width: 100,
  height: 50,
})
