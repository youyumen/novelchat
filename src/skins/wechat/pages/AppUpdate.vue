<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { useUpdateStore } from '../../../stores/update'
import Dialog from '../components/Dialog.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { goBack } from '../goBack'

/**
 * 关于工作台 → 版本更新：照安卓微信"版本更新"页的大样子（白底；标题、版本号、本次更新、近期更新；底部绿色按钮）。
 * 标题写"工作台最新版下载"，不写成"安卓微信最新版下载"，不冒充微信的安装包。
 * 按钮跟着状态变：下载 → 正在下载 N% → 安装；没有新版本是灰色"已是最新版本"；没查到是"重试"。
 * 下载时可以返回，下载在后台接着跑。
 */
const router = useRouter()
const update = useUpdateStore()
const dialog = shallowRef<{ message: string; button?: string; then?: () => void } | null>(null)

const show = (message: string, button?: string, then?: () => void): void => {
  dialog.value = { message, button, then }
}
function closeDialog(): void {
  const then = dialog.value?.then
  dialog.value = null
  then?.()
}

async function check(): Promise<void> {
  if ((await update.check()) === 'failed') show('检查更新失败，请检查网络后重试')
}
onMounted(check)

const latest = computed(() => update.result?.latest ?? null)
const recent = computed(() => update.result?.recent ?? [])
const loading = computed(() => update.phase === 'checking' && !update.result)

const button = computed<{ text: string; kind: 'go' | 'busy' | 'off' }>(() => {
  if (update.phase === 'downloading') return { text: `正在下载 ${update.percent}%`, kind: 'busy' }
  if (update.phase === 'downloaded') return { text: '安装', kind: 'go' }
  if (update.phase === 'checking') return { text: '正在检查', kind: 'busy' }
  if (update.hasNew) return { text: '下载', kind: 'go' }
  if (update.checkFailed && !update.result) return { text: '重试', kind: 'go' }
  return { text: '已是最新版本', kind: 'off' }
})

async function press(): Promise<void> {
  if (button.value.kind !== 'go') return
  if (update.phase === 'downloaded') return install()
  if (update.hasNew) {
    if (!update.native) return show('请在手机上更新')
    if ((await update.download()) === 'failed') show('下载失败，请检查网络后重试')
    return
  }
  await check()
}

async function install(): Promise<void> {
  const result = await update.install()
  if (result === 'need-permission') {
    show('需要允许"工作台"安装应用。点"去设置"，打开允许以后回来再点安装', '去设置', () => void update.openInstallSettings())
  } else if (result === 'failed') {
    show('安装失败，请稍后重试')
  }
}
</script>

<template>
  <div class="page status-white">
    <NavBar class="nav-white" title="版本更新">
      <template #left>
        <button class="close" type="button" @click="goBack(router)"><Icon name="close" :size="22" /></button>
      </template>
    </NavBar>
    <div class="scroll">
      <div v-if="loading" class="loading"><Icon name="spinner" :size="28" /></div>
      <template v-else>
        <h1 class="title">工作台最新版下载</h1>
        <div class="ver">版本 {{ latest?.version ?? update.current }}</div>
        <template v-if="latest">
          <div class="label">本次更新</div>
          <div v-for="(n, i) in latest.notes" :key="`n${i}`" class="note">- {{ n }}</div>
          <template v-if="recent.length > 0">
            <div class="label">近期更新</div>
            <div v-for="(n, i) in recent" :key="`r${i}`" class="note">- {{ n }}</div>
          </template>
        </template>
      </template>
    </div>
    <div v-if="!loading" class="bottom">
      <button class="btn" :class="button.kind" type="button" @click="press">{{ button.text }}</button>
    </div>
    <Dialog v-if="dialog" :message="dialog.message" :button="dialog.button" @close="closeDialog" />
  </div>
</template>

<style scoped>
.page {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--wx-cell-bg);
}
.nav-white {
  background: var(--wx-cell-bg);
}
.close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-left: -8px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wx-text);
}
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 24px 24px;
}
.loading {
  display: flex;
  justify-content: center;
  padding-top: 120px;
  color: var(--wx-text-3);
}
.title {
  margin: 32px 0 0;
  font-size: 20px;
  font-weight: 600;
  text-align: center;
}
.ver {
  margin-top: 8px;
  font-size: 14px;
  color: var(--wx-text-3);
  text-align: center;
}
.label {
  margin: 28px 0 8px;
  font-size: 14px;
  color: var(--wx-text-2);
}
.note {
  font-size: 14px;
  line-height: 1.8;
  color: var(--wx-text-2);
}
.bottom {
  flex: none;
  display: flex;
  justify-content: center;
  padding: 16px 0 calc(40px + env(safe-area-inset-bottom));
}
.btn {
  min-width: 184px;
  height: 40px;
  padding: 0 24px;
  border: 0;
  border-radius: 4px;
  font: inherit;
  font-size: 16px;
  font-weight: 500;
  background: var(--wx-green);
  color: var(--wx-on-green);
}
.btn.busy {
  opacity: 0.5;
}
.btn.off {
  background: var(--wx-switch-off);
  color: var(--wx-text-3);
}
</style>
