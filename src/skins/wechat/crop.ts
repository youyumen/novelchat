/**
 * 裁剪头像的计算（换头像）：图片放在正方形框里，能拖、能放大、能向左转。都是纯函数。
 * 坐标：x、y 是图片中心离框中心多远（屏幕像素）；scale 是图片每个像素在屏幕上多大；rotation 是顺时针转了多少度。
 */

export type Rotation = 0 | 90 | 180 | 270

export interface CropState {
  scale: number
  x: number
  y: number
  rotation: Rotation
}

/** 最多放大到刚好盖满框时的几倍 */
export const MAX_ZOOM = 4
/** 存下来的头像多大（正方形） */
export const AVATAR_SIZE = 320

/** 转过以后图片的宽高 */
export function rotatedSize(w: number, h: number, rotation: Rotation): [number, number] {
  return rotation % 180 === 0 ? [w, h] : [h, w]
}

/** 刚好盖满框的放大倍数（短边等于框） */
export function coverScale(w: number, h: number, rotation: Rotation, frame: number): number {
  const [rw, rh] = rotatedSize(w, h, rotation)
  return frame / Math.min(rw, rh)
}

/** 一开始：不转、刚好盖满框、居中 */
export function initialCrop(w: number, h: number, frame: number): CropState {
  return { scale: coverScale(w, h, 0, frame), x: 0, y: 0, rotation: 0 }
}

/** 放大倍数夹在"盖满框"和它的 MAX_ZOOM 倍之间；拖不出空白 */
export function clampCrop(s: CropState, w: number, h: number, frame: number): CropState {
  const min = coverScale(w, h, s.rotation, frame)
  const scale = Math.min(Math.max(s.scale, min), min * MAX_ZOOM)
  const [rw, rh] = rotatedSize(w, h, s.rotation)
  const maxX = (rw * scale - frame) / 2
  const maxY = (rh * scale - frame) / 2
  const clamp = (v: number, m: number) => Math.min(Math.max(v, -m), m)
  return { scale, x: clamp(s.x, maxX), y: clamp(s.y, maxY), rotation: s.rotation }
}

/** 拖：挪 dx、dy */
export function moveCrop(s: CropState, dx: number, dy: number, w: number, h: number, frame: number): CropState {
  return clampCrop({ ...s, x: s.x + dx, y: s.y + dy }, w, h, frame)
}

/** 双指：以 (cx, cy)（离框中心多远）为中心放大 ratio 倍，再挪 dx、dy */
export function pinchCrop(s: CropState, ratio: number, cx: number, cy: number, dx: number, dy: number, w: number, h: number, frame: number): CropState {
  const min = coverScale(w, h, s.rotation, frame)
  const scale = Math.min(Math.max(s.scale * ratio, min), min * MAX_ZOOM)
  const k = scale / s.scale
  return clampCrop({ ...s, scale, x: cx + (s.x - cx) * k + dx, y: cy + (s.y - cy) * k + dy }, w, h, frame)
}

/** 向左转 90°：重新盖满框、居中 */
export function rotateLeft(s: CropState, w: number, h: number, frame: number): CropState {
  const rotation = ((s.rotation + 270) % 360) as Rotation
  return { scale: coverScale(w, h, rotation, frame), x: 0, y: 0, rotation }
}

/**
 * 把框里的样子画到 size×size 的画布上要用的变换：先挪到画布中心、放大 k 倍、挪 (dx, dy)、转 rotation，
 * 再把图片中心画在原点
 */
export function cropTransform(s: CropState, frame: number, size = AVATAR_SIZE): { k: number; dx: number; dy: number } {
  return { k: (size * s.scale) / frame, dx: s.x / s.scale, dy: s.y / s.scale }
}
