import { describe, expect, it } from 'vitest'
import {
  avatarUrl,
  characterAvatar,
  groupAvatarSrcs,
  groupColumns,
  groupRows,
  MY_AVATAR,
  NARRATOR_AVATAR,
  SCENE_COUNT,
  sceneryAvatar,
} from '../../src/skins/wechat/avatar'

describe('风景头像', () => {
  it('至少 12 种风景；同一个 colorIndex 每次一样，前 60 个互不相同', () => {
    expect(SCENE_COUNT).toBeGreaterThanOrEqual(12)
    expect(sceneryAvatar(5)).toBe(sceneryAvatar(5))
    const all = Array.from({ length: 60 }, (_, i) => sceneryAvatar(i))
    expect(new Set(all).size).toBe(60)
    for (const s of all) expect(s).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 100">.*<\/svg>$/s)
  })

  it('配色里只有合法的颜色', () => {
    for (let i = 0; i < 60; i++) {
      for (const color of sceneryAvatar(i).match(/#[0-9a-fA-F]+/g) ?? []) expect(color).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })

  it('旁白用自己的那张；人物按 colorIndex', () => {
    expect(characterAvatar({ isNarrator: true, colorIndex: 0 })).toBe(NARRATOR_AVATAR)
    expect(characterAvatar({ isNarrator: false, colorIndex: 3 })).toBe(avatarUrl(sceneryAvatar(3)))
    expect(avatarUrl('<svg/>')).toBe('data:image/svg+xml,%3Csvg%2F%3E')
  })
})

describe('群头像', () => {
  it('1 到 4 个两列，5 到 9 个三列；最上面一行放余数', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(groupColumns)).toEqual([2, 2, 2, 2, 3, 3, 3, 3, 3])
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12].map(groupRows)).toEqual([
      [], [1], [2], [1, 2], [2, 2], [2, 3], [3, 3], [1, 3, 3], [2, 3, 3], [3, 3, 3], [3, 3, 3],
    ])
  })

  it('你排第一个，然后是成员，最多 9 个', () => {
    const narrator = { isNarrator: true, colorIndex: 0 }
    const people = Array.from({ length: 12 }, (_, i) => ({ isNarrator: false, colorIndex: i }))
    expect(groupAvatarSrcs([])).toEqual([MY_AVATAR])
    expect(groupAvatarSrcs([narrator, ...people.slice(0, 2)])).toEqual([MY_AVATAR, NARRATOR_AVATAR, characterAvatar(people[0]!), characterAvatar(people[1]!)])
    expect(groupAvatarSrcs([narrator, ...people])).toHaveLength(9)
  })
})
