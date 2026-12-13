import { describe, expect, it } from 'vitest'
import { makeAvatars } from '../../src/stores/avatars'
import { freshDb } from '../engine/helpers'

const jpeg = (n: number) => new Blob([new Uint8Array([n])], { type: 'image/jpeg' })

function setup() {
  const db = freshDb()
  let n = 0
  const freed: string[] = []
  const avatars = makeAvatars({ db, toUrl: () => `blob:${++n}`, freeUrl: (u) => void freed.push(u) })
  return { db, avatars, freed }
}

describe('avatars store（换头像）', () => {
  it('没换过：url 和 prev 都是 undefined（用程序画的）', async () => {
    const { avatars } = setup()
    await avatars.ensure()
    expect(avatars.url('c1')).toBeUndefined()
    expect(avatars.prev('c1')).toBeUndefined()
  })

  it('换一张：马上有地址，上一张是默认头像（null）', async () => {
    const { avatars } = setup()
    await avatars.set('c1', 'b1', jpeg(1))
    expect(avatars.url('c1')).toBe('blob:1')
    expect(avatars.prev('c1')).toBeNull()
  })

  it('换第二张：上一张有地址，旧地址还回去', async () => {
    const { avatars, freed } = setup()
    await avatars.set('me', '', jpeg(1))
    await avatars.set('me', '', jpeg(2))
    expect([avatars.url('me'), avatars.prev('me')]).toEqual(['blob:2', 'blob:3'])
    expect(freed).toEqual(['blob:1'])
  })

  it('使用上一张（默认头像）：url 变回 undefined，上一张是刚才那张', async () => {
    const { avatars } = setup()
    await avatars.set('c1', 'b1', jpeg(1))
    await avatars.usePrev('c1')
    expect(avatars.url('c1')).toBeUndefined()
    expect(avatars.prev('c1')).toBe('blob:2')
  })

  it('ensure 只读一次；refresh 重新读（恢复备份、别处改过以后）', async () => {
    const { db, avatars } = setup()
    await avatars.ensure()
    await db.avatars.put({ id: 'c9', bookId: 'b', image: jpeg(9) })
    await avatars.ensure()
    expect(avatars.url('c9')).toBeUndefined()
    await avatars.refresh()
    expect(avatars.url('c9')).toBeDefined()
  })
})
