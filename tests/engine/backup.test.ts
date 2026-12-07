import { describe, expect, it, vi } from 'vitest'
import { addDm, addFriend } from '../../src/db/friends'
import { chaptersOf, messagesOf } from '../../src/db/queries'
import { applyRestore, exportBackup, prepareRestore } from '../../src/engine/backup'
import { deleteBook, importBook } from '../../src/engine/books'
import { fileOf, freshDb } from './helpers'

describe('备份和恢复（计划 10）', () => {
  it('什么都没有：exportBackup 返回 null', async () => {
    expect(await exportBackup(freshDb(), 0, '1.0.7')).toBeNull()
  })

  it('打包：文件名带时间，内容是备份格式', async () => {
    const db = freshDb()
    await importBook(db, fileOf('a.txt', '第一章\n甲。'), '群')
    const out = await exportBackup(db, new Date(2026, 11, 7, 19, 30).getTime(), '1.0.7')
    expect(out?.fileName).toBe('工作台备份-20261207-1930.json')
    expect(JSON.parse(out!.text)).toMatchObject({ kind: 'workbench-backup', format: 1, appVersion: '1.0.7' })
  })

  it('退出群聊以后用备份恢复：书、章节、消息、群名都回来', async () => {
    const db = freshDb()
    const id = await importBook(db, fileOf('a.txt', '第一章\n甲。'), '项目群')
    const [chapter] = await chaptersOf(db, id)
    await db.messages.add({ bookId: id, chapterId: chapter!.id, seq: 0, sub: 0, unitIds: [1], kind: 'narration', text: '甲。', speakerId: null })
    const out = await exportBackup(db, 1, '1.0.7')
    await deleteBook(db, id)

    const check = await prepareRestore(db, out!.text)
    expect(check).toMatchObject({ ok: true, plan: { newBooks: 1 } })
    if (!check.ok) return
    await applyRestore(db, check.plan)
    expect((await db.books.get(id))?.groupName).toBe('项目群')
    expect((await messagesOf(db, chapter!.id)).map((m) => m.text)).toEqual(['甲。'])
  })

  it('再恢复一次：nothing（手机上什么都不缺）', async () => {
    const db = freshDb()
    await importBook(db, fileOf('a.txt', '第一章\n甲。'), '群')
    const f = await addFriend(db, { name: '阿杰', wxid: 'wxid_aaaaaaaaaaaaaa', avatar: 1, addedAt: 1 })
    await addDm(db, f.id, '在吗', 2)
    const out = await exportBackup(db, 1, '1.0.7')
    expect(await prepareRestore(db, out!.text)).toEqual({ ok: false, reason: 'nothing' })
  })

  it('不是备份文件、新版本的备份：说原因', async () => {
    const db = freshDb()
    expect(await prepareRestore(db, '第一章 开始')).toEqual({ ok: false, reason: 'not-backup' })
    const newer = JSON.stringify({ kind: 'workbench-backup', format: 99 })
    expect(await prepareRestore(db, newer)).toEqual({ ok: false, reason: 'too-new' })
  })

  it('存储空间不够：说清楚，一条都不写', async () => {
    const from = freshDb()
    await importBook(from, fileOf('a.txt', '第一章\n甲。'), '群')
    const out = await exportBackup(from, 1, '1.0.7')
    const to = freshDb()
    const check = await prepareRestore(to, out!.text)
    if (!check.ok) throw new Error('应该能恢复')
    const full = Object.assign(new Error('full'), { name: 'QuotaExceededError' })
    vi.spyOn(to, 'transaction').mockImplementation((() => Promise.reject(full)) as never)
    await expect(applyRestore(to, check.plan)).rejects.toThrow('手机存储空间不够')
  })
})
