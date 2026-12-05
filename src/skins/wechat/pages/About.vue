<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUpdateStore } from '../../../stores/update'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { FAKE_WECHAT_VERSION } from '../fakeVersion'

/**
 * 设置 → 关于微信：照安卓微信 8.0.67 的大样子（白底；图标、"微信"、假版本号；三行；最底下协议链接）。
 * 打开时悄悄查一次 GitHub，有新版本就在"版本更新"后面显示 NEW，查不到不提示。只有"版本更新"能点。
 * 最底下一行小字是真实版本号。
 */
const router = useRouter()
const update = useUpdateStore()
onMounted(() => void update.check())

const ROWS = ['功能介绍', '投诉', '版本更新'] as const

function open(row: string): void {
  if (row === '版本更新') void router.push('/settings/about/update')
}
</script>

<template>
  <div class="page status-white">
    <NavBar class="nav-white" back />
    <div class="scroll">
      <div class="head">
        <Icon name="wechat-logo" :size="64" />
        <div class="name">微信</div>
        <div class="version">Version {{ FAKE_WECHAT_VERSION }}</div>
      </div>
      <div class="rows">
        <div v-for="r in ROWS" :key="r" class="row" @click="open(r)">
          <span class="title">{{ r }}</span>
          <span v-if="r === '版本更新' && update.hasNew" class="new">NEW</span>
          <Icon class="arrow" name="chevron-right" :size="16" />
        </div>
      </div>
      <div class="foot">
        <div class="links"><span>《软件许可及服务协议》</span></div>
        <div class="links"><span>《隐私保护指引摘要》</span><span>《隐私保护指引》</span></div>
        <div class="small">内部版本 {{ update.current }}</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--wx-cell-bg);
}
.nav-white {
  background: var(--wx-cell-bg);
}
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}
.head {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 40px;
}
.name {
  margin-top: 16px;
  font-size: 20px;
  font-weight: 600;
}
.version {
  margin-top: 6px;
  font-size: 15px;
  color: var(--wx-text-2);
}
.rows {
  margin: 48px 24px 0;
  border-top: 0.5px solid var(--wx-line);
}
.row {
  display: flex;
  align-items: center;
  height: 56px;
  border-bottom: 0.5px solid var(--wx-line);
  font-size: 17px;
}
.new {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 8px;
  background: var(--wx-red);
  color: var(--wx-on-green);
  font-size: 10px;
  font-weight: 600;
  line-height: 14px;
}
.arrow {
  margin-left: auto;
  color: var(--wx-text-3);
}
.foot {
  margin-top: auto;
  padding: 40px 16px calc(24px + env(safe-area-inset-bottom));
  font-size: 12px;
  line-height: 20px;
  text-align: center;
}
.links {
  color: var(--wx-link);
}
.small {
  margin-top: 6px;
  color: var(--wx-text-3);
}
</style>
