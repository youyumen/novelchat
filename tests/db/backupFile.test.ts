import { describe, expect, it } from 'vitest'
import {
  BACKUP_FORMAT,
  backupFileName,
  dmKey,
  isEmptyBackup,
  imagePath,
  makeBackup,
  packBackup,
  parseBackup,
  planRestore,
  unpackBackup,
  usageKey,
  type BackupData,
  type BackupTables,
  type ExistingKeys,
} from '../../src/db/backupFile'
import { zipSync } from 'fflate'
import { book, chapter, dm, friend, image, message, narrator, usage } from './backupRows'

const noTables = (): BackupTables => ({ books: [], chapters: [], characters: [], messages: [], friends: [], dms: [], usage: [], images: [] })
const nothing = (): ExistingKeys => ({ books: new Set(), friends: new Set(), dms: new Set(), usage: new Set() })

/** 两本书 b1、b2，一个朋友 f1 和他的私聊，微信团队一条私聊，一行账单 */
function sample(): BackupData {
  return makeBackup(
    {
      books: [book('b1'), book('b2')],
      chapters: [chapter('b1'), chapter('b2')],
      characters: [narrator('b1'), narrator('b2')],
      messages: [message('b1', 1), message('b2', 2)],
      friends: [friend('f1')],
      dms: [dm('f1', 10, '在吗', 1), dm('team', 11, '收到', 2)],
      usage: [usage(20, 'b1-c1', 1)],
      images: [image('b1', 0), image('b2', 0)],
    },
    '1.0.7',
    5000,
  )
}

describe('backupFileName', () => {
  it('工作台备份-日期-时间.zip，用本地时间，补零', () => {
    expect(backupFileName(new Date(2026, 0, 5, 9, 3).getTime())).toBe('工作台备份-20260105-0903.zip')
    expect(backupFileName(new Date(2026, 11, 7, 19, 30).getTime())).toBe('工作台备份-20261207-1930.zip')
  })
})

describe('makeBackup', () => {
  it('带上格式、版本、时间；消息、私聊、账单去掉自动编号', () => {
    const file = makeBackup({ ...noTables(), messages: [message('b1', 42)], dms: [dm('team', 1, '好', 9)], usage: [usage(3, 'x', 7)] }, '1.0.7', 5000)
    expect(file).toMatchObject({ kind: 'workbench-backup', format: BACKUP_FORMAT, appVersion: '1.0.7', exportedAt: 5000 })
    expect(file.messages[0]).not.toHaveProperty('id')
    expect(file.dms[0]).toEqual({ chatId: 'team', at: 1, text: '好' })
    expect(file.usage[0]).not.toHaveProperty('id')
  })

  it('插图只记清单，不带图片（计划 12）', () => {
    const file = makeBackup({ ...noTables(), images: [image('b1', 3)] }, '1.0.8', 0)
    expect(file.images).toEqual([{ bookId: 'b1', no: 3, type: 'image/png', width: 100, height: 50 }])
  })

  it('七张表都空才算空', () => {
    expect(isEmptyBackup(makeBackup(noTables(), '1', 0))).toBe(true)
    expect(isEmptyBackup(makeBackup({ ...noTables(), usage: [usage(1, 'x')] }, '1', 0))).toBe(false)
  })
})

describe('parseBackup', () => {
  it('不是 JSON、是 JSON 但不是备份、少一张表：not-backup', () => {
    expect(parseBackup('第一章 开始')).toBe('not-backup')
    expect(parseBackup('[1,2]')).toBe('not-backup')
    expect(parseBackup('{"kind":"别的","format":1}')).toBe('not-backup')
    const { usage: _u, ...missing } = sample() as BackupData & Record<string, unknown>
    expect(parseBackup(JSON.stringify({ ...missing, kind: 'workbench-backup', format: 1 }))).toBe('not-backup')
  })

  it('新版本 App 做的：too-new', () => {
    expect(parseBackup(JSON.stringify({ ...sample(), format: BACKUP_FORMAT + 1 }))).toBe('too-new')
  })

  it('正常的原样读出来', () => {
    const file = sample()
    expect(parseBackup(JSON.stringify(file))).toEqual(file)
  })

  it('1.0.7 的备份（格式 1）没有插图清单：当成没有插图', () => {
    const { images: _i, ...old } = { ...sample(), format: 1 }
    expect(parseBackup(JSON.stringify(old))).toMatchObject({ format: 1, images: [] })
  })
})

describe('packBackup / unpackBackup（计划 12）', () => {
  const bytes = (s: string) => new TextEncoder().encode(s)

  it('打成 zip 再读出来：备份数据一样，图片按 images/书/第几张 放', () => {
    const file = sample() as Parameters<typeof packBackup>[0]
    const zip = packBackup(file, [{ bookId: 'b1', no: 0, data: new Uint8Array([9, 8, 7]) }])
    expect([...zip.subarray(0, 4)]).toEqual([0x50, 0x4b, 3, 4])
    const out = unpackBackup(zip)
    if (typeof out === 'string') throw new Error(out)
    expect(out.file).toEqual(file)
    expect([...out.images.keys()]).toEqual([imagePath('b1', 0)])
    expect([...out.images.get('images/b1/0')!]).toEqual([9, 8, 7])
  })

  it('不是 zip 就当 1.0.7 的 .json 读', () => {
    const file = sample()
    const out = unpackBackup(bytes(JSON.stringify({ ...file, format: 1 })))
    if (typeof out === 'string') throw new Error(out)
    expect(out.file.books).toHaveLength(2)
    expect(out.images.size).toBe(0)
    expect(unpackBackup(bytes('第一章 开始'))).toBe('not-backup')
  })

  it('坏的 zip、里面没有 backup.json（比如选了一本 epub）：not-backup；新版本的：too-new', () => {
    const zip = packBackup(sample() as Parameters<typeof packBackup>[0], [])
    expect(unpackBackup(zip.subarray(0, 40))).toBe('not-backup')
    expect(unpackBackup(zipSync({ 'mimetype': bytes('application/epub+zip') }))).toBe('not-backup')
    expect(unpackBackup(zipSync({ 'backup.json': bytes(JSON.stringify({ ...sample(), format: 99 })) }))).toBe('too-new')
  })
})

describe('planRestore', () => {
  it('手机上什么都没有：全部补上', () => {
    const plan = planRestore(sample(), nothing())
    expect(plan.books.map((b) => b.id)).toEqual(['b1', 'b2'])
    expect(plan.chapters).toHaveLength(2)
    expect(plan.characters).toHaveLength(2)
    expect(plan.messages).toHaveLength(2)
    expect(plan.friends).toHaveLength(1)
    expect(plan.dms).toHaveLength(2)
    expect(plan.usage).toHaveLength(1)
    expect(plan.newBooks).toBe(2)
    expect(plan.hasOthers).toBe(true)
  })

  it('插图跟着书补（计划 12）：只要补进来的书的，zip 里没有图片的丢掉，图片变回 Blob', async () => {
    const files = new Map([
      [imagePath('b1', 0), new Uint8Array([1, 2])],
      [imagePath('b2', 0), new Uint8Array([3])],
    ])
    const data = { ...sample(), images: [...sample().images, { ...sample().images[0]!, no: 5 }] }
    const plan = planRestore(data, { ...nothing(), books: new Set(['b2']) }, files)
    expect(plan.images.map((i) => [i.bookId, i.no, i.type, i.width, i.height])).toEqual([['b1', 0, 'image/png', 100, 50]])
    expect(plan.images[0]!.data.type).toBe('image/png')
    expect([...new Uint8Array(await plan.images[0]!.data.arrayBuffer())]).toEqual([1, 2])
    expect(planRestore(sample(), nothing()).images).toEqual([])
  })

  it('手机上已经有的书整本跳过（章节、人物、消息都不要）', () => {
    const plan = planRestore(sample(), { ...nothing(), books: new Set(['b1']) })
    expect(plan.books.map((b) => b.id)).toEqual(['b2'])
    expect(plan.chapters.map((c) => c.bookId)).toEqual(['b2'])
    expect(plan.characters.map((c) => c.bookId)).toEqual(['b2'])
    expect(plan.messages.map((m) => m.bookId)).toEqual(['b2'])
    expect(plan.newBooks).toBe(1)
  })

  it('朋友按 id、私聊和账单按内容去重；全都有了就什么都不补', () => {
    const data = sample()
    const plan = planRestore(data, {
      books: new Set(['b1', 'b2']),
      friends: new Set(['f1']),
      dms: new Set(data.dms.map(dmKey)),
      usage: new Set(data.usage.map(usageKey)),
    })
    expect(plan.newBooks).toBe(0)
    expect(plan.hasOthers).toBe(false)
    expect([plan.friends, plan.dms, plan.usage]).toEqual([[], [], []])
  })

  it('书都有了、只缺私聊：newBooks 是 0，hasOthers 是 true', () => {
    const plan = planRestore(sample(), { ...nothing(), books: new Set(['b1', 'b2']), friends: new Set(['f1']) })
    expect(plan.newBooks).toBe(0)
    expect(plan.dms.map((d) => d.text)).toEqual(['在吗', '收到'])
    expect(plan.hasOthers).toBe(true)
  })

  it('聊天对象在手机上和备份里都没有的私聊跳过；微信团队和手机上已有的朋友照样补', () => {
    const data = { ...sample(), friends: [], dms: [dm('删了的人', 1, '甲'), dm('team', 2, '乙'), dm('f9', 3, '丙')] }
    const plan = planRestore(data, { ...nothing(), friends: new Set(['f9']) })
    expect(plan.dms.map((d) => d.text)).toEqual(['乙', '丙'])
  })

  it('备份里自己重复的私聊、账单只要一条', () => {
    const data = { ...sample(), dms: [dm('team', 1, '好'), dm('team', 1, '好')], usage: [usage(5, 'c'), usage(5, 'c')] }
    const plan = planRestore(data, nothing())
    expect(plan.dms).toHaveLength(1)
    expect(plan.usage).toHaveLength(1)
  })

  it('对不上的行丢掉：书不在备份里的章节、人物、消息，章节不在的消息，缺 id 的书和朋友，不是对象的行', () => {
    const data: BackupData = {
      books: [book('b1'), { ...book('x'), id: 3 as unknown as string }, null as unknown as ReturnType<typeof book>],
      chapters: [chapter('b1'), chapter('孤儿')],
      characters: [narrator('b1'), narrator('孤儿')],
      messages: [message('b1'), { ...message('b1'), chapterId: '不存在' }, message('孤儿')],
      friends: [friend('f1'), { ...friend('f2'), id: undefined as unknown as string }],
      dms: [{ chatId: 'team', at: '昨天' as unknown as number, text: '坏的' }],
      usage: [{ ...usage(1, 'c'), total: '多' as unknown as number }],
      images: [],
    }
    const plan = planRestore(data, nothing())
    expect(plan.books.map((b) => b.id)).toEqual(['b1'])
    expect(plan.chapters.map((c) => c.bookId)).toEqual(['b1'])
    expect(plan.characters.map((c) => c.bookId)).toEqual(['b1'])
    expect(plan.messages).toHaveLength(1)
    expect(plan.friends.map((f) => f.id)).toEqual(['f1'])
    expect(plan.dms).toEqual([])
    expect(plan.usage).toEqual([])
  })
})
