import Dexie, { type EntityTable } from 'dexie'
import type { AiErrorKind, AiSettings } from '../core/ai/chat'
import type { MessageDraft } from '../core/model'
import type { SendSpeed } from '../core/read/speed'

/** 读到哪里：用原文小块编号记，AI 重新处理后也能找回（计划 3 用） */
export interface ReadPosition {
  chapterId: string
  unitId: number
  /** 这个小块后面还有别的消息时，读到用它收尾的第几条（从 0 数）。没有就是用到这个小块的最后一条，以前存的都没有 */
  nth?: number
}

export interface BookRow {
  id: string
  /** 文件名去掉 .txt 或 .epub */
  title: string
  fileName: string
  fileSize: number
  /** 伪装群名 */
  groupName: string
  /** null = 还没开始读。往回翻、往回看不改它，只往后走；跳回前面、后面的章节先不显示时改到跳去的那一章（设计文档 6.7） */
  readPosition: ReadPosition | null
  /**
   * 跳回前面、阅读位置跟着往回改的时候，原来读到的那一章（2026-12-14）：章节列表里读过的章绿到它和 readPosition 里靠后的那个。
   * 没跳回过就没有。不建索引，不用升数据库版本
   */
  farthestChapterId?: string
  /** 正在发的那一章；排在它后面的章节先不显示（设计文档 6.7） */
  activeChapterId: string
  /** 发“@所有人 停”或者拍一拍停着（设计文档 6.6）；没有就是没停 */
  paused?: true
  /** 聊天列表的时间和排序 */
  lastReadAt: number
  importedAt: number
  /** 算假时间用（设计文档第 5 节） */
  fakeTimeSeed: number
}

export interface ChapterRow {
  id: string
  bookId: string
  /** 从 0 开始；有"开头"时它是 0 */
  index: number
  title: string
  /** 本章原文，重新处理时重新切小块 */
  rawText: string
  isPreface: boolean
  /** 一共几批，导入时算好 */
  batchCount: number
  /** 已经存好的批，从小到大；可能不连着（后面的批先好了） */
  doneBatches: number[]
  /** done = 每一批都存好了 */
  status: 'pending' | 'done'
  /** 上次停下的原因（连不上、Key 不对……）；存好一批就清掉 */
  failReason?: AiErrorKind
  /** 已经发进群里的条数；0 = 还没进群（计划 3 用） */
  sentCount: number
  /** 第一条消息发进群的时间，分隔条显示它；1.0.8 以前进群的章节没有 */
  sentAt?: number
  /** 有一批是按原文发的 */
  rawFallback: boolean
  /** 整章重来（需求 AI-08，2026-12-13）：已经有消息发进群的批，新结果先存在这里，全好了一次换上。不建索引，不用升数据库版本 */
  redo?: ChapterRedo
}

/** 整章重来时一批的新结果：新消息；null = 两次都没通过检查（要按原文发的），这一批留旧的 */
export interface RedoResult {
  batch: number
  messages: MessageDraft[] | null
}

/** 整章重来：要换的批，和已经好了的批的新结果 */
export interface ChapterRedo {
  batches: number[]
  results: RedoResult[]
}

export interface CharacterRow {
  id: string
  bookId: string
  name: string
  aliases: string[]
  /** 第几个出场的人物（从 0 数），皮肤按它挑底色；旁白也是 0，旁白的样子由皮肤单独定 */
  colorIndex: number
  isNarrator: boolean
  /** 他的第一条消息在屏幕上出现过（防剧透，计划 3 用） */
  seen: boolean
  /** 第一次出场时名字只是称呼（少年、老者），记下这个称呼；名字还是它时，有了真名就改用真名（2026-12-12，不建索引，不用升数据库版本） */
  titleName?: string
}

/**
 * mine：你发的消息；rename：你改群名的灰字（text 是新名字，计划 8）；
 * pat：拍一拍的灰字（text 是拍的人当时显示的名字，拍自己是空的）；reply：小助手回你的指令（speakerId 是旁白）；
 * image：epub 的插图（小助手发，text 是空的，imageNo 是第几张图；计划 12）
 */
export type MessageKind = 'narration' | 'dialogue' | 'action' | 'mine' | 'pat' | 'rename' | 'reply' | 'image'

export interface MessageRow {
  /** 自动编号 */
  id: number
  bookId: string
  chapterId: string
  /** AI 的消息：第几批 × 10000 + 批内第几条；你发的消息：它前面那条消息的 seq */
  seq: number
  /** AI 的消息是 0；你接在同一条后面发的消息依次是 1、2…… */
  sub: number
  unitIds: number[]
  kind: MessageKind
  text: string
  /** 附在对白后面括号里的动作 */
  action?: string
  /** null = 某人 */
  speakerId: string | null
  /** pat：拍的是谁：人物 id；你自己是 'me'；某人没有 */
  targetId?: string
  /** "继续"和跳章的 @ 消息：转圈 / 红色感叹号 */
  sendState?: 'sending' | 'failed'
  /** 换场景的行发进群的时间，显示成它的时间；别的消息、1.0.8 以前发的没有 */
  sentAt?: number
  /** image：发的是这本书的第几张图（ImageRow.no） */
  imageNo?: number
}

/** epub 的一张插图（计划 12，数据库第 5 版）；主键 [bookId+no] */
export interface ImageRow {
  bookId: string
  /** 这本书里第几张（从 0 数），原文里写成 U+FFFC 加 no */
  no: number
  data: Blob
  /** image/jpeg、image/png、image/gif、image/webp */
  type: string
  width: number
  height: number
}

/** 你自己在 avatars 表里的 id */
export const MY_AVATAR_ID = 'me'

/**
 * 换过的头像（数据库第 6 版）；主键 id 是人物的 id，你自己是 MY_AVATAR_ID。没换过的人没有这一行。
 * 图片是裁好的正方形 JPEG；null 是程序画的默认头像。
 */
export interface AvatarRow {
  id: string
  /** 人物所在的书；你自己是 '' */
  bookId: string
  /** 正在用的 */
  image: Blob | null
  /** 上一张；没有这个字段 = 还没有上一张 */
  prev?: Blob | null
}

export type { SendSpeed }

/** 上次查到的 AI 余额（计划 7，钱包里的"零钱"；计划 9 起存在每张卡上） */
export interface BalanceInfo {
  /** 对方给的文字，比如 "49.74" */
  amount: string
  /** CNY 或 USD */
  currency: string
  /** 什么时候查到的 */
  at: number
}

/** 一张银行卡 = 一套 AI 接口（计划 9） */
export interface CardRow extends AiSettings {
  /** newId() */
  id: string
  /** 添加的时间，排序用 */
  addedAt: number
  /** 这张卡上次查到的余额；没查到过就没有 */
  balance?: BalanceInfo
}

export interface SettingsRow {
  /** 只有这一行 */
  id: 'app'
  /** 银行卡（计划 9）：每张一套 AI 接口 */
  cards: CardRow[]
  /** 正在用的卡；一张卡都没有时是 null */
  activeCardId: string | null
  /** 消息速度的档位（core/read/speed.ts）；2026-12-08 以前存的是 'slow' | 'normal' | 'fast' | 'instant'，读出时换成档位 */
  sendSpeed: SendSpeed
  /** 一共用了多少 token */
  usageTokens: number
  /** 微信团队说明的时间（计划 8）：第一次打开聊天列表时写，以后不变 */
  introAt?: number
}

/** 每次 AI 请求一行（计划 7，钱包 → 账单）；退出群聊不删 */
export interface UsageRow {
  /** 自动编号 */
  id: number
  at: number
  bookId: string
  chapterId: string
  /** 当时的群名（书删了也照样显示） */
  groupName: string
  /** 回复里说的模型，没有就是设置里的 */
  model: string
  /** 缓存命中的输入 */
  hit: number
  /** 没命中的输入 */
  miss: number
  output: number
  total: number
}

/** 你加的假朋友（计划 8） */
export interface FriendRow {
  id: string
  name: string
  /** "wxid_" 加 14 位随机小写字母和数字 */
  wxid: string
  /** 风景头像的编号（和人物的 colorIndex 同一套） */
  avatar: number
  addedAt: number
}

/** 私聊里你发的一条消息（计划 8）；对方从不发消息 */
export interface DmRow {
  /** 自动编号 */
  id: number
  /** 朋友的 id，或者微信团队的固定 id 'team' */
  chatId: string
  at: number
  text: string
}

/** 本机数据库（IndexedDB） */
export class NovelDb extends Dexie {
  declare books: EntityTable<BookRow, 'id'>
  declare chapters: EntityTable<ChapterRow, 'id'>
  declare characters: EntityTable<CharacterRow, 'id'>
  declare messages: EntityTable<MessageRow, 'id'>
  declare settings: EntityTable<SettingsRow, 'id'>
  declare usage: EntityTable<UsageRow, 'id'>
  declare friends: EntityTable<FriendRow, 'id'>
  declare dms: EntityTable<DmRow, 'id'>
  declare images: Dexie.Table<ImageRow, [string, number]>
  declare avatars: EntityTable<AvatarRow, 'id'>

  constructor(name = 'novelchat') {
    super(name)
    this.version(1).stores({
      books: 'id, lastReadAt',
      chapters: 'id, bookId, [bookId+index]',
      characters: 'id, bookId',
      messages: '++id, bookId, [chapterId+seq+sub]',
      settings: 'id',
    })
    // 计划 7：加用量表，别的表不变（Dexie 自动升级，旧数据都在）
    this.version(2).stores({ usage: '++id, at' })
    // 计划 8：加朋友表和私聊表，别的表不变
    this.version(3).stores({ friends: 'id, addedAt', dms: '++id, [chatId+at]' })
    // 计划 9：设置里的 ai、balance 变成银行卡（cards、activeCardId）；表和索引都不变
    this.version(4)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('settings')
          .toCollection()
          .modify((row: Record<string, unknown>) => {
            Object.assign(row, toCards(row as LegacySettings, newId(), Date.now()))
            delete row.ai
            delete row.balance
          }),
      )
    // 计划 12：加插图表，别的表不变
    this.version(5).stores({ images: '[bookId+no], bookId' })
    // 换头像：加头像表，别的表不变
    this.version(6).stores({ avatars: 'id, bookId' })
  }
}

export const newId = (): string => crypto.randomUUID()

/** 第 4 版以前设置里的 AI 接口和余额 */
export interface LegacySettings {
  ai?: AiSettings
  balance?: BalanceInfo
}

/** 第 4 版升级（计划 9）：旧的 Key 不空就变成第一张卡（余额跟过去），也是正在用的卡；Key 空着就没有卡 */
export function toCards(old: LegacySettings, id: string, now: number): Pick<SettingsRow, 'cards' | 'activeCardId'> {
  const ai = old.ai
  if (!ai || ai.apiKey.trim() === '') return { cards: [], activeCardId: null }
  const card: CardRow = { id, baseUrl: ai.baseUrl, apiKey: ai.apiKey, model: ai.model, addedAt: now }
  if (old.balance) card.balance = old.balance
  return { cards: [card], activeCardId: id }
}
