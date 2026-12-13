<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { useAvatarsStore } from '../../../stores/avatars'
import { clearPendingAvatar, pendingAvatar } from '../avatarPick'
import { AVATAR_SIZE, cropTransform, initialCrop, moveCrop, pinchCrop, rotateLeft, type CropState } from '../crop'
import { goBack } from '../goBack'
import Icon from '../components/Icon.vue'

/**
 * 裁剪头像（换头像）：照真安卓微信换头像的裁剪页：深灰底，中间一个正方形框（左右各留 20px），框外压暗；
 * 图一开始正好盖满框，单指拖、双指放大（最多 4 倍），拖不出空白。底下"取消、还原、旋转、确定"：
 * 还原回到一开始，旋转向左转 90°，确定裁成 320×320 的 JPEG 存起来、回到"头像"页。
 * 没有等着裁的图（比如刷新了页面）就直接回去。
 */
const router = useRouter()
const avatars = useAvatarsStore()
const pending = pendingAvatar.value

const stage = ref<HTMLElement | null>(null)
const img = shallowRef<HTMLImageElement | null>(null)
const natural = ref<[number, number]>([0, 0])
const frame = ref(0)
const crop = ref<CropState>({ scale: 1, x: 0, y: 0, rotation: 0 })
const saving = ref(false)

const MARGIN = 20

const photoStyle = computed(() => {
  const [w, h] = natural.value
  const s = crop.value
  return {
    width: `${w}px`,
    height: `${h}px`,
    marginLeft: `${-w / 2}px`,
    marginTop: `${-h / 2}px`,
    transform: `translate(${s.x}px, ${s.y}px) scale(${s.scale}) rotate(${s.rotation}deg)`,
  }
})
const frameStyle = computed(() => ({ width: `${frame.value}px`, height: `${frame.value}px` }))

function measure(): void {
  const el = stage.value
  if (!el) return
  frame.value = Math.max(1, Math.min(el.clientWidth, el.clientHeight) - MARGIN * 2)
}

function reset(): void {
  const [w, h] = natural.value
  if (w > 0) crop.value = initialCrop(w, h, frame.value)
}

onMounted(() => {
  if (!pending) {
    goBack(router)
    return
  }
  measure()
  const image = new Image()
  image.onload = () => {
    img.value = image
    natural.value = [image.naturalWidth, image.naturalHeight]
    reset()
  }
  image.onerror = () => cancel()
  image.src = pending.src
})

/** 按着的手指：id → 上次的位置 */
const pointers = new Map<number, { x: number; y: number }>()

function down(e: PointerEvent): void {
  try {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  } catch {
    // 手指已经抬起来了之类，不要紧
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
}

function move(e: PointerEvent): void {
  const last = pointers.get(e.pointerId)
  if (!last || !img.value) return
  const [w, h] = natural.value
  const f = frame.value
  if (pointers.size === 1) {
    crop.value = moveCrop(crop.value, e.clientX - last.x, e.clientY - last.y, w, h, f)
  } else {
    const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)?.[1]
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y)
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
      const rect = stage.value!.getBoundingClientRect()
      const cx = (last.x + other.x) / 2 - (rect.left + rect.width / 2)
      const cy = (last.y + other.y) / 2 - (rect.top + rect.height / 2)
      // 两指中点挪了多少（只有这根手指动了，中点挪一半）
      const dx = (e.clientX - last.x) / 2
      const dy = (e.clientY - last.y) / 2
      if (before > 0) crop.value = pinchCrop(crop.value, after / before, cx, cy, dx, dy, w, h, f)
    }
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
}

function up(e: PointerEvent): void {
  pointers.delete(e.pointerId)
}

function rotate(): void {
  const [w, h] = natural.value
  if (w > 0) crop.value = rotateLeft(crop.value, w, h, frame.value)
}

function cancel(): void {
  clearPendingAvatar()
  goBack(router)
}

/** 画到 320×320 的画布上，存成 JPEG */
function render(): Promise<Blob | null> {
  const image = img.value!
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // 透明的 PNG 不变黑
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE)
  const { k, dx, dy } = cropTransform(crop.value, frame.value)
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(AVATAR_SIZE / 2, AVATAR_SIZE / 2)
  ctx.scale(k, k)
  ctx.translate(dx, dy)
  ctx.rotate((crop.value.rotation * Math.PI) / 180)
  ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
}

async function done(): Promise<void> {
  if (!pending || !img.value || saving.value) return
  saving.value = true
  const blob = await render()
  if (blob) await avatars.set(pending.id, pending.bookId, blob)
  clearPendingAvatar()
  goBack(router)
}

onUnmounted(() => {
  if (pendingAvatar.value === pending) clearPendingAvatar()
})
</script>

<template>
  <div class="page">
    <div ref="stage" class="stage" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
      <img v-if="img" class="photo" :src="pending!.src" :style="photoStyle" alt="" draggable="false" />
      <div class="frame" :style="frameStyle" />
    </div>
    <div class="bar">
      <button type="button" class="text" @click="cancel">取消</button>
      <button type="button" class="icon" @click="reset"><Icon name="crop-reset" :size="24" /></button>
      <button type="button" class="icon" @click="rotate"><Icon name="crop-rotate" :size="24" /></button>
      <button type="button" class="ok" :disabled="!img || saving" @click="done">确定</button>
    </div>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #1a1a1a;
  color: #fff;
}
.stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  touch-action: none; /* 拖和双指放大自己处理 */
}
.photo {
  position: absolute;
  left: 50%;
  top: 50%;
  max-width: none;
  user-select: none;
  -webkit-user-select: none;
  pointer-events: none;
}
/* 正方形框：用超大的阴影把框外压暗 */
.frame {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  box-shadow: 0 0 0 100vmax rgb(0 0 0 / 55%);
  outline: 1px solid rgb(255 255 255 / 70%);
  outline-offset: -1px;
  pointer-events: none;
}
.bar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 64px;
  padding: 0 16px env(safe-area-inset-bottom) 12px;
  background: #000;
}
.bar button {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: #fff;
}
.text {
  width: 56px;
  height: 44px;
  font-size: 15px;
}
.icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
}
.bar .ok {
  height: 32px;
  padding: 0 16px;
  border-radius: 4px;
  background: var(--wx-green);
  font-size: 15px;
}
.bar .ok:disabled {
  opacity: 0.5;
}
</style>
