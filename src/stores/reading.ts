import { defineStore } from 'pinia'
import { getCurrentScope, onScopeDispose, shallowRef } from 'vue'
import type { CharacterRow } from '../db/schema'
import { reader as appReader } from '../engine/app'
import type { Reader } from '../engine/reader'
import { unreadBelow, type TimelineItem } from '../engine/timeline'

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

  const pull = () => {
    bookId.value = reader.bookId
    groupName.value = reader.groupName ?? ''
    timeline.value = reader.timeline()
    members.value = reader.members()
    positionId.value = reader.positionMessageId()
    unread.value = unreadBelow(timeline.value, positionId.value)
  }
  const stop = reader.onChange(pull)
  if (getCurrentScope()) onScopeDispose(stop)
  pull()

  return {
    bookId,
    groupName,
    timeline,
    members,
    positionId,
    unread,
    /** 人物，按 id 找（名字、头像） */
    character: (id: string) => reader.character(id),
    open: (id: string) => reader.open(id),
    send: (text: string) => reader.send(text),
    retry: (messageId: number) => reader.retry(messageId),
    savePosition: (messageId: number) => reader.savePosition(messageId),
    markSeen: (characterIds: (string | null)[]) => reader.markSeen(characterIds),
  }
}

export const useReadingStore = defineStore('reading', () => makeReading(appReader))
