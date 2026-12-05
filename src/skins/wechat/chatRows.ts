import type { DmRow, FriendRow } from '../../db/schema'
import type { BookSummary } from '../../engine/library'
import { TEAM_ID, TEAM_INTRO } from './team'

/** 聊天列表的一行（计划 8）：群（一本书）、和朋友的私聊、微信团队 */
export type ChatRow =
  | { kind: 'book'; key: string; at: number; book: BookSummary }
  | { kind: 'friend'; key: string; at: number; friend: FriendRow; preview: string }
  | { kind: 'team'; key: string; at: number; preview: string }

/** 朋友私聊最上面那行灰字，也是没发过消息时列表里的最后一条 */
export const addedTip = (name: string): string => `你已添加了${name}，现在可以开始聊天了。`

/**
 * 聊天列表：群和朋友的私聊按时间排，新的在上面（同一时间群在前）；微信团队永远排在最后。
 * 群的时间是最近打开的时间；私聊是你发的最后一条的时间，没发过是加朋友的时间；
 * 微信团队是你发的最后一条的时间，没发过是说明的时间 introAt。
 * lastDms：每个私聊你发的最后一条，键是朋友的 id 或 TEAM_ID
 */
export function chatRows(books: BookSummary[], friends: FriendRow[], lastDms: Record<string, DmRow>, introAt: number): ChatRow[] {
  const rows: ChatRow[] = [
    ...books.map((book): ChatRow => ({ kind: 'book', key: book.id, at: book.lastReadAt, book })),
    ...friends.map((friend): ChatRow => {
      const last = lastDms[friend.id]
      return { kind: 'friend', key: friend.id, at: last?.at ?? friend.addedAt, friend, preview: last?.text ?? addedTip(friend.name) }
    }),
  ]
  rows.sort((a, b) => b.at - a.at)
  const team = lastDms[TEAM_ID]
  rows.push({ kind: 'team', key: TEAM_ID, at: team?.at ?? introAt, preview: team?.text ?? TEAM_INTRO.at(-1) ?? '' })
  return rows
}
