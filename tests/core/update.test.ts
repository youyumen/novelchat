import { describe, expect, it } from 'vitest'
import { bumpVersion, compareVersions, parseVersion, versionCode } from '../../src/core/update'

describe('parseVersion', () => {
  it('认得 1.2.3、v1.2.3，前后空格不管', () => {
    expect(parseVersion('1.2.3')).toEqual([1, 2, 3])
    expect(parseVersion('v1.2.3')).toEqual([1, 2, 3])
    expect(parseVersion(' v10.0.12 ')).toEqual([10, 0, 12])
  })

  it('不是"大.中.小"的给 null', () => {
    expect(parseVersion('1.2')).toBeNull()
    expect(parseVersion('v1.2.3-beta')).toBeNull()
    expect(parseVersion('最新版')).toBeNull()
  })
})

describe('compareVersions', () => {
  it('按数字比，不按字符串比', () => {
    expect(compareVersions('1.0.10', '1.0.9')).toBeGreaterThan(0)
    expect(compareVersions('1.0.9', '1.1.0')).toBeLessThan(0)
    expect(compareVersions('2.0.0', '1.99.99')).toBeGreaterThan(0)
  })

  it('一样的给 0，带不带 v 一样', () => {
    expect(compareVersions('v1.2.3', '1.2.3')).toBe(0)
  })

  it('解析不了的当最旧', () => {
    expect(compareVersions('乱写', '0.0.1')).toBeLessThan(0)
    expect(compareVersions('0.0.1', '乱写')).toBeGreaterThan(0)
    expect(compareVersions('乱写', '也乱写')).toBe(0)
  })
})

describe('versionCode', () => {
  it('大×10000 + 中×100 + 小', () => {
    expect(versionCode('1.0.0')).toBe(10000)
    expect(versionCode('1.2.3')).toBe(10203)
    expect(versionCode('v2.10.99')).toBe(21099)
  })

  it('中或小到 100、版本号不对都报错', () => {
    expect(() => versionCode('1.100.0')).toThrow()
    expect(() => versionCode('1.0.100')).toThrow()
    expect(() => versionCode('1.0')).toThrow()
  })
})

describe('bumpVersion', () => {
  it('patch 加小版本，minor 加中版本、小版本归零，major 加大版本、后面归零', () => {
    expect(bumpVersion('1.0.3', 'patch')).toBe('1.0.4')
    expect(bumpVersion('1.0.3', 'minor')).toBe('1.1.0')
    expect(bumpVersion('1.4.3', 'major')).toBe('2.0.0')
  })

  it('会让中、小到 100 的时候报错', () => {
    expect(() => bumpVersion('1.0.99', 'patch')).toThrow()
    expect(() => bumpVersion('1.99.5', 'minor')).toThrow()
  })
})
