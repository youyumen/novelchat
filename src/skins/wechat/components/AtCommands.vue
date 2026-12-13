<script setup lang="ts">
import { commandHint, type PickCommand } from '../../../core/read/input'
import type { SendSpeed } from '../../../core/read/speed'
import { useBackClose } from '../back'
import Icon from './Icon.vue'

/**
 * 打"@"弹出的"选择指令"（设计文档 6.8）：照真安卓微信的"选择提醒的人"，一行行不是人，是指令。
 * 灰字按打开那一刻的速度和停没停写，弹着的时候不变。搜索框、"多选"只有样子，点了没反应。
 * 点左上 ⌄、点上面变暗的地方、按返回键都是 close；点一行是 pick
 */
const props = defineProps<{ speed: SendSpeed; paused: boolean }>()
const emit = defineEmits<{ pick: [command: PickCommand]; close: [] }>()
useBackClose(() => emit('close'))

const ROWS: readonly { command: PickCommand; title: string; icon: string; color: string }[] = [
  { command: 'continue', title: '继续', icon: 'cmd-play', color: 'var(--wx-green)' },
  { command: 'faster', title: '快点', icon: 'cmd-fast', color: 'var(--wx-blue)' },
  { command: 'slower', title: '慢点', icon: 'cmd-slow', color: 'var(--wx-orange)' },
  { command: 'pause', title: '停', icon: 'cmd-pause', color: 'var(--wx-purple)' },
  { command: 'jump', title: '从第…章开始', icon: 'cmd-jump', color: 'var(--wx-yellow)' },
  { command: 'redo', title: '重来', icon: 'cmd-redo', color: 'var(--wx-red)' },
  { command: 'redoChapter', title: '第…章重来', icon: 'cmd-redo', color: 'var(--wx-link)' },
]
const rows = ROWS.map((row) => ({ ...row, hint: commandHint(row.command, props.speed, props.paused) }))
</script>

<template>
  <div class="mask" @click.self="emit('close')">
    <div class="sheet">
      <div class="head">
        <button class="fold" type="button" @click="emit('close')"><Icon name="chevron-down" :size="20" /></button>
        <span class="title">选择指令</span>
        <span class="multi">多选</span>
      </div>
      <div class="search"><Icon name="search" :size="18" /><span>搜索</span></div>
      <div v-for="row in rows" :key="row.command" class="row" @click="emit('pick', row.command)">
        <span class="icon" :style="{ background: row.color }"><Icon :name="row.icon" :size="22" /></span>
        <span class="text">
          <span class="name">{{ row.title }}</span>
          <span class="hint">{{ row.hint }}</span>
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mask {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  background: var(--wx-mask);
}
.sheet {
  border-radius: 12px 12px 0 0;
  background: var(--wx-cell-bg);
  padding-bottom: calc(8px + env(safe-area-inset-bottom));
}
.head {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 48px;
}
.fold {
  position: absolute;
  left: 8px;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.05);
  color: var(--wx-text);
}
.title {
  font-size: 17px;
  font-weight: 500;
}
.multi {
  position: absolute;
  right: 16px;
  font-size: 16px;
}
.search {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  margin: 0 14px 6px;
  padding: 0 12px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.05);
  color: var(--wx-text-3);
  font-size: 16px;
}
.row {
  display: flex;
  align-items: center;
  height: 50px;
  padding-left: 14px;
}
.icon {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
}
.text {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  margin-left: 14px;
  border-bottom: 0.5px solid var(--wx-line);
}
.row:last-child .text {
  border-bottom: 0;
}
.name {
  font-size: 16px;
  line-height: 22px;
  color: var(--wx-text);
}
.hint {
  font-size: 13px;
  line-height: 18px;
  color: var(--wx-text-2);
}
</style>
