import { NovelDb } from '../../src/db/schema'

/** 每个测试用一个新的空数据库 */
export const freshDb = () => new NovelDb(`test-${crypto.randomUUID()}`)
