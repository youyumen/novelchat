import { describe, expect, it } from 'vitest'
import { chapterTimes } from '../../src/core/read/fakeTime'
import { fillBatch, setup, shown, THREE } from './readerHelpers'

describe('Reader：换场景的行', () => {
  it('旁白里只有符号的行显示成时间，在这一章的时间之后；每次一样', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '★　★　★', '天亮了。'])
    await reader.open(bookId)
    await wait(20_000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '~换场景~', '天亮了。'])
    const book = (await db.books.get(bookId))!
    const times = chapterTimes(book.importedAt, book.fakeTimeSeed, chapters.length)
    const gap = reader.timeline().find((i) => i.type === 'gap')
    expect(gap?.type === 'gap' && gap.time).toBeGreaterThan(times[0]!)
    expect(gap?.type === 'gap' && gap.time).toBeLessThan(times[1]!)
    expect(reader.timeline()).toEqual(reader.timeline())
  })
})
