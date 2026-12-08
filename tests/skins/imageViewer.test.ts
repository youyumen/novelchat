import { describe, expect, it } from 'vitest'
import { clampView, doubleTap, fitView, zoomAt } from '../../src/skins/wechat/imageViewer'

const stage = { width: 400, height: 800 }

describe('看大图（计划 12）', () => {
  it('完整显示、居中：横图宽度占满，竖图高度占满', () => {
    expect(fitView(stage, { width: 1600, height: 900 })).toEqual({ base: 0.25, scale: 1, x: 0, y: 287.5 })
    expect(fitView(stage, { width: 1000, height: 2500 })).toEqual({ base: 0.32, scale: 1, x: 40, y: 0 })
  })

  it('小图也放大到占满（和微信一样）', () => {
    expect(fitView(stage, { width: 100, height: 100 })).toMatchObject({ base: 4, x: 0, y: 200 })
  })

  it('长图：宽度占满，从顶上开始，能上下拖', () => {
    const image = { width: 1000, height: 10000 }
    const view = fitView(stage, image)
    expect(view).toEqual({ base: 0.4, scale: 1, x: 0, y: 0 })
    // 图高 4000，往上拖最多到 800 - 4000
    expect(clampView(stage, image, { ...view, y: -9999 }).y).toBe(-3200)
    expect(clampView(stage, image, { ...view, y: 50 }).y).toBe(0)
    expect(clampView(stage, image, { ...view, x: -30 }).x).toBe(0)
  })

  it('放大以点的地方为中心，最多 4 倍，最少 1 倍；拖不出边', () => {
    const image = { width: 400, height: 400 }
    const view = fitView(stage, image) // base 1，y 200
    const zoomed = zoomAt(stage, image, view, { x: 200, y: 400 }, 2)
    expect(zoomed).toEqual({ base: 1, scale: 2, x: -200, y: 0 })
    expect(zoomAt(stage, image, view, { x: 200, y: 400 }, 9).scale).toBe(4)
    expect(zoomAt(stage, image, zoomed, { x: 200, y: 400 }, 0.5)).toEqual(view)
    expect(clampView(stage, image, { ...zoomed, x: 100 }).x).toBe(0)
    expect(clampView(stage, image, { ...zoomed, x: -999 }).x).toBe(-400)
  })

  it('双击：放大到 2 倍，再双击还原', () => {
    const image = { width: 400, height: 400 }
    const view = fitView(stage, image)
    const zoomed = doubleTap(stage, image, view, { x: 100, y: 300 })
    expect(zoomed.scale).toBe(2)
    expect(doubleTap(stage, image, zoomed, { x: 0, y: 0 })).toEqual(view)
  })
})
