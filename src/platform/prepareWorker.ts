import { ImportError, type ImportErrorReason } from '../core/import/decode'
import type { PreparedChapter } from '../core/import/prepare'

/** Worker 回的结果 */
export type WorkerReply =
  | { ok: true; chapters: PreparedChapter[] }
  | { ok: false; reason?: ImportErrorReason; message: string }

/** 在 Web Worker 里跑 prepareImport（导入时传给 importBook 的 prepare）。字节转给 Worker，调完以后不能再用 */
export function prepareInWorker(bytes: Uint8Array): Promise<PreparedChapter[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./prepare.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      worker.terminate()
      const reply = event.data
      if (reply.ok) resolve(reply.chapters)
      else reject(reply.reason ? new ImportError(reply.reason, reply.message) : new Error(reply.message))
    }
    worker.onerror = (event) => {
      worker.terminate()
      reject(new Error(event.message || '处理文件时出错'))
    }
    worker.postMessage(bytes, [bytes.buffer])
  })
}
