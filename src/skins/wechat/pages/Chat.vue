<script setup lang="ts">
import { useVirtualizer } from '@tanstack/vue-virtual'
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { formatChatTime } from '../../../core/read/fakeTime'
import { commandText, patText, type PickCommand } from '../../../core/read/input'
import type { TimelineItem } from '../../../engine/timeline'
import { useReadingStore, type ChatImage } from '../../../stores/reading'
import AtCommands from '../components/AtCommands.vue'
import Icon from '../components/Icon.vue'
import ImageViewer from '../components/ImageViewer.vue'
import InputBar from '../components/InputBar.vue'
import MessageRow from '../components/MessageRow.vue'
import NavBar from '../components/NavBar.vue'
import NewMessages from '../components/NewMessages.vue'
import TipLine from '../components/TipLine.vue'

/**
 * 群聊（设计文档第 7 节、计划 4 设计第 4 节）：长列表只渲染屏幕上的；新消息加在下面，
 * 停在最底就跟着往下走，不在最底屏幕不动（设计文档 6.6"屏幕怎么动"，照真微信）；
 * 滚动停下、或者聊天记录变了 300 毫秒后，记下屏幕上最后一条完整显示的消息，看到的人物算进群。
 */
const reading = useReadingStore()
const route = useRoute()
const router = useRouter()
const bookId = computed(() => String(route.params.bookId ?? ''))

/** 打"@"弹出的"选择指令"（设计文档 6.8）；弹着的时候算打字暂停 */
const atOpen = ref(false)
const inputBar = ref<InstanceType<typeof InputBar> | null>(null)
/** 输入框的打字暂停：列表弹着时输入框没有焦点，也还是暂停 */
function onTyping(on: boolean): void {
  reading.setTyping(on || atOpen.value)
}
function openAt(): void {
  atOpen.value = true
  reading.setTyping(true)
  inputBar.value?.blur()
}
/** 收起：输入框里的"@"留着，键盘弹回来 */
function closeAt(): void {
  atOpen.value = false
  inputBar.value?.focus()
}
/** 点了一行：填进输入框，键盘弹回来，不自动发 */
function pickCommand(command: PickCommand): void {
  atOpen.value = false
  const { text, caret } = commandText(command)
  void inputBar.value?.fill(text, caret)
}
const ready = computed(() => reading.bookId === bookId.value)
const items = computed<TimelineItem[]>(() => (ready.value ? reading.timeline : []))
const title = computed(() => `${reading.groupName}(${reading.members.length + 1})`)
/** 单击头像：你自己进个人资料，人物进人物资料，"某人"没有资料页 */
function openProfile(who: string | null | undefined): void {
  if (who === 'me') void router.push('/me/profile')
  else if (who) void router.push(`/chat/${bookId.value}/member/${who}`)
}
const now = ref(Date.now())
/** 点开的插图（计划 12）；没点开是 null */
const viewing = ref<ChatImage | null>(null)

const scrollEl = ref<HTMLElement | null>(null)
const keyOf = (item: TimelineItem | undefined): string => {
  if (!item) return ''
  if (item.type === 'divider') return `d${item.chapterId}`
  if (item.type === 'join') return `j${item.characterId}`
  return `${item.type === 'gap' ? 'g' : 'm'}${item.message.id}`
}
const virtualizer = useVirtualizer(
  computed(() => ({
    count: items.value.length,
    getScrollElement: () => scrollEl.value,
    estimateSize: () => 64,
    overscan: 10,
    paddingStart: 8,
    paddingEnd: 8,
    getItemKey: (i: number) => keyOf(items.value[i]),
  })),
)
const rows = computed(() =>
  virtualizer.value.getVirtualItems().flatMap((row) => {
    const item = items.value[row.index]
    return item ? [{ row, item }] : []
  }),
)
const measure = (el: unknown) => {
  if (el instanceof Element) virtualizer.value.measureElement(el)
}

/** 这一章的分隔条是第几项；没有是 -1 */
const indexOfDivider = (chapterId: string | null): number =>
  chapterId === null ? -1 : items.value.findIndex((i) => i.type === 'divider' && i.chapterId === chapterId)
/** 包含这条消息的那一项（消息或者换场景的时间） */
const indexOfMessage = (id: number | null): number =>
  id === null ? -1 : items.value.findIndex((i) => (i.type === 'message' || i.type === 'gap') && i.message.id === id)

/**
 * 停在最底（最后一条整条露出来）：新消息来了屏幕跟着往下走，不出"N 条新消息"。
 * 你往上滑了就是 false，滑回最底又是 true。滚到最后一条时下面还留着 paddingEnd 那 8 像素，所以离底 16 像素以内都算。
 * 程序自己滚的那一小会儿（autoUntil 之前）不按位置算，等滚完再看一次
 */
const BOTTOM_SLACK = 16
const AUTO_SCROLL_MS = 250
const stuck = ref(false)
let autoUntil = 0
let stuckTimer: ReturnType<typeof setTimeout> | undefined
function updateStuck(): void {
  const el = scrollEl.value
  if (el) stuck.value = el.scrollHeight - el.scrollTop - el.clientHeight <= BOTTOM_SLACK
}
function settleStuck(): void {
  clearTimeout(stuckTimer)
  stuckTimer = setTimeout(updateStuck, Math.max(0, autoUntil - performance.now()) + 16)
}
function onScroll(): void {
  scheduleCheck()
  if (performance.now() < autoUntil) settleStuck()
  else updateStuck()
}
onUnmounted(() => clearTimeout(stuckTimer))

/** 程序要滚到第 index 项了：先定下滚完是不是停在最底，这 ms 毫秒里不按位置算 */
function aim(index: number, align: 'start' | 'end', ms: number): void {
  stopGlide()
  stuck.value = align === 'end' && index === items.value.length - 1
  autoUntil = performance.now() + ms
  settleStuck()
}

/** 一下子滚到第 index 项贴着屏幕底部（end）或者顶上（start）；高度量好以后再滚两次，保证准 */
function scrollToEnd(index: number, align: 'start' | 'end' = 'end'): void {
  if (index < 0) return
  aim(index, align, AUTO_SCROLL_MS)
  const go = () => virtualizer.value.scrollToIndex(index, { align })
  go()
  requestAnimationFrame(() => {
    go()
    requestAnimationFrame(go)
  })
}

/**
 * 跟着新消息走：慢慢滑上来，不一下子跳上来（2026-12-15，一下子跳看着累）。先快后慢，像安卓的列表；
 * 一条消息 200 多毫秒，一屏左右 400 毫秒。每一帧都重新算终点（新消息量好高度会变），最后再对一次；
 * 你一滑就停下，听你的
 */
const GLIDE_MIN_MS = 200
const GLIDE_MAX_MS = 400
let glideFrame = 0
function stopGlide(): void {
  cancelAnimationFrame(glideFrame)
  glideFrame = 0
}
function glideTo(index: number, align: 'start' | 'end'): void {
  const el = scrollEl.value
  if (index < 0 || !el) return
  const target = (): number => virtualizer.value.getOffsetForIndex(index, align)?.[0] ?? el.scrollTop
  const from = el.scrollTop
  const duration = Math.min(GLIDE_MAX_MS, GLIDE_MIN_MS + Math.abs(target() - from) / 3)
  aim(index, align, duration + AUTO_SCROLL_MS)
  const start = performance.now()
  const step = (): void => {
    const t = Math.min(1, (performance.now() - start) / duration)
    el.scrollTop = from + (target() - from) * (1 - (1 - t) ** 3)
    glideFrame = requestAnimationFrame(t < 1 ? step : () => {
      glideFrame = 0
      el.scrollTop = target()
    })
  }
  glideFrame = requestAnimationFrame(step)
}
/** 正在滑的时候你自己滑了：停下，马上按位置算是不是在最底 */
function onUserScroll(): void {
  if (!glideFrame) return
  stopGlide()
  autoUntil = 0
}
onUnmounted(stopGlide)

/** 这本书的聊天记录已经滚到上次读到的地方了 */
const initialized = ref(false)

// 打开群
watch(
  bookId,
  async (id) => {
    if (!id) return
    initialized.value = false
    await reading.open(id)
    if (reading.bookId !== id) void router.replace('/chats') // 没有这本书
  },
  { immediate: true },
)

/**
 * 从查找聊天记录点进来（地址里 msg=消息 id，2026-12-14）：这条放在顶上，底下一块灰色，一会儿淡掉（照真微信）。
 * 只是回头看，阅读位置不往回改（只往后走）
 */
const shownId = (() => {
  const id = Number(route.query.msg)
  return Number.isInteger(id) && id > 0 ? id : null
})()
const flashId = ref<number | null>(null)
let flashTimer: ReturnType<typeof setTimeout> | undefined
onUnmounted(() => clearTimeout(flashTimer))

// 第一次拿到这本书的聊天记录：从查找聊天记录点进来，那一条放在顶上；刚在章节列表里跳过章，就让那一章的分隔条贴着顶上；
// 不然滚到上次读到的地方（没读过就停在最上面）
watch(
  [ready, () => items.value.length],
  async () => {
    if (!ready.value || initialized.value || items.value.length === 0) return
    initialized.value = true
    await nextTick()
    const shown = indexOfMessage(shownId)
    const target = reading.takeScrollTarget()
    const divider = indexOfDivider(target)
    const at = indexOfMessage(reading.positionId)
    if (shown >= 0) {
      scrollToEnd(shown, 'start')
      flashId.value = shownId
      flashTimer = setTimeout(() => (flashId.value = null), 1500)
    } else if (divider >= 0) scrollToEnd(divider, 'start')
    else if (at >= 0) scrollToEnd(at)
    else if (scrollEl.value) scrollEl.value.scrollTop = 0
    settleStuck() // 消息少、一屏放得下时没有滚动，也要看一次是不是在最底
    scheduleCheck()
  },
  { immediate: true },
)

// 阅读位置和看到的人物
let checkTimer: ReturnType<typeof setTimeout> | undefined
function scheduleCheck(): void {
  clearTimeout(checkTimer)
  checkTimer = setTimeout(checkScreen, 300)
}
function checkScreen(): void {
  const el = scrollEl.value
  if (!el || !initialized.value || !ready.value) return
  const top = el.scrollTop
  const bottom = top + el.clientHeight
  // 虚拟列表还没跟上屏幕（刚进群滚过去，还没算出这一屏是哪些消息）：等一会儿再看。
  // 不然拿到的是最上面那一屏，把阅读位置记成第一章（2026-12-14 进群有时停在第一章）
  const offset = virtualizer.value.scrollOffset
  if (offset === null || Math.abs(offset - top) > 2) return scheduleCheck()
  let last: { index: number; id: number } | null = null
  const seen = new Set<string>()
  for (const row of virtualizer.value.getVirtualItems()) {
    const item = items.value[row.index]
    if (!item || item.type !== 'message') continue
    if (row.end > top && row.start < bottom && item.message.kind !== 'mine' && item.message.speakerId) seen.add(item.message.speakerId)
    if (row.end <= bottom + 1 && (!last || row.index > last.index)) last = { index: row.index, id: item.message.id }
  }
  if (last) void reading.savePosition(last.id)
  if (seen.size > 0) void reading.markSeen([...seen])
}
/** 上一次聊天记录的最后一项（认出哪些是新来的） */
let lastKey = ''
watch(() => reading.timeline, async () => {
  now.value = Date.now()
  scheduleCheck()
  const before = lastKey
  lastKey = keyOf(items.value[items.value.length - 1])
  // stuck 还是变之前的：新消息进来不会触发滚动事件
  if (!stuck.value || sending || !initialized.value) return
  await nextTick()
  follow(before)
})

/**
 * 停在最底时来了新消息：跟着滚到最底。一次来的超过一屏（比如发"继续"以后一批马上全部发出来），
 * 滚到最底会把第一条新的顶出屏幕：这时把它放在顶上，剩下的看"N 条新消息"（设计文档 6.6）
 */
function follow(before: string): void {
  const last = items.value.length - 1
  if (last < 0) return
  const first = items.value.findIndex((item) => keyOf(item) === before) + 1
  if (first > 0 && first <= last) {
    const toEnd = virtualizer.value.getOffsetForIndex(last, 'end')?.[0]
    const toFirst = virtualizer.value.getOffsetForIndex(first, 'start')?.[0]
    if (toEnd !== undefined && toFirst !== undefined && toEnd > toFirst) {
      glideTo(first, 'start')
      return
    }
  }
  glideTo(last, 'end')
}
onUnmounted(() => clearTimeout(checkTimer))

// 整章重来换上了（需求 AI-08）：上面的消息变了，屏幕会被挤开；没停在最底时滚回读到的那句（停在最底时上面已经跟着走了）
watch(
  () => reading.swaps,
  async () => {
    if (stuck.value || !initialized.value) return
    await nextTick()
    scrollToEnd(indexOfMessage(reading.positionId))
  },
)
// 离开群聊页：打字暂停一定结束（输入框跟着页面没了，不会再发 typing false）
onUnmounted(() => reading.setTyping(false))

// 点分隔条：临时显示章节名
const titleShown = ref<string | null>(null)
let titleTimer: ReturnType<typeof setTimeout> | undefined
function showTitle(chapterId: string): void {
  titleShown.value = chapterId
  clearTimeout(titleTimer)
  titleTimer = setTimeout(() => (titleShown.value = null), 3000)
}
onUnmounted(() => clearTimeout(titleTimer))

function jumpToUnread(): void {
  scrollToEnd(indexOfMessage(reading.unread.lastId))
}

/** 你发的消息正在进群：这时不跟着滚，发完自己滚（不然打字跳章会先滚到最底再滚回来） */
let sending = false
async function send(text: string): Promise<void> {
  sending = true
  const before = keyOf(items.value[items.value.length - 1])
  try {
    const jumped = await reading.send(text)
    await nextTick()
    // 打字跳章：那一章的分隔条贴着顶上（和章节列表跳章一样）；别的消息滚到最底，
    // 后面跟着一下子来了超过一屏（"继续"马上发出来的）时，你这条放在顶上
    const divider = indexOfDivider(jumped)
    if (divider >= 0) scrollToEnd(divider, 'start')
    else follow(before)
  } finally {
    sending = false
  }
}
</script>

<template>
  <div class="page">
    <NavBar :title="ready ? title : ''" back>
      <template #right>
        <button type="button" @click="router.push(`/chat/${bookId}/info`)"><Icon name="more" :size="24" /></button>
      </template>
    </NavBar>
    <div class="body">
      <div ref="scrollEl" class="scroll" @scroll.passive="onScroll" @wheel.passive="onUserScroll" @touchmove.passive="onUserScroll">
        <div class="inner" :style="{ height: `${virtualizer.getTotalSize()}px` }">
          <div
            v-for="{ row, item } in rows"
            :key="String(row.key)"
            :ref="measure"
            :data-index="row.index"
            class="item"
            :class="{ flash: (item.type === 'message' || item.type === 'gap') && item.message.id === flashId }"
            :style="{ transform: `translateY(${row.start}px)` }"
          >
            <TipLine v-if="item.type === 'divider'" @click="showTitle(item.chapterId)">
              {{ titleShown === item.chapterId ? item.title : formatChatTime(item.time, now) }}
            </TipLine>
            <TipLine v-else-if="item.type === 'join'">你邀请"{{ reading.character(item.characterId)?.name ?? '' }}"加入了群聊</TipLine>
            <TipLine v-else-if="item.type === 'gap'">{{ formatChatTime(item.time, now) }}</TipLine>
            <TipLine v-else-if="item.message.kind === 'rename'">你修改群名为“{{ item.message.text }}”</TipLine>
            <TipLine v-else-if="item.message.kind === 'pat'">{{ patText(item.message.targetId === 'me' ? null : item.message.text) }}</TipLine>
            <MessageRow
              v-else
              :message="item.message"
              :speaker="item.message.speakerId ? reading.character(item.message.speakerId) : undefined"
              :image="item.message.imageNo === undefined ? undefined : reading.image(item.message.imageNo)"
              @retry="reading.retry(item.message.id)"
              @pat="reading.pat(item.message.kind === 'mine' ? 'me' : item.message.speakerId)"
              @open="openProfile(item.message.kind === 'mine' ? 'me' : item.message.speakerId)"
              @open-image="viewing = item.message.imageNo === undefined ? null : reading.image(item.message.imageNo)"
            />
          </div>
        </div>
      </div>
      <NewMessages v-if="ready && !stuck && reading.unread.count > 0" :count="reading.unread.count" @click="jumpToUnread" />
    </div>
    <InputBar ref="inputBar" @send="send" @typing="onTyping" @at="openAt" />
    <AtCommands v-if="atOpen" :speed="reading.speed" :paused="reading.paused" @pick="pickCommand" @close="closeAt" />
    <ImageViewer v-if="viewing" :src="viewing.src" :width="viewing.width" :height="viewing.height" @close="viewing = null" />
  </div>
</template>

<style scoped>
.page {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  min-height: 0;
  position: relative;
}
.scroll {
  height: 100%;
  overflow-y: auto;
  overflow-anchor: none;
}
.inner {
  position: relative;
  width: 100%;
}
.item {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  transition: background-color 0.5s;
}
.item.flash {
  background: var(--wx-search-flash);
  transition: none;
}
</style>
