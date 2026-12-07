import { describe, expect, it } from 'vitest'
import { errorReason, REFUSAL_TEXT, restoreSheetText } from '../../src/skins/wechat/backup'

describe('备份与恢复的文字（计划 10）', () => {
  it('有新群聊：说几个；没有：只补朋友、私聊和账单', () => {
    expect(restoreSheetText(3)).toEqual({ title: '恢复备份里的 3 个群聊？', sub: '手机上已经有的群聊不会改动' })
    expect(restoreSheetText(0)).toEqual({ title: '备份里的群聊手机上都有了', sub: '只补上手机上没有的朋友、私聊和账单' })
  })

  it('不能恢复的三种原因', () => {
    expect(REFUSAL_TEXT['not-backup']).toBe('这不是工作台的备份文件')
    expect(REFUSAL_TEXT['too-new']).toBe('这个备份是新版本的工作台做的，先更新再恢复')
    expect(REFUSAL_TEXT.nothing).toBe('备份里的内容手机上都有了')
  })

  it('出错原因：Error 用 message，别的转成文字', () => {
    expect(errorReason(new Error('手机存储空间不够'))).toBe('手机存储空间不够')
    expect(errorReason('写不了')).toBe('写不了')
  })
})
