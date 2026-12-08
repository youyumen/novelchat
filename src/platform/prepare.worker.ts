/// <reference lib="webworker" />
import { ImportError } from '../core/import/decode'
import { prepareImport } from '../core/import/prepare'
import type { WorkerReply } from './prepareWorker'

/** 在 Web Worker 里解码（或者读 epub）、切章节、切小块（大文件不卡界面，设计文档第 8 节） */
const scope = self as unknown as DedicatedWorkerGlobalScope

scope.onmessage = (event: MessageEvent<Uint8Array>) => {
  let reply: WorkerReply
  try {
    const book = prepareImport(event.data)
    // 插图的字节转给界面，不复制（同一块内存只能列一次）
    const buffers = [...new Set(book.images.map((i) => i.data.buffer as ArrayBuffer))]
    scope.postMessage({ ok: true, book } satisfies WorkerReply, buffers)
    return
  } catch (e) {
    reply =
      e instanceof ImportError
        ? { ok: false, reason: e.reason, message: e.message }
        : { ok: false, message: e instanceof Error ? e.message : String(e) }
  }
  scope.postMessage(reply)
}
