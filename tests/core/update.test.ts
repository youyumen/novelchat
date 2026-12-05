import { describe, expect, it } from 'vitest'
import { bumpVersion, compareVersions, noteLines, parseVersion, readReleases, versionCode } from '../../src/core/update'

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

describe('noteLines', () => {
  it('一行一条，去掉开头的 - * • 1. 1、 和空行', () => {
    expect(noteLines('- 修好了 A\n* 加了 B\r\n\n• 改了 C\n1. 第一\n2、第二\n  普通一行  ')).toEqual([
      '修好了 A',
      '加了 B',
      '改了 C',
      '第一',
      '第二',
      '普通一行',
    ])
  })

  it('最多 8 条', () => {
    expect(noteLines(Array.from({ length: 12 }, (_, i) => `第 ${i} 条`).join('\n'))).toHaveLength(8)
  })

  it('什么都没写给默认那句', () => {
    expect(noteLines('')).toEqual(['优化了一些已知问题。'])
    expect(noteLines(null)).toEqual(['优化了一些已知问题。'])
    expect(noteLines(' \n - \n')).toEqual(['优化了一些已知问题。'])
  })
})

/** GitHub /releases 返回的一项（只放用得到的字段） */
function release(tag: string, extra: Record<string, unknown> = {}) {
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    body: `- ${tag} 的说明`,
    assets: [
      {
        name: `workbench-${tag.slice(1)}.apk`,
        size: 3000000,
        browser_download_url: `https://github.com/youyumen/novelchat/releases/download/${tag}/workbench-${tag.slice(1)}.apk`,
        digest: 'sha256:' + 'AB'.repeat(32),
      },
    ],
    ...extra,
  }
}

describe('readReleases', () => {
  it('挑版本号最大的当最新，不管返回的顺序', () => {
    const check = readReleases([release('v1.0.1'), release('v1.0.10'), release('v1.0.2')], '1.0.0')!
    expect(check.latest?.version).toBe('1.0.10')
    expect(check.latest?.notes).toEqual(['v1.0.10 的说明'])
    expect(check.latest?.apkUrl).toContain('workbench-1.0.10.apk')
    expect(check.latest?.apkSize).toBe(3000000)
    expect(check.newer).toBe(true)
  })

  it('跳过草稿、预发布、标签不对的、没有 apk 的', () => {
    const check = readReleases(
      [
        release('v2.0.0', { draft: true }),
        release('v1.9.0', { prerelease: true }),
        release('最新版'),
        release('v1.8.0', { assets: [{ name: 'notes.txt', size: 1, browser_download_url: 'https://x/notes.txt' }] }),
        release('v1.0.1'),
      ],
      '1.0.0',
    )!
    expect(check.latest?.version).toBe('1.0.1')
  })

  it('digest 是 sha256: 开头的转成小写，别的样子给 null', () => {
    expect(readReleases([release('v1.0.1')], '1.0.0')!.latest?.sha256).toBe('ab'.repeat(32))
    const noDigest = release('v1.0.1')
    noDigest.assets = [{ ...noDigest.assets[0]!, digest: 'md5:123' }]
    expect(readReleases([noDigest], '1.0.0')!.latest?.sha256).toBeNull()
  })

  it('最新的不比现在新：newer 为假', () => {
    expect(readReleases([release('v1.0.0')], '1.0.0')!.newer).toBe(false)
    expect(readReleases([release('v1.0.0')], '1.0.3')!.newer).toBe(false)
  })

  it('recent 是再往前 3 个版本的说明，最多 6 行', () => {
    const many = (tag: string) => release(tag, { body: `- ${tag} 甲\n- ${tag} 乙\n- ${tag} 丙` })
    const check = readReleases([many('v1.0.5'), many('v1.0.4'), many('v1.0.3'), many('v1.0.2'), many('v1.0.1')], '1.0.0')!
    expect(check.recent).toEqual(['v1.0.4 甲', 'v1.0.4 乙', 'v1.0.4 丙', 'v1.0.3 甲', 'v1.0.3 乙', 'v1.0.3 丙'])
  })

  it('一个能用的都没有：latest 为 null', () => {
    expect(readReleases([], '1.0.0')).toEqual({ latest: null, newer: false, recent: [] })
  })

  it('不是数组给 null，数组里的怪东西跳过', () => {
    expect(readReleases({ message: 'API rate limit exceeded' }, '1.0.0')).toBeNull()
    expect(readReleases('乱的', '1.0.0')).toBeNull()
    expect(readReleases([null, 3, { tag_name: 5 }, release('v1.0.1')], '1.0.0')!.latest?.version).toBe('1.0.1')
  })
})
