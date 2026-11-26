export type Encoding = 'utf-8' | 'gbk' | 'utf-16le' | 'utf-16be'

/** 超过 20MB 的文件不导入（需求 IMP-09） */
export const MAX_FILE_BYTES = 20 * 1024 * 1024

/** noSpace：手机存储空间不够（存数据库时才知道） */
export type ImportErrorReason = 'tooLarge' | 'empty' | 'notText' | 'noSpace'

export class ImportError extends Error {
  readonly reason: ImportErrorReason

  constructor(reason: ImportErrorReason, message: string) {
    super(message)
    this.name = 'ImportError'
    this.reason = reason
  }
}

export interface Decoded {
  text: string
  encoding: Encoding
}

export function decodeText(bytes: Uint8Array): Decoded {
  if (bytes.length > MAX_FILE_BYTES) throw new ImportError('tooLarge', '文件超过 20MB，不能导入')
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return finish(bytes.subarray(3), 'utf-8')
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return finish(bytes.subarray(2), 'utf-16le')
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return finish(bytes.subarray(2), 'utf-16be')
  if (looksBinary(bytes)) throw new ImportError('notText', '这不是文本文件，不能导入')
  try {
    return finish(bytes, 'utf-8', true)
  } catch (e) {
    if (!(e instanceof TypeError)) throw e
  }
  // 只坏了个别字节（比如最后一个字被截断）还按 UTF-8；GBK 文件按 UTF-8 读几乎每个汉字都是乱码，走不到这里
  if (replacementRatio(bytes) <= 1 / 1000) return finish(bytes, 'utf-8')
  return finish(bytes, 'gbk')
}

/** 判断编码时只看文件开头这么多字节 */
const SAMPLE_BYTES = 1024 * 1024

/** 宽松地按 UTF-8 读文件开头，解不出来的字（U+FFFD）占多少；最后半个字不算（stream） */
function replacementRatio(bytes: Uint8Array): number {
  const text = new TextDecoder('utf-8').decode(bytes.subarray(0, SAMPLE_BYTES), { stream: true })
  let bad = 0
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 0xfffd) bad++
  return text.length === 0 ? 1 : bad / text.length
}

/** 前 8000 个字节里有 0 字节，就当成二进制文件（没有 BOM 的 UTF-16 也会被拦下，需求只要求带 BOM 的） */
function looksBinary(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.length, 8000)
  for (let i = 0; i < n; i++) if (bytes[i] === 0) return true
  return false
}

function finish(body: Uint8Array, encoding: Encoding, fatal = false): Decoded {
  const text = new TextDecoder(encoding, { fatal }).decode(body).replace(/\r\n?/g, '\n')
  if (text.trim() === '') throw new ImportError('empty', '文件是空的，不能导入')
  return { text, encoding }
}
