import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { isZip } from '../core/import/epub'
import { MY_AVATAR_ID, type AvatarRow, type BookRow, type ChapterRow, type CharacterRow, type DmRow, type FriendRow, type ImageRow, type MessageRow, type UsageRow } from './schema'

/**
 * 备份文件（计划 10）：格式、文件名、读文件时的检查、恢复时补哪些行。都是纯函数，不碰数据库。
 * 读写数据库在 db/backup.ts。
 * 计划 12 起是 zip：backup.json 加上插图 images/<bookId>/<no>；1.0.7 做的 .json 备份照样能读。
 * 换头像起 zip 里还有 avatars/<id>（正在用的）和 avatars/<id>.prev（上一张）；格式号不变，旧 App 读到会忽略。
 */

export const BACKUP_KIND = 'workbench-backup'
/** 以后改格式就加 1；比这个新的备份不认（要先更新 App）。2：zip，带插图（计划 12） */
export const BACKUP_FORMAT = 2
/** zip 里的备份数据 */
export const BACKUP_JSON = 'backup.json'

/** 备份里的插图只记这些，图片本身在 zip 的 imagePath 里（计划 12） */
export type ImageMeta = Omit<ImageRow, 'data'>

/** 插图在 zip 里的位置 */
export const imagePath = (bookId: string, no: number): string => `images/${bookId}/${no}`
/**
 * 备份里的一个换过的头像：图片本身在 zip 的 avatarPath 里。
 * image、prev 是 true：有图片；false：程序画的默认头像；prev 没有：还没有上一张
 */
export interface AvatarMeta {
  id: string
  bookId: string
  image: boolean
  prev?: boolean
}

/** 头像在 zip 里的位置 */
export const avatarPath = (id: string, prev = false): string => `avatars/${id}${prev ? '.prev' : ''}`

/** 微信团队私聊的 chatId（和 skins/wechat/team.ts 的 TEAM_ID 一样；数据层不能引用皮肤） */
export const TEAM_CHAT_ID = 'team'

/** 备份里的数据：七张表的行，加上插图清单。消息、私聊、账单去掉自动编号（只在本机有意义，恢复时重新编） */
export interface BackupData {
  books: BookRow[]
  chapters: ChapterRow[]
  characters: CharacterRow[]
  messages: Omit<MessageRow, 'id'>[]
  friends: FriendRow[]
  dms: Omit<DmRow, 'id'>[]
  usage: Omit<UsageRow, 'id'>[]
  /** 格式 1 的备份没有，读的时候补成空的 */
  images: ImageMeta[]
  /** 换头像以前的备份没有，读的时候补成空的 */
  avatars: AvatarMeta[]
}

/** 整个备份文件 */
export interface BackupFile extends BackupData {
  kind: typeof BACKUP_KIND
  format: number
  /** 做备份的工作台版本 */
  appVersion: string
  exportedAt: number
}

/** 从数据库里读出来的七张表（带自动编号）和插图 */
export interface BackupTables {
  books: BookRow[]
  chapters: ChapterRow[]
  characters: CharacterRow[]
  messages: MessageRow[]
  friends: FriendRow[]
  dms: DmRow[]
  usage: UsageRow[]
  images: ImageRow[]
  avatars: AvatarRow[]
}

const TABLES = ['books', 'chapters', 'characters', 'messages', 'friends', 'dms', 'usage'] as const

const pad = (n: number) => String(n).padStart(2, '0')

/** 工作台备份-20261207-1930.zip（手机上的本地时间） */
export function backupFileName(now: number): string {
  const d = new Date(now)
  const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
  return `工作台备份-${date}-${pad(d.getHours())}${pad(d.getMinutes())}.zip`
}

function withoutId<T extends { id: number }>(row: T): Omit<T, 'id'> {
  const { id: _id, ...rest } = row
  return rest
}

/** 拼成备份文件；消息、私聊、账单去掉自动编号，插图只记清单 */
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
    images: tables.images.map(({ data: _data, ...meta }) => meta),
    avatars: tables.avatars.map((a) => {
      const meta: AvatarMeta = { id: a.id, bookId: a.bookId, image: a.image !== null }
      if (a.prev !== undefined) meta.prev = a.prev !== null
      return meta
    }),
  }
}

/** 一张插图的图片，打包用 */
export interface ImageFile {
  bookId: string
  no: number
  data: Uint8Array
}

/** 一个头像的图片（正在用的或上一张），打包用 */
export interface AvatarFile {
  id: string
  prev: boolean
  data: Uint8Array
}

/** 打包成 zip：backup.json 压缩；图片本来就压缩过，原样放进去（快） */
export function packBackup(file: BackupFile, images: ImageFile[], avatars: AvatarFile[] = []): Uint8Array {
  const entries: Zippable = { [BACKUP_JSON]: strToU8(JSON.stringify(file)) }
  for (const i of images) entries[imagePath(i.bookId, i.no)] = [i.data, { level: 0 }]
  for (const a of avatars) entries[avatarPath(a.id, a.prev)] = [a.data, { level: 0 }]
  return zipSync(entries)
}

/** 读出来的备份文件，和 zip 里的图片（.json 备份没有图片） */
export interface UnpackedBackup {
  file: BackupFile
  images: Map<string, Uint8Array>
}

/** 读选好的文件：zip 按格式 2 读，不然当成 1.0.7 的 .json */
export function unpackBackup(bytes: Uint8Array): UnpackedBackup | ParseError {
  if (!isZip(bytes)) {
    const file = parseBackup(new TextDecoder().decode(bytes))
    return typeof file === 'string' ? file : { file, images: new Map() }
  }
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes)
  } catch {
    return 'not-backup'
  }
  const json = entries[BACKUP_JSON]
  if (!json) return 'not-backup'
  const file = parseBackup(strFromU8(json))
  if (typeof file === 'string') return file
  return { file, images: new Map(Object.entries(entries).filter(([name]) => name.startsWith('images/') || name.startsWith('avatars/'))) }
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
  return {
    ...(value as unknown as BackupFile),
    images: Array.isArray(value.images) ? (value.images as ImageMeta[]) : [],
    avatars: Array.isArray(value.avatars) ? (value.avatars as AvatarMeta[]) : [],
  }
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
  /** 换过的头像的 id（你自己的头像手机上换过就不补）；没有当成空的 */
  avatars?: Set<string>
}

/** 恢复时要写进去的行（插图带上图片），和确认框要用的数字 */
export interface RestorePlan extends Omit<BackupData, 'images' | 'avatars'> {
  images: ImageRow[]
  /** 补进来的书的头像，和手机上没换过时你自己的头像 */
  avatars: AvatarRow[]
  /** 手机上没有的群聊有几个 */
  newBooks: number
  /** 有没有手机上没有的朋友、私聊、账单，或者你自己的头像 */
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
 * - 插图跟着书：只要补进来的书的，zip 里找不到图片的丢掉（计划 12）；
 * - 头像也跟着书；你自己的头像只在手机上没换过时补；zip 里找不到正在用的图片的丢掉，找不到上一张的当成没有上一张；
 * - 对不上的行（缺 id、章节所属的书不在备份里……）丢掉。
 */
export function planRestore(backup: BackupData, existing: ExistingKeys, files: Map<string, Uint8Array> = new Map()): RestorePlan {
  const books = rowsOf(backup.books).filter((b) => isStr(b.id) && !existing.books.has(b.id))
  const bookIds = new Set(books.map((b) => b.id))
  const chapters = rowsOf(backup.chapters).filter((c) => isStr(c.id) && bookIds.has(c.bookId))
  const chapterIds = new Set(chapters.map((c) => c.id))
  const characters = rowsOf(backup.characters).filter((c) => isStr(c.id) && bookIds.has(c.bookId))
  const messages = rowsOf(backup.messages).filter((m) => bookIds.has(m.bookId) && chapterIds.has(m.chapterId))
  const images = rowsOf(backup.images).flatMap((i): ImageRow[] => {
    const data = bookIds.has(i.bookId) && isNum(i.no) && isStr(i.type) ? files.get(imagePath(i.bookId, i.no)) : undefined
    return data ? [{ bookId: i.bookId, no: i.no, type: i.type, width: i.width, height: i.height, data: new Blob([data as Uint8Array<ArrayBuffer>], { type: i.type }) }] : []
  })

  const avatars = rowsOf(backup.avatars ?? []).flatMap((a): AvatarRow[] => {
    if (!isStr(a.id) || !isStr(a.bookId)) return []
    const mine = a.id === MY_AVATAR_ID && a.bookId === ''
    if (mine ? existing.avatars?.has(MY_AVATAR_ID) : !bookIds.has(a.bookId)) return []
    const blob = (prev: boolean): Blob | undefined => {
      const data = files.get(avatarPath(a.id, prev))
      return data ? new Blob([data as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }) : undefined
    }
    const image = a.image ? blob(false) : null
    if (image === undefined) return []
    const row: AvatarRow = { id: a.id, bookId: a.bookId, image }
    const prev = a.prev === true ? blob(true) : a.prev === false ? null : undefined
    if (prev !== undefined) row.prev = prev
    return [row]
  })
  const myAvatar = avatars.some((a) => a.id === MY_AVATAR_ID)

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
    images,
    avatars,
    newBooks: books.length,
    hasOthers: friends.length + dms.length + usage.length > 0 || myAvatar,
  }
}
