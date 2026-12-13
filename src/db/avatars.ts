import type { AvatarRow, NovelDb } from './schema'

/** 换过的头像，全部（不多，打开 App 时一次读完） */
export function listAvatars(db: NovelDb): Promise<AvatarRow[]> {
  return db.avatars.toArray()
}

/** 换一张：原来的变成上一张（原来没换过，上一张就是默认头像），返回存好的那一行 */
export async function setAvatar(db: NovelDb, id: string, bookId: string, image: Blob): Promise<AvatarRow> {
  return db.transaction('rw', db.avatars, async () => {
    const old = await db.avatars.get(id)
    const row: AvatarRow = { id, bookId, image, prev: old ? old.image : null }
    await db.avatars.put(row)
    return row
  })
}

/** 使用上一张：正在用的和上一张对调；没有上一张什么都不做，返回 undefined */
export async function usePrevAvatar(db: NovelDb, id: string): Promise<AvatarRow | undefined> {
  return db.transaction('rw', db.avatars, async () => {
    const old = await db.avatars.get(id)
    if (!old || old.prev === undefined) return undefined
    const row: AvatarRow = { id, bookId: old.bookId, image: old.prev, prev: old.image }
    await db.avatars.put(row)
    return row
  })
}
