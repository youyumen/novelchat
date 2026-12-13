import { describe, expect, it } from 'vitest'
import { clampCrop, coverScale, cropTransform, initialCrop, MAX_ZOOM, moveCrop, pinchCrop, rotateLeft, rotatedSize } from '../../src/skins/wechat/crop'

// 一张 300×400 的竖图，框 200
const W = 300
const H = 400
const F = 200

describe('裁剪头像的计算（换头像）', () => {
  it('一开始：短边正好盖满框、居中、不转', () => {
    expect(initialCrop(W, H, F)).toEqual({ scale: 200 / 300, x: 0, y: 0, rotation: 0 })
  })

  it('转过 90° 宽高对调，盖满框的倍数按新的短边算', () => {
    expect(rotatedSize(W, H, 90)).toEqual([400, 300])
    expect(coverScale(800, 200, 90, F)).toBe(1)
    expect(coverScale(800, 200, 0, F)).toBe(1)
  })

  it('拖：横着没有多余的拖不动，竖着最多拖到边对齐框', () => {
    const s = initialCrop(W, H, F)
    const moved = moveCrop(s, 50, 500, W, H, F)
    expect(moved.x).toBe(0)
    expect(moved.y).toBeCloseTo((400 * (2 / 3) - 200) / 2)
    expect(moveCrop(s, 0, -500, W, H, F).y).toBeCloseTo(-(400 * (2 / 3) - 200) / 2)
  })

  it('放大夹在盖满框和 4 倍之间', () => {
    const s = initialCrop(W, H, F)
    expect(clampCrop({ ...s, scale: 0.1 }, W, H, F).scale).toBeCloseTo(2 / 3)
    expect(clampCrop({ ...s, scale: 100 }, W, H, F).scale).toBeCloseTo((2 / 3) * MAX_ZOOM)
  })

  it('双指在框中心放大两倍：倍数翻倍、位置不动；在旁边放大：那一点不动', () => {
    const s = initialCrop(W, H, F)
    const z = pinchCrop(s, 2, 0, 0, 0, 0, W, H, F)
    expect(z.scale).toBeCloseTo(4 / 3)
    expect([z.x, z.y]).toEqual([0, 0])
    const side = pinchCrop(s, 2, 50, 0, 0, 0, W, H, F)
    // 原来在 x=50 的那一点，放大后还在 50：中心挪到 50 + (0 - 50) * 2 = -50
    expect(side.x).toBeCloseTo(-50)
  })

  it('向左转：0 → 270 → 180，每次重新盖满框、居中', () => {
    const s = moveCrop(pinchCrop(initialCrop(W, H, F), 2, 0, 0, 0, 0, W, H, F), 10, 10, W, H, F)
    const r1 = rotateLeft(s, W, H, F)
    expect(r1).toEqual({ scale: 200 / 300, x: 0, y: 0, rotation: 270 })
    expect(rotateLeft(r1, W, H, F).rotation).toBe(180)
  })

  it('画到 320 的画布：放大倍数按框换算，位置换成图片里的像素', () => {
    const s = { scale: 2, x: 40, y: -20, rotation: 0 as const }
    expect(cropTransform(s, 200, 320)).toEqual({ k: 3.2, dx: 20, dy: -10 })
  })
})
