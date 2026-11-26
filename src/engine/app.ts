import { callChat } from '../core/ai/chat'
import { NovelDb } from '../db/schema'
import { fetchTransport } from '../platform/http'
import { Processor } from './processor'

/** App 里唯一的数据库 */
export const db = new NovelDb()

/** App 里唯一的预处理队列 */
export const processor = new Processor({
  db,
  chat: (ai, messages) => callChat(ai, messages, fetchTransport),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
})

/** App 启动时调一次：联网后接着处理（设计文档第 8 节） */
export function startEngine(): void {
  window.addEventListener('online', () => processor.resume())
}
