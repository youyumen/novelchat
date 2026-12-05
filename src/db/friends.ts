import { newId, type DmRow, type FriendRow, type NovelDb } from './schema'

/** 加一个朋友，返回存好的那一行（id 新给的） */
export async function addFriend(db: NovelDb, draft: Omit<FriendRow, 'id'>): Promise<FriendRow> {
  const friend: FriendRow = { ...draft, id: newId() }
  await db.friends.add(friend)
  return friend
}

/** 删一个朋友，连同你在私聊里发给他的消息（一个事务） */
export async function removeFriend(db: NovelDb, id: string): Promise<void> {
  await db.transaction('rw', db.friends, db.dms, async () => {
    await db.dms.where('[chatId+at]').between([id, -Infinity], [id, Infinity]).delete()
    await db.friends.delete(id)
  })
}

/** 所有朋友，按加的时间 */
export function listFriends(db: NovelDb): Promise<FriendRow[]> {
  return db.friends.orderBy('addedAt').toArray()
}

/** 在私聊里发一条消息（chatId：朋友的 id 或 'team'），返回存好的那一行 */
export async function addDm(db: NovelDb, chatId: string, text: string, at: number): Promise<DmRow> {
  const row = { chatId, text, at }
  const id = await db.dms.add(row as DmRow)
  return { ...row, id }
}

const range = (db: NovelDb, chatId: string) => db.dms.where('[chatId+at]').between([chatId, -Infinity], [chatId, Infinity])

/** 一个私聊的全部消息，按时间；同一毫秒的按发的先后 */
export function dmsOf(db: NovelDb, chatId: string): Promise<DmRow[]> {
  return range(db, chatId).toArray()
}

/** 每个私聊的最后一条（聊天列表用）：键是 chatId，没发过的私聊不在里面 */
export async function lastDms(db: NovelDb): Promise<Map<string, DmRow>> {
  const last = new Map<string, DmRow>()
  await db.dms.orderBy('[chatId+at]').each((m) => void last.set(m.chatId, m))
  return last
}
