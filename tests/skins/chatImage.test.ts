import { describe, expect, it } from 'vitest'
import { chatImageBox } from '../../src/skins/wechat/chatImage'

describe('chatImageBox（计划 12）', () => {
  it('长边缩到 180，等比', () => {
    expect(chatImageBox(1000, 1480)).toEqual({ width: 122, height: 180 })
    expect(chatImageBox(1600, 900)).toEqual({ width: 180, height: 101 })
    expect(chatImageBox(500, 500)).toEqual({ width: 180, height: 180 })
  })

  it('比 180 小的按原大小，不放大；每边至少 40', () => {
    expect(chatImageBox(120, 90)).toEqual({ width: 120, height: 90 })
    expect(chatImageBox(20, 30)).toEqual({ width: 40, height: 40 })
  })

  it('特别细长的：短边至少 60，长边还是 180（多出来的裁掉）', () => {
    expect(chatImageBox(300, 3000)).toEqual({ width: 60, height: 180 })
    expect(chatImageBox(4000, 500)).toEqual({ width: 180, height: 60 })
    // 小的细长图：短边补到 60 也不超过长边
    expect(chatImageBox(10, 50)).toEqual({ width: 50, height: 50 })
  })

  it('不知道大小：120 见方', () => {
    expect(chatImageBox(0, 0)).toEqual({ width: 120, height: 120 })
  })
})
