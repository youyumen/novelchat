import { describe, expect, it, vi } from 'vitest'
import { setAvatar } from '../../src/db/avatars'
import { addDm, addFriend } from '../../src/db/friends'
import { chaptersOf, messagesOf } from '../../src/db/queries'
import { unpackBackup } from '../../src/db/backupFile'
import { applyRestore, exportBackup, prepareRestore } from '../../src/engine/backup'
import { deleteBook, importBook } from '../../src/engine/books'
import { epubOf, fakeImage, fileOf, freshDb, imageLine } from './helpers'

const bytes = (s: string) => new TextEncoder().encode(s)

describe('备份和恢复（计划 10）', () => {
  it('什么都没有：exportBackup 返回 null', async () => {
    expect(await exportBackup(freshDb(), 0, '1.0.7')).toBeNull()
  })

  it('打包：文件名带时间，是 zip，里面是备份格式（计划 12 起格式 2）', async () => {
    const db = freshDb()
    await importBook(db, fileOf('a.txt', '第一章\n甲。'), '群')
    const out = await exportBackup(db, new Date(2026, 11, 7, 19, 30).getTime(), '1.0.8')
    expect(out?.fileName).toBe('工作台备份-20261207-1930.zip')
    const unpacked = unpackBackup(out!.data)
    if (typeof unpacked === 'string') throw new Error(unpacked)
    expect(unpacked.file).toMatchObject({ kind: 'workbench-backup', format: 2, appVersion: '1.0.8', images: [] })
  })

  it('带插图的书（计划 12）：退出群聊再恢复，插图也回来', async () => {
    const db = freshDb()
    const id = await importBook(db, fileOf('a.epub', ''), '群', { prepare: epubOf(`甲。\n${imageLine(0)}`, [fakeImage(0, 640, 480)]) })
    const before = new Uint8Array(await (await db.images.get([id, 0]))!.data.arrayBuffer())
    const out = await exportBackup(db, 1, '1.0.8')
    await deleteBook(db, id)
    expect(await db.images.count()).toBe(0)

    const check = await prepareRestore(db, out!.data)
    if (!check.ok) throw new Error(check.reason)
    await applyRestore(db, check.plan)
    const image = await db.images.get([id, 0])
    expect(image).toMatchObject({ bookId: id, no: 0, type: 'image/png', width: 640, height: 480 })
    expect(new Uint8Array(await image!.data.arrayBuffer())).toEqual(before)
  })

  it('换过的头像（换头像）：退出群聊再恢复，人物的头像和上一张都回来；你自己的头像手机上换过就不动', async () => {
    const db = freshDb()
    const id = await importBook(db, fileOf('a.txt', '第一章\n甲。'), '群')
    const narrator = (await db.characters.where('bookId').equals(id).first())!
    const jpeg = (n: number) => new Blob([new Uint8Array([n])], { type: 'image/jpeg' })
    await setAvatar(db, narrator.id, id, jpeg(1))
    await setAvatar(db, narrator.id, id, jpeg(2))
    await setAvatar(db, 'me', '', jpeg(7))
    const out = await exportBackup(db, 1, '1.0.11')
    await deleteBook(db, id)
    await setAvatar(db, 'me', '', jpeg(8))

    const check = await prepareRestore(db, out!.data)
    if (!check.ok) throw new Error(check.reason)
    await applyRestore(db, check.plan)
    const row = (await db.avatars.get(narrator.id))!
    const byte = async (b: Blob | null | undefined) => new Uint8Array(await b!.arrayBuffer())[0]
    expect([row.bookId, await byte(row.image), await byte(row.prev)]).toEqual([id, 2, 1])
    expect(await byte((await db.avatars.get('me'))!.image)).toBe(8)
  })

  it('1.0.7 做的 .json 备份照样能恢复', async () => {
    const db = freshDb()
    const id = await importBook(db, fileOf('a.txt', '第一章\n甲。'), '群')
    const unpacked = unpackBackup((await exportBackup(db, 1, '1.0.7'))!.data)
    if (typeof unpacked === 'string') throw new Error(unpacked)
    const { images: _i, ...old } = { ...unpacked.file, format: 1 }
    await deleteBook(db, id)
    const check = await prepareRestore(db, bytes(JSON.stringify(old)))
    expect(check).toMatchObject({ ok: true, plan: { newBooks: 1, images: [] } })
  })

  it('退出群聊以后用备份恢复：书、章节、消息、群名都回来', async () => {
    const db = freshDb()
    const id = await importBook(db, fileOf('a.txt', '第一章\n甲。'), '项目群')
    const [chapter] = await chaptersOf(db, id)
    await db.messages.add({ bookId: id, chapterId: chapter!.id, seq: 0, sub: 0, unitIds: [1], kind: 'narration', text: '甲。', speakerId: null })
    const out = await exportBackup(db, 1, '1.0.7')
    await deleteBook(db, id)

    const check = await prepareRestore(db, out!.data)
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
    expect(await prepareRestore(db, out!.data)).toEqual({ ok: false, reason: 'nothing' })
  })

  it('不是备份文件、新版本的备份：说原因', async () => {
    const db = freshDb()
    expect(await prepareRestore(db, bytes('第一章 开始'))).toEqual({ ok: false, reason: 'not-backup' })
    const newer = JSON.stringify({ kind: 'workbench-backup', format: 99 })
    expect(await prepareRestore(db, bytes(newer))).toEqual({ ok: false, reason: 'too-new' })
  })

  it('存储空间不够：说清楚，一条都不写', async () => {
    const from = freshDb()
    await importBook(from, fileOf('a.txt', '第一章\n甲。'), '群')
    const out = await exportBackup(from, 1, '1.0.7')
    const to = freshDb()
    const check = await prepareRestore(to, out!.data)
    if (!check.ok) throw new Error('应该能恢复')
    const full = Object.assign(new Error('full'), { name: 'QuotaExceededError' })
    vi.spyOn(to, 'transaction').mockImplementation((() => Promise.reject(full)) as never)
    await expect(applyRestore(to, check.plan)).rejects.toThrow('手机存储空间不够')
  })
})
