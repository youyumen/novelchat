import { describe, expect, it } from 'vitest'
import type { DmRow, FriendRow } from '../../src/db/schema'
import type { BookSummary } from '../../src/engine/library'
import { addedTip, chatRows } from '../../src/skins/wechat/chatRows'
import { TEAM_ID, TEAM_INTRO } from '../../src/skins/wechat/team'

const book = (id: string, lastReadAt: number): BookSummary => ({ id, groupName: id, members: [], memberCount: 1, preview: '', lastReadAt })
const friend = (id: string, name: string, addedAt: number): FriendRow => ({ id, name, wxid: 'wxid_x', avatar: 0, addedAt })
const dm = (chatId: string, text: string, at: number): DmRow => ({ id: at, chatId, text, at })

describe('聊天列表的行（计划 8）', () => {
  it('群和私聊按时间排，新的在上面；微信团队永远最后', () => {
    const rows = chatRows([book('b1', 300), book('b2', 100)], [friend('f1', '阿杰', 200), friend('f2', '小周', 50)], { team: dm(TEAM_ID, '收到', 999) }, 10)
    expect(rows.map((r) => [r.key, r.at])).toEqual([
      ['b1', 300],
      ['f1', 200],
      ['b2', 100],
      ['f2', 50],
      [TEAM_ID, 999],
    ])
  })

  it('私聊：发过消息用最后一条的时间和文字，没发过用加朋友的时间和灰字', () => {
    const rows = chatRows([], [friend('f1', '阿杰', 100), friend('f2', 'Lily', 200)], { f1: dm('f1', '到了说一声', 500) }, 10)
    expect(rows.slice(0, 2)).toMatchObject([
      { kind: 'friend', key: 'f1', at: 500, preview: '到了说一声' },
      { kind: 'friend', key: 'f2', at: 200, preview: '你已添加了Lily，现在可以开始聊天了。' },
    ])
  })

  it('微信团队：没发过消息用说明的时间和最后一条说明', () => {
    expect(chatRows([], [], {}, 10)).toEqual([{ kind: 'team', key: TEAM_ID, at: 10, preview: TEAM_INTRO.at(-1) }])
  })

  it('加朋友的灰字', () => {
    expect(addedTip('阿杰')).toBe('你已添加了阿杰，现在可以开始聊天了。')
  })
})
