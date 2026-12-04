/// <reference lib="webworker" />
import { ImportError } from '../core/import/decode'
import { prepareImport } from '../core/import/prepare'
import type { WorkerReply } from './prepareWorker'

/** 在 Web Worker 里解码、切章节、切小块（大文件不卡界面，设计文档第 8 节） */
const scope = self as unknown as DedicatedWorkerGlobalScope

scope.onmessage = (event: MessageEvent<Uint8Array>) => {
  let reply: WorkerReply
  try {
    reply = { ok: true, chapters: prepareImport(event.data) }
  } catch (e) {
    reply =
      e instanceof ImportError
        ? { ok: false, reason: e.reason, message: e.message }
        : { ok: false, message: e instanceof Error ? e.message : String(e) }
  }
  scope.postMessage(reply)
}
