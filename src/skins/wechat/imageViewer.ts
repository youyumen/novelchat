/**
 * 点开插图的算法（计划 12，设计文档 4.4）：整屏完整显示，很长的图宽度占满、从顶上开始；
 * 放大 1 到 4 倍（双击 2 倍），放大以后能拖，拖不出图的边。都是纯函数，组件 ImageViewer.vue 用。
 */

export interface Size {
  width: number
  height: number
}

/** 图在屏幕上的样子：base 是放大 1 倍时的缩放（原图像素 → 屏幕像素），scale 是再放大几倍，x、y 是图左上角的位置 */
export interface View {
  base: number
  scale: number
  x: number
  y: number
}

export const MAX_SCALE = 4
export const DOUBLE_TAP_SCALE = 2
/** 图比屏幕细长这么多倍以上，算"长图"：宽度占满，从顶上开始看 */
export const LONG_RATIO = 1.5

/** 刚点开时：完整显示、居中；长图宽度占满、贴着顶 */
export function fitView(stage: Size, image: Size): View {
  const long = image.height / image.width > (stage.height / stage.width) * LONG_RATIO
  const base = long ? stage.width / image.width : Math.min(stage.width / image.width, stage.height / image.height)
  const view = { base, scale: 1, x: 0, y: 0 }
  return long ? { ...clampView(stage, image, view), y: 0 } : clampView(stage, image, view)
}

/** 一个方向：图比屏幕小就居中，比屏幕大就不让边拖进来 */
function clampAxis(stage: number, size: number, pos: number): number {
  if (size <= stage) return (stage - size) / 2
  return Math.min(0, Math.max(stage - size, pos))
}

/** 放大倍数限制在 1 到 4，位置限制在图的边以内 */
export function clampView(stage: Size, image: Size, view: View): View {
  const scale = Math.min(MAX_SCALE, Math.max(1, view.scale))
  const k = view.base * scale
  return {
    base: view.base,
    scale,
    x: clampAxis(stage.width, image.width * k, view.x),
    y: clampAxis(stage.height, image.height * k, view.y),
  }
}

/** 以屏幕上的 point 为中心放大到 scale 倍（point 下面的那一点不动），再限制 */
export function zoomAt(stage: Size, image: Size, view: View, point: { x: number; y: number }, scale: number): View {
  const ratio = scale / view.scale
  return clampView(stage, image, {
    base: view.base,
    scale,
    x: point.x - (point.x - view.x) * ratio,
    y: point.y - (point.y - view.y) * ratio,
  })
}

/** 双击：没放大就以点的地方放大到 2 倍；放大着就还原 */
export function doubleTap(stage: Size, image: Size, view: View, point: { x: number; y: number }): View {
  return view.scale > 1 ? fitView(stage, image) : zoomAt(stage, image, view, point, DOUBLE_TAP_SCALE)
}
