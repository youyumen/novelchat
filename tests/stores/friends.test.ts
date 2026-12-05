import { describe, expect, it } from 'vitest'
import { getSettings } from '../../src/db/settings'
import { makeFriends } from '../../src/stores/friends'
import { freshDb } from '../engine/helpers'

function setup() {
  const db = freshDb()
  let time = 1000
  const friends = makeFriends({ db, now: () => time })
  return { db, friends, tick: (ms: number) => (time += ms) }
}

const draft = (name: string) => ({ name, wxid: 'wxid_aaaaaaaaaaaaaa', avatar: 2 })

describe('friends store（计划 8）', () => {
  it('第一次刷新：没有朋友、没有私聊，记下微信团队说明的时间；以后不变', async () => {
    const { db, friends, tick } = setup()
    await friends.refresh()
    expect(friends.list.value).toEqual([])
    expect(friends.lastDms.value).toEqual({})
    expect(friends.introAt.value).toBe(1000)
    tick(500)
    await friends.refresh()
    expect(friends.introAt.value).toBe(1000)
    expect((await getSettings(db)).introAt).toBe(1000)
  })

  it('加朋友：加的时间是现在，列表里马上有，能按 id 找到', async () => {
    const { friends } = setup()
    const f = await friends.add(draft('阿杰'))
    expect(f).toMatchObject({ name: '阿杰', addedAt: 1000 })
    expect(friends.list.value.map((x) => x.name)).toEqual(['阿杰'])
    expect(friends.find(f.id)?.name).toBe('阿杰')
    expect(friends.find('没有')).toBeUndefined()
  })

  it('发私聊：只有空白的不发；发了存下来，最后一条跟着变', async () => {
    const { friends, tick } = setup()
    const f = await friends.add(draft('阿杰'))
    expect(await friends.send(f.id, '  ')).toBeNull()
    tick(60_000)
    await friends.send(f.id, '周末打球吗')
    await friends.send('team', '收到')
    expect((await friends.messages(f.id)).map((m) => [m.text, m.at])).toEqual([['周末打球吗', 61_000]])
    expect(friends.lastDms.value[f.id]?.text).toBe('周末打球吗')
    expect(friends.lastDms.value.team?.text).toBe('收到')
  })

  it('删朋友：朋友和他的私聊都没了', async () => {
    const { friends } = setup()
    const a = await friends.add(draft('阿杰'))
    const b = await friends.add(draft('小周'))
    await friends.send(a.id, '你好')
    await friends.remove(a.id)
    expect(friends.list.value.map((x) => x.id)).toEqual([b.id])
    expect(friends.lastDms.value[a.id]).toBeUndefined()
    expect(await friends.messages(a.id)).toEqual([])
  })
})
