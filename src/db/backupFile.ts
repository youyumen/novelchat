import type { BookRow, ChapterRow, CharacterRow, DmRow, FriendRow, MessageRow, UsageRow } from './schema'

/**
 * 备份文件（计划 10）：格式、文件名、读文件时的检查、恢复时补哪些行。都是纯函数，不碰数据库。
 * 读写数据库在 db/backup.ts。
 */

export const BACKUP_KIND = 'workbench-backup'
/** 以后改格式就加 1；比这个新的备份不认（要先更新 App） */
export const BACKUP_FORMAT = 1
/** 微信团队私聊的 chatId（和 skins/wechat/team.ts 的 TEAM_ID 一样；数据层不能引用皮肤） */
export const TEAM_CHAT_ID = 'team'

/** 备份里的数据：七张表的行。消息、私聊、账单去掉自动编号（只在本机有意义，恢复时重新编） */
export interface BackupData {
  books: BookRow[]
  chapters: ChapterRow[]
  characters: CharacterRow[]
  messages: Omit<MessageRow, 'id'>[]
  friends: FriendRow[]
  dms: Omit<DmRow, 'id'>[]
  usage: Omit<UsageRow, 'id'>[]
}

/** 整个备份文件 */
export interface BackupFile extends BackupData {
  kind: typeof BACKUP_KIND
  format: number
  /** 做备份的工作台版本 */
  appVersion: string
  exportedAt: number
}

/** 从数据库里读出来的七张表（带自动编号） */
export interface BackupTables {
  books: BookRow[]
  chapters: ChapterRow[]
  characters: CharacterRow[]
  messages: MessageRow[]
  friends: FriendRow[]
  dms: DmRow[]
  usage: UsageRow[]
}

const TABLES = ['books', 'chapters', 'characters', 'messages', 'friends', 'dms', 'usage'] as const

const pad = (n: number) => String(n).padStart(2, '0')

/** 工作台备份-20261207-1930.json（手机上的本地时间） */
export function backupFileName(now: number): string {
  const d = new Date(now)
  const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
  return `工作台备份-${date}-${pad(d.getHours())}${pad(d.getMinutes())}.json`
}

function withoutId<T extends { id: number }>(row: T): Omit<T, 'id'> {
  const { id: _id, ...rest } = row
  return rest
}

/** 拼成备份文件；消息、私聊、账单去掉自动编号 */
export function makeBackup(tables: BackupTables, appVersion: string, now: number): BackupFile {
  return {
    kind: BACKUP_KIND,
    format: BACKUP_FORMAT,
    appVersion,
    exportedAt: now,
    books: tables.books,
    chapters: tables.chapters,
    characters: tables.characters,
    messages: tables.messages.map(withoutId),
    friends: tables.friends,
    dms: tables.dms.map(withoutId),
    usage: tables.usage.map(withoutId),
  }
}

/** 七张表都是空的（什么都不用备份） */
export function isEmptyBackup(data: BackupData): boolean {
  return TABLES.every((t) => data[t].length === 0)
}

export type ParseError = 'not-backup' | 'too-new'

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 读备份文件：不是 JSON、不是这个格式 → not-backup；新版本 App 做的 → too-new。每一行对不对留给 planRestore */
export function parseBackup(text: string): BackupFile | ParseError {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return 'not-backup'
  }
  if (!isObject(value) || value.kind !== BACKUP_KIND || typeof value.format !== 'number') return 'not-backup'
  if (value.format > BACKUP_FORMAT) return 'too-new'
  if (!TABLES.every((t) => Array.isArray(value[t]))) return 'not-backup'
  return value as unknown as BackupFile
}

/** 私聊消息按"聊天对象 + 时间 + 内容"认 */
export const dmKey = (d: Pick<DmRow, 'chatId' | 'at' | 'text'>): string => JSON.stringify([d.chatId, d.at, d.text])
/** 账单按"时间 + 章节 + tokens"认 */
export const usageKey = (u: Pick<UsageRow, 'at' | 'chapterId' | 'total'>): string => JSON.stringify([u.at, u.chapterId, u.total])

/** 手机上已经有的 */
export interface ExistingKeys {
  books: Set<string>
  friends: Set<string>
  /** dmKey */
  dms: Set<string>
  /** usageKey */
  usage: Set<string>
}

/** 恢复时要写进去的行，和确认框要用的数字 */
export interface RestorePlan extends BackupData {
  /** 手机上没有的群聊有几个 */
  newBooks: number
  /** 有没有手机上没有的朋友、私聊或账单 */
  hasOthers: boolean
}

const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number'
const rowsOf = <T>(rows: T[]): T[] => rows.filter((r) => isObject(r))

/**
 * 按设计文档第 5 节算出要补哪些行（合并，不覆盖）：
 * - 群聊按书的 id：手机上已经有就整本跳过，没有就整本加；
 * - 朋友按 id；私聊、账单按 dmKey、usageKey 去重（备份里自己重复的也只要一条）；
 * - 私聊的聊天对象在手机上和备份里都没有（也不是微信团队）的跳过；
 * - 对不上的行（缺 id、章节所属的书不在备份里……）丢掉。
 */
export function planRestore(backup: BackupData, existing: ExistingKeys): RestorePlan {
  const books = rowsOf(backup.books).filter((b) => isStr(b.id) && !existing.books.has(b.id))
  const bookIds = new Set(books.map((b) => b.id))
  const chapters = rowsOf(backup.chapters).filter((c) => isStr(c.id) && bookIds.has(c.bookId))
  const chapterIds = new Set(chapters.map((c) => c.id))
  const characters = rowsOf(backup.characters).filter((c) => isStr(c.id) && bookIds.has(c.bookId))
  const messages = rowsOf(backup.messages).filter((m) => bookIds.has(m.bookId) && chapterIds.has(m.chapterId))

  const allFriends = rowsOf(backup.friends).filter((f) => isStr(f.id))
  const friends = allFriends.filter((f) => !existing.friends.has(f.id))
  const chats = new Set([TEAM_CHAT_ID, ...existing.friends, ...allFriends.map((f) => f.id)])
  const seenDms = new Set(existing.dms)
  const dms = rowsOf(backup.dms).filter((d) => {
    if (!isStr(d.chatId) || !isNum(d.at) || !isStr(d.text) || !chats.has(d.chatId)) return false
    const key = dmKey(d)
    if (seenDms.has(key)) return false
    seenDms.add(key)
    return true
  })
  const seenUsage = new Set(existing.usage)
  const usage = rowsOf(backup.usage).filter((u) => {
    if (!isNum(u.at) || !isNum(u.total)) return false
    const key = usageKey(u)
    if (seenUsage.has(key)) return false
    seenUsage.add(key)
    return true
  })

  return {
    books,
    chapters,
    characters,
    messages,
    friends,
    dms,
    usage,
    newBooks: books.length,
    hasOthers: friends.length + dms.length + usage.length > 0,
  }
}
