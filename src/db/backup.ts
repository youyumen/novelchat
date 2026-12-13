import { dmKey, usageKey, type BackupTables, type ExistingKeys, type RestorePlan } from './backupFile'
import type { DmRow, MessageRow, NovelDb, UsageRow } from './schema'

/** 备份要的七张表、插图表和头像表（不含设置表：银行卡的 Key 不进备份） */
const tablesOf = (db: NovelDb) => [db.books, db.chapters, db.characters, db.messages, db.friends, db.dms, db.usage, db.images, db.avatars]

/** 一个只读事务里读出七张表、插图和头像，读到的是同一时刻的数据 */
export function readAllForBackup(db: NovelDb): Promise<BackupTables> {
  return db.transaction('r', tablesOf(db), async () => ({
    books: await db.books.toArray(),
    chapters: await db.chapters.toArray(),
    characters: await db.characters.toArray(),
    messages: await db.messages.toArray(),
    friends: await db.friends.toArray(),
    dms: await db.dms.toArray(),
    usage: await db.usage.toArray(),
    images: await db.images.toArray(),
    avatars: await db.avatars.toArray(),
  }))
}

/** 手机上已经有的书、朋友、私聊、账单、换过的头像（恢复时用来跳过） */
export function existingKeys(db: NovelDb): Promise<ExistingKeys> {
  return db.transaction('r', [db.books, db.friends, db.dms, db.usage, db.avatars], async () => ({
    books: new Set(await db.books.toCollection().primaryKeys()),
    friends: new Set(await db.friends.toCollection().primaryKeys()),
    dms: new Set((await db.dms.toArray()).map(dmKey)),
    usage: new Set((await db.usage.toArray()).map(usageKey)),
    avatars: new Set(await db.avatars.toCollection().primaryKeys()),
  }))
}

/** 一个读写事务里把要补的行都写进去：要么全写进去，要么一条都不写。消息、私聊、账单让数据库重新编号 */
export async function writeRestore(db: NovelDb, plan: Omit<RestorePlan, 'newBooks' | 'hasOthers'>): Promise<void> {
  await db.transaction('rw', tablesOf(db), async () => {
    await db.books.bulkAdd(plan.books)
    await db.chapters.bulkAdd(plan.chapters)
    await db.characters.bulkAdd(plan.characters)
    await db.messages.bulkAdd(plan.messages as MessageRow[])
    await db.friends.bulkAdd(plan.friends)
    await db.dms.bulkAdd(plan.dms as DmRow[])
    await db.usage.bulkAdd(plan.usage as UsageRow[])
    await db.images.bulkAdd(plan.images)
    await db.avatars.bulkPut(plan.avatars)
  })
}
