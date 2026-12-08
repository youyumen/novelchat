/**
 * 群聊里插图的大小（计划 12，设计文档 4.4；没有真截图，凭感觉定）。CSS 像素：
 * 等比缩小到长边最多 180，不放大；特别细长的（长短边超过 3 比 1）短边至少 60，多出来的居中裁掉（object-fit: cover）；
 * 每边至少 40。不知道大小的图按 120 见方。
 */
export const IMAGE_MAX = 180
export const THIN_RATIO = 3
export const THIN_MIN = 60
export const IMAGE_MIN = 40

export function chatImageBox(width: number, height: number): { width: number; height: number } {
  if (!(width > 0 && height > 0)) return { width: 120, height: 120 }
  const scale = Math.min(1, IMAGE_MAX / Math.max(width, height))
  let w = width * scale
  let h = height * scale
  if (Math.max(width, height) / Math.min(width, height) > THIN_RATIO) {
    // 短边至少 60，但不比长边还长
    if (w < h) w = Math.max(w, Math.min(THIN_MIN, h))
    else h = Math.max(h, Math.min(THIN_MIN, w))
  }
  return { width: Math.round(Math.max(w, IMAGE_MIN)), height: Math.round(Math.max(h, IMAGE_MIN)) }
}
