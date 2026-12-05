import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { addDm, addFriend, dmsOf, lastDms as readLastDms, listFriends, removeFriend } from '../db/friends'
import type { DmRow, FriendRow, NovelDb } from '../db/schema'
import { ensureIntroAt } from '../db/settings'
import { db as appDb } from '../engine/app'

export interface FriendsDeps {
  db: NovelDb
  now?: () => number
}

/**
 * 假朋友和私聊（计划 8）：朋友列表、每个私聊你发的最后一条、微信团队说明的时间；加朋友、删朋友、发私聊。
 * 私聊的 chatId 是朋友的 id，或者微信团队的 'team'。
 */
export function makeFriends(deps: FriendsDeps) {
  const { db } = deps
  const now = deps.now ?? Date.now
  /** 按加的时间 */
  const list = shallowRef<FriendRow[]>([])
  /** 每个私聊你发的最后一条，键是 chatId；没发过的不在里面 */
  const lastDms = shallowRef<Record<string, DmRow>>({})
  /** 微信团队说明的时间；0 = 还没刷新过 */
  const introAt = shallowRef(0)

  /** 重新读一遍（打开聊天列表、通讯录时）；第一次会记下微信团队说明的时间 */
  async function refresh(): Promise<void> {
    const [friends, last, intro] = [await listFriends(db), await readLastDms(db), await ensureIntroAt(db, now())]
    list.value = friends
    lastDms.value = Object.fromEntries(last)
    introAt.value = intro
  }

  /** 加一个朋友（加的时间是现在），返回存好的那一行 */
  async function add(draft: Omit<FriendRow, 'id' | 'addedAt'>): Promise<FriendRow> {
    const friend = await addFriend(db, { ...draft, addedAt: now() })
    await refresh()
    return friend
  }

  /** 删一个朋友，连同和他的私聊 */
  async function remove(id: string): Promise<void> {
    await removeFriend(db, id)
    await refresh()
  }

  /** 在私聊里发一条；只有空白的不发，返回 null */
  async function send(chatId: string, text: string): Promise<DmRow | null> {
    if (text.trim() === '') return null
    const row = await addDm(db, chatId, text, now())
    lastDms.value = { ...lastDms.value, [chatId]: row }
    return row
  }

  return {
    list,
    lastDms,
    introAt,
    refresh,
    add,
    remove,
    send,
    /** 按 id 找朋友；没有（删了、地址不对）是 undefined */
    find: (id: string) => list.value.find((f) => f.id === id),
    /** 一个私聊你发的全部消息，按时间 */
    messages: (chatId: string) => dmsOf(db, chatId),
  }
}

export const useFriendsStore = defineStore('friends', () => makeFriends({ db: appDb }))
