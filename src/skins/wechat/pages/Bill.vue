<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useWalletStore } from '../../../stores/wallet'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { goBack } from '../goBack'
import { billColor, billTime, groupByMonth, tokensText } from '../wallet'

/**
 * 钱包 → 账单：照安卓微信的样子（左上角 ×；"全部账单""查找交易""收支统计"一排；按月分组，每月一条灰色标题）。
 * 每次 AI 请求一行：标题是当时的群名，下面是时间，右边是用了多少 token。筛选、查找、收支统计点了没反应。
 */
const router = useRouter()
const wallet = useWalletStore()
const months = computed(() => groupByMonth(wallet.bill))
onMounted(() => void wallet.loadBill())
</script>

<template>
  <div class="page">
    <NavBar title="账单">
      <template #left>
        <button class="close" type="button" @click="goBack(router)"><Icon name="close" :size="22" /></button>
      </template>
      <template #right>
        <button type="button"><Icon name="more" :size="24" /></button>
      </template>
    </NavBar>
    <div class="filters">
      <span class="chip">全部账单<Icon name="caret-down" :size="14" /></span>
      <i class="sep" />
      <span class="chip"><Icon name="search" :size="15" />查找交易</span>
      <span class="stat">收支统计<Icon name="chevron-right" :size="12" /></span>
    </div>
    <div class="scroll">
      <template v-for="m in months" :key="m.key">
        <div class="month">
          <span class="month-title">{{ m.title }}<Icon name="chevron-down" :size="14" /></span>
          <span class="month-total">共 {{ tokensText(m.total) }} tokens</span>
        </div>
        <div class="list">
          <div v-for="r in m.rows" :key="r.id" class="row">
            <span class="icon" :style="{ background: billColor(r.bookId) }"><Icon name="pay" :size="24" /></span>
            <div class="body">
              <div class="line">
                <span class="name">{{ r.groupName || '群聊' }}</span>
                <span class="amount">-{{ tokensText(r.total) }}</span>
              </div>
              <div class="time">{{ billTime(r.at) }}</div>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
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
.filters {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 16px 10px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 34px;
  padding: 0 12px;
  border-radius: 17px;
  /* 真截图里取的颜色：比页面底色深一点的灰 */
  background: #dfdfdf;
  font-size: 14px;
}
.sep {
  width: 0.5px;
  height: 16px;
  background: var(--wx-line);
}
.stat {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  font-size: 14px;
  color: var(--wx-text-2);
}
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.month {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  padding: 0 16px;
}
.month-title {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 16px;
  font-weight: 500;
}
.month-total {
  font-size: 13px;
  color: var(--wx-text-2);
}
.list {
  background: var(--wx-cell-bg);
}
.row {
  display: flex;
  align-items: center;
  padding-left: 16px;
}
.icon {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  color: #fff;
}
.body {
  flex: 1;
  min-width: 0;
  margin-left: 12px;
  padding: 16px 16px 16px 0;
  border-bottom: 0.5px solid var(--wx-line);
}
.row:last-child .body {
  border-bottom: 0;
}
.line {
  display: flex;
  align-items: center;
  gap: 8px;
}
.name {
  flex: 1;
  min-width: 0;
  font-size: 16px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.amount {
  font-size: 16px;
  font-weight: 600;
}
.time {
  margin-top: 4px;
  font-size: 13px;
  color: var(--wx-text-3);
}
</style>
