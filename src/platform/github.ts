import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { GITHUB_REPO } from '../core/update'

/** 新版本放在这个仓库的发布页（计划 6） */
export const RELEASES_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=6`

const TIMEOUT_MS = 15000
const HEADERS = { Accept: 'application/vnd.github+json' }

/**
 * 取发布列表，原样返回 GitHub 的数据（由 core/update.ts 的 readReleases 去读）。
 * 安卓上走原生 HTTP，网页上用 fetch（GitHub 接口允许跨域）；15 秒没回来算失败。
 */
export async function fetchReleases(): Promise<unknown> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({ url: RELEASES_URL, headers: HEADERS, connectTimeout: TIMEOUT_MS, readTimeout: TIMEOUT_MS })
    if (res.status !== 200) throw new Error(`GitHub 返回 ${res.status}`)
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(RELEASES_URL, { headers: HEADERS, signal: controller.signal })
    if (!res.ok) throw new Error(`GitHub 返回 ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}
