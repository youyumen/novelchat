<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useWalletStore } from '../../../stores/wallet'
import Cell from '../components/Cell.vue'
import CellGroup from '../components/CellGroup.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { balanceText } from '../wallet'

/**
 * 服务 → 钱包：照安卓微信 8.0.80 的样子（两组行；右上角"账单"）。
 * 能点的：零钱（AI 余额）、银行卡（填 Key）、账单（AI 用量）。
 */
const router = useRouter()
const wallet = useWalletStore()
onMounted(() => void wallet.refresh())

interface Row {
  title: string
  icon: string
  color: string
  value?: string
  /** 右边显示 AI 余额 */
  balance?: boolean
  to?: string
}
const GROUPS: Row[][] = [
  [
    { title: '零钱', icon: 'pay', color: 'var(--wx-yellow)', balance: true, to: '/wallet/balance' },
    { title: '零钱通', icon: 'diamond', color: 'var(--wx-yellow)', value: '¥0.00' },
    { title: '小金罐', icon: 'jar', color: 'var(--wx-yellow)' },
    { title: '银行卡', icon: 'card', color: 'var(--wx-blue)', to: '/wallet/cards' },
    { title: '亲属卡', icon: 'family-card', color: 'var(--wx-orange)' },
    { title: '零花钱', icon: 'pocket-money', color: 'var(--wx-yellow)' },
  ],
  [
    { title: '支付分', icon: 'pay-score', color: 'var(--wx-green)' },
    { title: '支付设置', icon: 'settings', color: 'var(--wx-blue)' },
    { title: '身份信息', icon: 'id-info', color: 'var(--wx-blue)' },
    { title: '客服中心', icon: 'customer-service', color: 'var(--wx-green)' },
  ],
]

function open(r: Row): void {
  if (r.to) void router.push(r.to)
}
</script>

<template>
  <div class="page">
    <NavBar title="钱包" back>
      <template #right>
        <button class="text" type="button" @click="router.push('/wallet/bill')">账单</button>
      </template>
    </NavBar>
    <div class="scroll">
      <CellGroup v-for="(g, i) in GROUPS" :key="i">
        <Cell v-for="r in g" :key="r.title" :title="r.title" arrow @click="open(r)">
          <template #icon>
            <span class="row-icon" :style="{ color: r.color }"><Icon :name="r.icon" :size="26" /></span>
          </template>
          <template v-if="r.value || r.balance" #right>
            <span class="value">{{ r.balance ? balanceText(wallet.balance) : r.value }}</span>
          </template>
        </Cell>
      </CellGroup>
    </div>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.text {
  font: inherit;
  font-size: 16px;
}
.row-icon {
  display: flex;
  margin-left: 2px;
}
.value {
  font-size: 17px;
  color: var(--wx-text);
}
</style>
