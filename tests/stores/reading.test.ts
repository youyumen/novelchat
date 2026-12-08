import { describe, expect, it } from 'vitest'
import { effectScope } from 'vue'
import { fillBatch, setup, TEST_SPEED, THREE } from '../engine/readerHelpers'
import { makeReading } from '../../src/stores/reading'
import { image } from '../db/backupRows'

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

describe('reading store：文件、章节、跳章', () => {
  it('文件信息和章节列表跟着 reader；跳章以后记下要滚到的章节，取一次就清掉', async () => {
    const { db, bookId, chapters, reader, settle, wait } = await setup(THREE)
    const scope = effectScope()
    const store = scope.run(() => makeReading(reader))!
    expect(store.file.value).toBeNull()
    expect(store.chapters.value).toEqual([])

    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await store.open(bookId)
    await wait(1000)
    expect(store.file.value).toEqual({ name: '书.txt', size: expect.any(Number), importedAt: expect.any(Number) })
    expect(store.chapters.value.map((c) => c.inGroup)).toEqual([true, false, false])

    const target = chapters[2]!.id
    await store.jumpTo(target)
    await settle()
    expect(store.chapters.value.map((c) => c.inGroup)).toEqual([true, false, true])
    expect(store.timeline.value.some((i) => i.type === 'divider' && i.chapterId === target)).toBe(true)
    expect(store.takeScrollTarget()).toBe(target)
    expect(store.takeScrollTarget()).toBeNull()
    scope.stop()
  })
})

describe('reading store：选择指令', () => {
  it('速度、停没停跟着 reader；发消息跳了章返回那一章的 id，没跳是 null', async () => {
    const { db, bookId, chapters, reader, settle } = await setup(THREE)
    const scope = effectScope()
    const store = scope.run(() => makeReading(reader))!
    await store.open(bookId)
    expect(store.speed.value).toBe(TEST_SPEED)
    expect(store.paused.value).toBe(false)

    await store.send('@所有人 快点')
    await store.send('@所有人 停')
    await settle()
    expect(store.speed.value).toBe(TEST_SPEED + 1)
    expect(store.paused.value).toBe(true)

    await fillBatch(db, chapters[1]!.id, 0, ['下雨了。'])
    expect(await store.send('@所有人 2')).toBe(chapters[1]!.id)
    expect(await store.send('好看')).toBeNull()
    scope.stop()
  })
})

describe('reading store：插图（计划 12）', () => {
  it('打开的书的插图给出图片地址和原图大小；同一张给同一个地址；没有的给 null；关掉以后地址都释放', async () => {
    const { db, bookId, reader, wait } = await setup(THREE)
    await db.images.add({ ...image(bookId, 0), width: 1000, height: 1480 })
    const scope = effectScope()
    const store = scope.run(() => makeReading(reader))!
    await store.open(bookId)
    await wait(1000)
    const first = store.image(0)
    expect(first).toEqual({ src: expect.stringMatching(/^blob:/), width: 1000, height: 1480 })
    expect(store.image(0)!.src).toBe(first!.src)
    expect(store.image(1)).toBeNull()
    const revoked: string[] = []
    const revoke = URL.revokeObjectURL
    URL.revokeObjectURL = (url: string) => void revoked.push(url)
    try {
      scope.stop()
    } finally {
      URL.revokeObjectURL = revoke
    }
    expect(revoked).toEqual([first!.src])
  })
})
