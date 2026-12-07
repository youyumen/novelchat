import { describe, expect, it, vi } from 'vitest'
import { importBook } from '../../src/engine/books'
import { makeBackupStore } from '../../src/stores/backup'
import { fileOf, freshDb } from '../engine/helpers'

function setup() {
  const db = freshDb()
  const shared: { name: string; text: string }[] = []
  const afterRestore = vi.fn(async () => {})
  const store = makeBackupStore({
    db,
    share: async (name, text) => void shared.push({ name, text }),
    appVersion: '1.0.7',
    now: () => new Date(2026, 11, 7, 19, 30).getTime(),
    afterRestore,
  })
  return { db, store, shared, afterRestore }
}

/** 像 File 一样能 text() */
const asFile = (text: string) => ({ text: async () => text })

describe('backup store（计划 10）', () => {
  it('什么都没有：不弹分享面板，返回 empty', async () => {
    const { store, shared } = setup()
    expect(await store.backup()).toBe('empty')
    expect(shared).toEqual([])
  })

  it('有群聊：打包成文件交给分享面板', async () => {
    const { db, store, shared } = setup()
    await importBook(db, fileOf('a.txt', '第一章\n甲。'), '群')
    expect(await store.backup()).toBe('shared')
    expect(shared[0]!.name).toBe('工作台备份-20261207-1930.json')
    expect(JSON.parse(shared[0]!.text).books).toHaveLength(1)
  })

  it('用别的手机的备份恢复：check 给出计划，restore 写进去并刷新页面', async () => {
    const a = setup()
    const id = await importBook(a.db, fileOf('a.txt', '第一章\n甲。'), '群')
    await a.store.backup()

    const b = setup()
    const check = await b.store.check(asFile(a.shared[0]!.text))
    expect(check).toMatchObject({ ok: true, plan: { newBooks: 1 } })
    if (!check.ok) return
    await b.store.restore(check.plan)
    expect(await b.db.books.get(id)).toBeDefined()
    expect(b.afterRestore).toHaveBeenCalledOnce()
  })

  it('选错文件：check 说原因，不刷新', async () => {
    const { store, afterRestore } = setup()
    expect(await store.check(asFile('第一章'))).toEqual({ ok: false, reason: 'not-backup' })
    expect(afterRestore).not.toHaveBeenCalled()
  })
})
