import { Capacitor, registerPlugin } from '@capacitor/core'

/**
 * 把一段文字存成文件，交给手机自带的"分享到…"（计划 10，备份用）。
 * 安卓上是 App 里自己的插件 FileShare（见 FileSharePlugin.java）：先分段写进缓存目录（几十 MB 一次传不过去），再弹分享面板。
 * 电脑浏览器里（开发时）直接下载这个文件。
 */

/** 每段多少个字符 */
export const CHUNK_CHARS = 256 * 1024

/** 切成每段最多 size 个字符；不把一个 emoji 这样的"两个字符的字"切成两半（切开了传到安卓会变成乱码） */
export function chunks(text: string, size = CHUNK_CHARS): string[] {
  const parts: string[] = []
  let start = 0
  while (start < text.length) {
    let end = Math.min(start + size, text.length)
    const last = text.charCodeAt(end - 1)
    if (end < text.length && end - start > 1 && last >= 0xd800 && last <= 0xdbff) end -= 1
    parts.push(text.slice(start, end))
    start = end
  }
  return parts
}

interface FileSharePlugin {
  /** 清掉上次的，建一个空文件 */
  start(options: { name: string }): Promise<void>
  /** 接在文件后面写一段 */
  append(options: { text: string }): Promise<void>
  /** 弹出系统的分享面板（弹出来就返回，不等你选） */
  share(): Promise<void>
}

const plugin = registerPlugin<FileSharePlugin>('FileShare')

export async function shareFile(name: string, text: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    download(name, text)
    return
  }
  await plugin.start({ name })
  for (const part of chunks(text)) await plugin.append({ text: part })
  await plugin.share()
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
