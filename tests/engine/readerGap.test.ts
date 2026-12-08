import { describe, expect, it } from 'vitest'
import { fillBatch, IMPORTED_AT, setup, shown, THREE } from './readerHelpers'

describe('Reader：换场景的行', () => {
  it('旁白里只有符号的行显示成时间：它发进群的时间，在这一章的时间之后；每次一样', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '★　★　★', '天亮了。'])
    await reader.open(bookId)
    await wait(20_000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '~换场景~', '天亮了。'])
    const divider = reader.timeline().find((i) => i.type === 'divider')
    const gap = reader.timeline().find((i) => i.type === 'gap')
    expect(divider?.type === 'divider' && divider.time).toBeGreaterThan(IMPORTED_AT)
    expect(gap?.type === 'gap' && gap.time).toBeGreaterThan(divider?.type === 'divider' ? divider.time : Infinity)
    expect(gap?.type === 'gap' && gap.time).toBeLessThan(IMPORTED_AT + 60_000 + 20_000)
    expect((await db.messages.get(gap?.type === 'gap' ? gap.message.id : 0))?.sentAt).toBe(gap?.type === 'gap' && gap.time)
    expect(reader.timeline()).toEqual(reader.timeline())
  })
})
