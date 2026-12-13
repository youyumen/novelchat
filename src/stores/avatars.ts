import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { listAvatars, setAvatar, usePrevAvatar } from '../db/avatars'
import type { AvatarRow, NovelDb } from '../db/schema'
import { db as appDb } from '../engine/app'

/** 你自己的头像的 id（页面不直接引用数据库，从这里拿） */
export { MY_AVATAR_ID } from '../db/schema'

export interface AvatarsDeps {
  db: NovelDb
  /** 图片 → 能放进 <img src> 的地址（App 里是 URL.createObjectURL） */
  toUrl?: (blob: Blob) => string
  /** 不用了的地址还回去 */
  freeUrl?: (url: string) => void
}

/**
 * 一个人换过的头像，已经变成地址：image 是正在用的，prev 是上一张；null = 程序画的默认头像，
 * prev 没有 = 还没有上一张
 */
export interface AvatarUrls {
  image: string | null
  prev?: string | null
}

/** 换过的头像（人物、小助手、你自己）：第一次用时读一遍；换一张、用上一张、恢复备份以后再读 */
export function makeAvatars(deps: AvatarsDeps) {
  const { db } = deps
  const toUrl = deps.toUrl ?? ((b: Blob) => URL.createObjectURL(b))
  const freeUrl = deps.freeUrl ?? ((u: string) => URL.revokeObjectURL(u))
  /** 键是人物 id 或 'me'；没换过的不在里面 */
  const urls = shallowRef<Record<string, AvatarUrls>>({})
  let loading: Promise<void> | null = null

  const urlOf = (b: Blob | null): string | null => (b ? toUrl(b) : null)
  function toUrls(row: AvatarRow): AvatarUrls {
    const out: AvatarUrls = { image: urlOf(row.image) }
    if (row.prev !== undefined) out.prev = urlOf(row.prev)
    return out
  }
  function free(u: AvatarUrls | undefined): void {
    if (u?.image) freeUrl(u.image)
    if (u?.prev) freeUrl(u.prev)
  }

  /** 重新读一遍（恢复备份、退出群聊以后） */
  async function refresh(): Promise<void> {
    const rows = await listAvatars(db)
    const old = urls.value
    urls.value = Object.fromEntries(rows.map((r) => [r.id, toUrls(r)]))
    for (const u of Object.values(old)) free(u)
  }

  /** 还没读过就读一遍；多次调用只读一次 */
  function ensure(): Promise<void> {
    loading ??= refresh()
    return loading
  }

  function put(row: AvatarRow | undefined): void {
    if (!row) return
    const old = urls.value[row.id]
    urls.value = { ...urls.value, [row.id]: toUrls(row) }
    free(old)
  }

  return {
    urls,
    refresh,
    ensure,
    /** 换一张（裁好的图片）；原来的变成上一张 */
    set: async (id: string, bookId: string, image: Blob) => put(await setAvatar(db, id, bookId, image)),
    /** 使用上一张；没有上一张什么都不做 */
    usePrev: async (id: string) => put(await usePrevAvatar(db, id)),
    /** 正在用的换过的头像；没换过或者用的是默认头像：undefined */
    url: (id: string): string | undefined => urls.value[id]?.image ?? undefined,
    /** 上一张：地址；null = 默认头像；undefined = 没有上一张 */
    prev: (id: string): string | null | undefined => urls.value[id]?.prev,
  }
}

export const useAvatarsStore = defineStore('avatars', () => makeAvatars({ db: appDb }))
