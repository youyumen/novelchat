<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useBackClose } from '../back'
import { clampView, doubleTap, fitView, zoomAt, type Size, type View } from '../imageViewer'

/**
 * 点开插图（计划 12，设计文档 4.4；没有真截图，凭感觉做）：整屏黑底，图完整显示；
 * 双击放大到 2 倍、再双击还原；两指捏合放大缩小（最多 4 倍）；放大以后能拖。点一下或按返回关掉。没有按钮，长按没反应。
 */
const props = defineProps<{ src: string; width: number; height: number }>()
const emit = defineEmits<{ close: [] }>()
useBackClose(() => emit('close'))

const stageEl = ref<HTMLElement | null>(null)
const stage = ref<Size>({ width: 1, height: 1 })
const image = computed<Size>(() => ({ width: Math.max(1, props.width), height: Math.max(1, props.height) }))
const view = ref<View>({ base: 1, scale: 1, x: 0, y: 0 })
/** 双击放大、还原时有一点动画；手指拖着的时候没有 */
const animate = ref(false)

function measure(): void {
  const el = stageEl.value
  if (!el) return
  stage.value = { width: el.clientWidth || 1, height: el.clientHeight || 1 }
  view.value = fitView(stage.value, image.value)
}
onMounted(() => {
  measure()
  window.addEventListener('resize', measure)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', measure)
  if (closeTimer) clearTimeout(closeTimer)
})

const imgStyle = computed(() => ({
  width: `${image.value.width * view.value.base}px`,
  height: `${image.value.height * view.value.base}px`,
  transform: `translate(${view.value.x}px, ${view.value.y}px) scale(${view.value.scale})`,
}))

/** 按下着的手指：位置 */
const pointers = new Map<number, { x: number; y: number }>()
/** 这次手势开始时的样子：一根手指拖、两根手指捏 */
let start: { view: View; a: { x: number; y: number }; dist: number } | null = null
/** 这次按下以后动过、捏过：抬起来不算点 */
let moved = false
let pinched = false
let lastTap: { at: number; x: number; y: number } | null = null
let closeTimer: ReturnType<typeof setTimeout> | null = null

const TAP_SLOP = 8
const DOUBLE_TAP_MS = 300

function local(e: PointerEvent): { x: number; y: number } {
  const r = stageEl.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}
const mid = (p: { x: number; y: number }, q: { x: number; y: number }) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })
const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y)

/** 用现在按着的手指重新记开始的样子（手指数变了不跳） */
function restart(): void {
  const [p, q] = [...pointers.values()]
  if (!p) start = null
  else start = { view: view.value, a: q ? mid(p, q) : p, dist: q ? dist(p, q) : 0 }
}

function down(e: PointerEvent): void {
  stageEl.value?.setPointerCapture(e.pointerId)
  animate.value = false
  if (pointers.size === 0) {
    moved = false
    pinched = false
  }
  pointers.set(e.pointerId, local(e))
  if (pointers.size >= 2) pinched = true
  restart()
}

function move(e: PointerEvent): void {
  if (!pointers.has(e.pointerId) || !start) return
  pointers.set(e.pointerId, local(e))
  const [p, q] = [...pointers.values()]
  if (q && start.dist > 0) {
    const m = mid(p!, q)
    const scale = start.view.scale * (dist(p!, q) / start.dist)
    // 捏的中心跟着手指走：先按开始的中心放大，再平移
    const zoomed = zoomAt(stage.value, image.value, start.view, start.a, scale)
    view.value = clampView(stage.value, image.value, { ...zoomed, x: zoomed.x + m.x - start.a.x, y: zoomed.y + m.y - start.a.y })
    return
  }
  const dx = p!.x - start.a.x
  const dy = p!.y - start.a.y
  if (!moved && Math.hypot(dx, dy) > TAP_SLOP) moved = true
  if (moved) view.value = clampView(stage.value, image.value, { ...start.view, x: start.view.x + dx, y: start.view.y + dy })
}

function up(e: PointerEvent): void {
  const point = pointers.get(e.pointerId)
  if (!pointers.delete(e.pointerId)) return
  restart()
  if (pointers.size > 0 || moved || pinched || !point || e.type === 'pointercancel') return
  tap(point)
}

/** 点一下：等一会儿没有第二下就关；有第二下就是双击 */
function tap(point: { x: number; y: number }): void {
  const now = Date.now()
  if (lastTap && now - lastTap.at <= DOUBLE_TAP_MS && dist(lastTap, point) < 40) {
    lastTap = null
    if (closeTimer) clearTimeout(closeTimer)
    closeTimer = null
    animate.value = true
    view.value = doubleTap(stage.value, image.value, view.value, point)
    return
  }
  lastTap = { at: now, ...point }
  closeTimer = setTimeout(() => emit('close'), DOUBLE_TAP_MS)
}
</script>

<template>
  <div
    ref="stageEl"
    class="viewer"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
    @contextmenu.prevent
  >
    <img :class="{ animate }" :src="src" :style="imgStyle" alt="" draggable="false" />
  </div>
</template>

<style scoped>
.viewer {
  position: absolute;
  inset: 0;
  z-index: 35;
  overflow: hidden;
  background: #000;
  touch-action: none; /* 拖、捏、双击都自己处理，不让浏览器滚动、放大页面 */
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none; /* 长按没反应 */
}
img {
  position: absolute;
  top: 0;
  left: 0;
  display: block;
  max-width: none;
  transform-origin: 0 0;
  pointer-events: none;
}
.animate {
  transition: transform 0.2s ease-out;
}
</style>
