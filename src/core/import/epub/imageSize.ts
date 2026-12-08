/** 图片的类型和宽高，从文件头读出来，不用解码整张图（计划 12） */
export interface ImageInfo {
  type: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp'
  width: number
  height: number
}

/** 认不出（不是 JPEG / PNG / GIF / WebP，或者文件坏了）返回 null */
export function imageInfo(b: Uint8Array): ImageInfo | null {
  const ok = (type: ImageInfo['type'], width: number, height: number): ImageInfo | null =>
    width > 0 && height > 0 ? { type, width, height } : null
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return ok('image/png', u32be(b, 16), u32be(b, 20))
  }
  if (b.length >= 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    return ok('image/gif', b[6]! | (b[7]! << 8), b[8]! | (b[9]! << 8))
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) return jpeg(b)
  if (b.length >= 30 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    const chunk = ascii(b, 12, 4)
    if (chunk === 'VP8 ') return ok('image/webp', (b[26]! | (b[27]! << 8)) & 0x3fff, (b[28]! | (b[29]! << 8)) & 0x3fff)
    if (chunk === 'VP8L') {
      const width = 1 + (((b[22]! & 0x3f) << 8) | b[21]!)
      const height = 1 + (((b[24]! & 0x0f) << 10) | (b[23]! << 2) | ((b[22]! & 0xc0) >> 6))
      return ok('image/webp', width, height)
    }
    if (chunk === 'VP8X') {
      return ok('image/webp', 1 + (b[24]! | (b[25]! << 8) | (b[26]! << 16)), 1 + (b[27]! | (b[28]! << 8) | (b[29]! << 16)))
    }
  }
  return null
}

const u32be = (b: Uint8Array, i: number) => ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n))

/** JPEG：一段段往后找 SOF 段，里面有宽高 */
function jpeg(b: Uint8Array): ImageInfo | null {
  let i = 2
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) {
      i++
      continue
    }
    const marker = b[i + 1]!
    if (marker === 0xff) {
      i++
      continue
    }
    // 没有长度的段
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2
      continue
    }
    const length = (b[i + 2]! << 8) | b[i + 3]!
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isSof) {
      const height = (b[i + 5]! << 8) | b[i + 6]!
      const width = (b[i + 7]! << 8) | b[i + 8]!
      return width > 0 && height > 0 ? { type: 'image/jpeg', width, height } : null
    }
    if (length < 2) return null
    i += 2 + length
  }
  return null
}
