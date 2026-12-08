import { Capacitor, registerPlugin } from '@capacitor/core'

/**
 * 把一个文件交给手机自带的"分享到…"（计划 10，备份用；计划 12 起是 zip）。
 * 安卓上是 App 里自己的插件 FileShare（见 FileSharePlugin.java）：先分段写进缓存目录（几十 MB 一次传不过去），再弹分享面板。
 * 字节转成 base64 传过去，安卓那边每段单独解码后接在文件后面。
 * 电脑浏览器里（开发时）直接下载这个文件。
 */

/** 每段多少字节 */
export const CHUNK_BYTES = 512 * 1024

/** 切成每段最多 size 字节 */
export function byteChunks(data: Uint8Array, size = CHUNK_BYTES): Uint8Array[] {
  const parts: Uint8Array[] = []
  for (let start = 0; start < data.length; start += size) parts.push(data.subarray(start, start + size))
  return parts
}

/** 字节转 base64（一次转 32KB，免得参数太多） */
export function toBase64(data: Uint8Array): string {
  let s = ''
  for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000))
  return btoa(s)
}

interface FileSharePlugin {
  /** 清掉上次的，建一个空文件；type 是分享时说的文件类型 */
  start(options: { name: string; type: string }): Promise<void>
  /** 接在文件后面写一段（base64） */
  appendBase64(options: { data: string }): Promise<void>
  /** 弹出系统的分享面板（弹出来就返回，不等你选） */
  share(): Promise<void>
}

const plugin = registerPlugin<FileSharePlugin>('FileShare')

export async function shareFile(name: string, data: Uint8Array, type = 'application/zip'): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    download(name, data, type)
    return
  }
  await plugin.start({ name, type })
  for (const part of byteChunks(data)) await plugin.appendBase64({ data: toBase64(part) })
  await plugin.share()
}

function download(name: string, data: Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
