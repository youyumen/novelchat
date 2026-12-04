import { callChat } from '../core/ai/chat'
import { latestBookId } from '../db/queries'
import { NovelDb } from '../db/schema'
import { fetchTransport } from '../platform/http'
import { realClock } from './clock'
import { Processor } from './processor'
import { Reader } from './reader'

/** App 里唯一的数据库 */
export const db = new NovelDb()

/** App 里唯一的预处理队列 */
export const processor = new Processor({
  db,
  chat: (ai, messages) => callChat(ai, messages, fetchTransport),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
})

/** App 里唯一的阅读引擎 */
export const reader = new Reader({ db, queue: processor, clock: realClock })

/**
 * App 启动时调一次（计划 4 的界面里调）：
 * - 联网后接着处理（设计文档第 8 节）；
 * - 切到后台不发消息，回来接着发（6.6）；
 * - 打开最近读的那本书，App 开着就一直发（6.6）。
 */
export async function startEngine(): Promise<void> {
  window.addEventListener('online', () => processor.resume())
  const onVisibility = () => reader.setForeground(document.visibilityState === 'visible')
  document.addEventListener('visibilitychange', onVisibility)
  onVisibility()
  const bookId = await latestBookId(db)
  if (bookId) await reader.open(bookId)
}
