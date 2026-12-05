import { describe, expect, it } from 'vitest'
import { groupByInitial, initialOf, randomWxid } from '../../src/core/contacts'

describe('通讯录：首字母', () => {
  it('汉字按拼音首字母', () => {
    const names = ['阿杰', '白', '陈老师', '大', '鹅', '发', '个', '哈', '鸡', '可', '李', '马', '那', '欧', '平', '七', '人', '三', '他', '王', '小周', '杨', '张三']
    expect(names.map(initialOf).join('')).toBe('ABCDEFGHJKLMNOPQRSTWXYZ')
  })

  it('英文按第一个字母，大小写一样', () => {
    expect(['Lily', 'bob', 'Zed'].map(initialOf)).toEqual(['L', 'B', 'Z'])
  })

  it('数字、符号、表情、空的都是 #', () => {
    expect(['123', '_a', '😀哈', '', '  '].map(initialOf)).toEqual(['#', '#', '#', '#', '#'])
  })

  it('前面的空白不算', () => {
    expect(initialOf('  小周')).toBe('X')
  })
})

describe('通讯录：分组', () => {
  it('A–Z 按字母，# 放最后，组里按拼音排', () => {
    const list = ['张三', 'Lily', '阿杰', '123', '陈老师', '李四', '阿斌'].map((name) => ({ name }))
    expect(groupByInitial(list).map(([letter, group]) => [letter, group.map((f) => f.name)])).toEqual([
      ['A', ['阿斌', '阿杰']],
      ['C', ['陈老师']],
      ['L', ['李四', 'Lily']],
      ['Z', ['张三']],
      ['#', ['123']],
    ])
  })

  it('没有朋友就没有分组', () => {
    expect(groupByInitial([])).toEqual([])
  })
})

describe('随机微信号', () => {
  it('wxid_ 加 14 位小写字母和数字', () => {
    expect(randomWxid()).toMatch(/^wxid_[a-z0-9]{14}$/)
  })

  it('用传进来的随机数', () => {
    expect(randomWxid(() => 0)).toBe('wxid_aaaaaaaaaaaaaa')
    expect(randomWxid(() => 0.9999)).toBe('wxid_99999999999999')
  })
})
