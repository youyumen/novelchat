/**
 * 版本更新（计划 6）：版本号、从 GitHub 发布列表里找新版本。纯函数，不碰网络。
 * 版本号只写在 package.json（"大.中.小"），发布页的标签是 v大.中.小。
 */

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
