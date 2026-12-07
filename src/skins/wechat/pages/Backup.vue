<script setup lang="ts">
import { onUnmounted, ref, shallowRef } from 'vue'
import type { RestorePlan } from '../../../db/backupFile'
import { pickAnyFile } from '../../../platform/pickFile'
import { useBackupStore } from '../../../stores/backup'
import { errorReason, REFUSAL_TEXT, restoreSheetText } from '../backup'
import ConfirmSheet from '../components/ConfirmSheet.vue'
import Dialog from '../components/Dialog.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import Toast from '../components/Toast.vue'

/**
 * 聊天记录管理 → 备份与恢复（计划 10）：照安卓微信 2026 年的样子
 * （标题栏只有返回；中间大图标、"备份与恢复"、一段说明；白色圆角卡片里一行行；底部"备份的安全性"）。
 * 能点的：备份到其他位置（打包、弹分享面板）、从其他位置恢复（选文件、确认、补上手机上没有的）。
 * "备份到电脑"、"备份的安全性"点了没反应。
 */
const store = useBackupStore()

/** 正在做的事，显示转圈的小黑框 */
const busy = ref<'' | 'backup' | 'restore'>('')
/** 提示框里的话 */
const message = ref('')
/** 等你确认的恢复 */
const plan = shallowRef<RestorePlan | null>(null)
/** 恢复好了，对勾小黑框 2 秒 */
const done = ref(false)
let doneTimer: ReturnType<typeof setTimeout> | undefined
onUnmounted(() => clearTimeout(doneTimer))

const ROWS = [
  { key: 'pc', icon: 'monitor', title: '备份到电脑', sub: '当前未登录' },
  { key: 'other', icon: 'devices', title: '备份到其他位置' },
  { key: 'restore', icon: 'phone-in', title: '从其他位置恢复' },
] as const

function open(key: string): void {
  if (busy.value) return
  if (key === 'other') void backupNow()
  if (key === 'restore') void pickRestore()
}

async function backupNow(): Promise<void> {
  busy.value = 'backup'
  try {
    if ((await store.backup()) === 'empty') message.value = '还没有聊天记录，不用备份'
  } catch (e) {
    message.value = `备份失败：${errorReason(e)}`
  } finally {
    busy.value = ''
  }
}

async function pickRestore(): Promise<void> {
  const file = await pickAnyFile()
  if (!file) return
  busy.value = 'restore'
  try {
    const check = await store.check(file)
    if (check.ok) plan.value = check.plan
    else message.value = REFUSAL_TEXT[check.reason]
  } catch (e) {
    message.value = `恢复失败：${errorReason(e)}`
  } finally {
    busy.value = ''
  }
}

async function confirmRestore(): Promise<void> {
  const chosen = plan.value
  plan.value = null
  if (!chosen) return
  busy.value = 'restore'
  try {
    await store.restore(chosen)
    done.value = true
    clearTimeout(doneTimer)
    doneTimer = setTimeout(() => (done.value = false), 2000)
  } catch (e) {
    message.value = `恢复失败：${errorReason(e)}`
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <div class="page">
    <NavBar back />
    <div class="scroll">
      <div class="hero">
        <Icon name="backup-clock-lg" :size="64" />
        <div class="title">备份与恢复</div>
        <div class="desc">把聊天记录备份成一个文件，可以存到网盘或发到文件传输助手。重装或换手机后可以恢复。</div>
      </div>
      <div class="card">
        <div v-for="r in ROWS" :key="r.key" class="row" @click="open(r.key)">
          <Icon class="icon" :name="r.icon" :size="22" />
          <div class="body">
            <div class="text">
              <div class="name">{{ r.title }}</div>
              <div v-if="'sub' in r" class="sub">{{ r.sub }}</div>
            </div>
            <Icon class="arrow" name="chevron-right" :size="16" />
          </div>
        </div>
      </div>
      <div class="spacer" />
      <div class="link"><Icon name="shield-check" :size="15" />备份的安全性</div>
    </div>

    <ConfirmSheet
      v-if="plan"
      v-bind="restoreSheetText(plan.newBooks)"
      confirm="恢复"
      @confirm="confirmRestore"
      @close="plan = null"
    />
    <Toast v-if="busy" icon="loading" :text="busy === 'backup' ? '正在备份...' : '正在恢复...'" />
    <Toast v-else-if="done" icon="success" text="已恢复" />
    <Dialog v-if="message" :message="message" @close="message = ''" />
  </div>
</template>

<style scoped>
.page {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
}
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  padding: 0 16px;
}
.hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 56px 20px 28px;
  text-align: center;
}
.title {
  margin-top: 28px;
  font-size: 20px;
  font-weight: 600;
}
.desc {
  margin-top: 16px;
  font-size: 16px;
  line-height: 1.5;
  color: rgba(0, 0, 0, 0.7);
}
.card {
  border-radius: 10px;
  background: var(--wx-cell-bg);
}
.row {
  display: flex;
  align-items: center;
  padding-left: 16px;
}
.icon {
  flex: none;
  margin-right: 12px;
}
.body {
  flex: 1;
  min-width: 0;
  min-height: 30px;
  padding-top: 10px;
  padding-bottom: 10px;
  display: flex;
  align-items: center;
  padding-right: 12px;
  border-bottom: 0.5px solid var(--wx-line);
}
.row:last-child .body {
  border-bottom: 0;
}
.text {
  flex: 1;
  min-width: 0;
}
.name {
  font-size: 16px;
}
.sub {
  margin-top: 2px;
  font-size: 13px;
  color: var(--wx-text-3);
}
.arrow {
  color: var(--wx-text-3);
}
.spacer {
  flex: 1;
}
.link {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 24px 0 40px;
  font-size: 14px;
  color: var(--wx-link);
}
</style>
