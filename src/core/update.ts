/**
 * 版本更新（计划 6）：版本号、从 GitHub 发布列表里找新版本。纯函数，不碰网络。
 * 版本号只写在 package.json（"大.中.小"），发布页的标签是 v大.中.小。
 */

/** 新版本发在这个 GitHub 仓库的发布页（App 去这里查，发布命令往这里传） */
export const GITHUB_REPO = 'youyumen/novelchat'

export type Version = [number, number, number]

/** "1.2.3" 或 "v1.2.3" → [1, 2, 3]；不是这个样子给 null */
export function parseVersion(s: string): Version | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(s.trim())
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

/** a 比 b 新给正数，一样给 0，旧给负数；解析不了的当最旧 */
export function compareVersions(a: string, b: string): number {
  const va = parseVersion(a)
  const vb = parseVersion(b)
  if (!va || !vb) return (va ? 1 : 0) - (vb ? 1 : 0)
  for (let i = 0; i < 3; i++) if (va[i] !== vb[i]) return va[i]! - vb[i]!
  return 0
}

/** 安卓的 versionCode：大×10000 + 中×100 + 小（android/app/build.gradle 里是同一个算法）。中、小到 100 时报错 */
export function versionCode(v: string): number {
  const parsed = parseVersion(v)
  if (!parsed) throw new Error(`版本号不对：${v}`)
  const [major, minor, patch] = parsed
  if (minor >= 100 || patch >= 100) throw new Error(`中、小版本号不能到 100：${v}`)
  return major * 10000 + minor * 100 + patch
}

/** 发布时加版本号：patch 1.0.3 → 1.0.4；minor → 1.1.0；major → 2.0.0。会让中、小到 100 时报错 */
export function bumpVersion(v: string, kind: 'major' | 'minor' | 'patch'): string {
  const parsed = parseVersion(v)
  if (!parsed) throw new Error(`版本号不对：${v}`)
  const [major, minor, patch] = parsed
  const next = kind === 'major' ? `${major + 1}.0.0` : kind === 'minor' ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`
  versionCode(next) // 到 100 了就报错
  return next
}

export interface ReleaseInfo {
  /** 不带 v，比如 "1.0.1" */
  version: string
  notes: string[]
  apkUrl: string
  apkSize: number
  /** 小写十六进制；GitHub 没给就是 null */
  sha256: string | null
}

export interface UpdateCheck {
  /** 发布页上最新的一个；一个能用的都没有就是 null */
  latest: ReleaseInfo | null
  /** latest 比现在装的新 */
  newer: boolean
  /** 再往前 3 个版本的说明，最多 6 行 */
  recent: string[]
}

const DEFAULT_NOTE = '优化了一些已知问题。'
const MAX_NOTES = 8
const RECENT_RELEASES = 3
const MAX_RECENT = 6

/** 发布说明 → 一行一条：去掉开头的 "- " "* " "• " "1. " "1、"，去掉空行，最多 8 条；什么都没有给默认那句 */
export function noteLines(body: string | null | undefined): string[] {
  const lines = (body ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^([-*•·]|\d+[.、)])\s*/, '').trim())
    .filter((line) => line.length > 0)
  return lines.length > 0 ? lines.slice(0, MAX_NOTES) : [DEFAULT_NOTE]
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null

/** GitHub /releases 里的一项 → ReleaseInfo；草稿、预发布、标签不对、没有 apk 的给 null */
function toRelease(item: unknown): ReleaseInfo | null {
  if (!isObject(item) || item.draft === true || item.prerelease === true) return null
  const tag = typeof item.tag_name === 'string' ? item.tag_name : ''
  const parsed = parseVersion(tag)
  if (!parsed || !Array.isArray(item.assets)) return null
  const apk = item.assets.find(
    (a): a is Record<string, unknown> =>
      isObject(a) &&
      typeof a.name === 'string' &&
      a.name.toLowerCase().endsWith('.apk') &&
      typeof a.browser_download_url === 'string' &&
      typeof a.size === 'number',
  )
  if (!apk) return null
  const digest = typeof apk.digest === 'string' ? /^sha256:([0-9a-f]{64})$/i.exec(apk.digest) : null
  return {
    version: parsed.join('.'),
    notes: noteLines(typeof item.body === 'string' ? item.body : null),
    apkUrl: apk.browser_download_url as string,
    apkSize: apk.size as number,
    sha256: digest ? digest[1]!.toLowerCase() : null,
  }
}

/** GitHub /releases 返回的数据 → 最新版本、比不比现在的新、近期说明；不是数组（数据不对）给 null */
export function readReleases(json: unknown, current: string): UpdateCheck | null {
  if (!Array.isArray(json)) return null
  const releases = json
    .map(toRelease)
    .filter((r): r is ReleaseInfo => r !== null)
    .sort((a, b) => compareVersions(b.version, a.version))
  const latest = releases[0] ?? null
  return {
    latest,
    newer: latest !== null && compareVersions(latest.version, current) > 0,
    recent: releases
      .slice(1, 1 + RECENT_RELEASES)
      .flatMap((r) => r.notes)
      .slice(0, MAX_RECENT),
  }
}
