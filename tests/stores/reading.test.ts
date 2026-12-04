import { describe, expect, it } from 'vitest'
import { effectScope } from 'vue'
import { fillBatch, setup, THREE } from '../engine/readerHelpers'
import { makeReading } from '../../src/stores/reading'

describe('reading store', () => {
  it('跟着 reader 变：群名、聊天记录、成员、新消息；动作转给 reader', async () => {
    const { db, bookId, chapters, reader, settle, wait } = await setup(THREE)
    const scope = effectScope()
    const store = scope.run(() => makeReading(reader))!
    expect(store.bookId.value).toBeNull()
    expect(store.timeline.value).toEqual([])

    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '林晚：走吧。'])
    await store.open(bookId)
    await wait(20_000)
    expect(store.bookId.value).toBe(bookId)
    expect(store.groupName.value).toBe('群')
    expect(store.timeline.value.map((i) => i.type)).toEqual(['divider', 'message', 'join', 'message'])
    expect(store.unread.value.count).toBe(2)
    expect(store.members.value.map((c) => c.name)).toEqual(['小助手'])

    const last = store.timeline.value[3]!
    if (last.type !== 'message') throw new Error('应该是消息')
    await store.savePosition(last.message.id)
    await store.markSeen([last.message.speakerId])
    await settle()
    expect(store.positionId.value).toBe(last.message.id)
    expect(store.unread.value.count).toBe(0)
    expect(store.members.value.map((c) => c.name)).toEqual(['小助手', '林晚'])
    expect(store.character(last.message.speakerId!)?.name).toBe('林晚')

    await store.send('好看')
    await settle()
    const mine = store.timeline.value.at(-1)
    expect(mine?.type === 'message' && mine.message.text).toBe('好看')

    scope.stop() // 取消订阅以后不再跟着变
    const before = store.timeline.value
    await reader.send('再来')
    await settle()
    expect(store.timeline.value).toBe(before)
  })
})
