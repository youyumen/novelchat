<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useWalletStore } from '../../../stores/wallet'
import NavBar from '../components/NavBar.vue'
import { balanceParts } from '../wallet'

/**
 * 钱包 → 零钱：照安卓微信的样子（白底；黄色圆形图标、"我的零钱"、大字金额；充值、提现两个按钮）。
 * 金额是 AI 余额；别的都点了没反应。
 * 不放"转入零钱通、七日年化"那一行（那是真实理财产品，不能写假收益率），也不写"本服务由财付通提供"（不冒充持牌支付公司）。
 */
const wallet = useWalletStore()
const money = computed(() => balanceParts(wallet.balance))
onMounted(() => void wallet.refresh())
</script>

<template>
  <div class="page status-white">
    <NavBar class="nav-white" back>
      <template #right>
        <button class="text" type="button">零钱明细</button>
      </template>
    </NavBar>
    <div class="scroll">
      <div class="head">
        <div class="coin">¥</div>
        <div class="label">我的零钱</div>
        <div class="amount"><span class="yen">{{ money.symbol }}</span>{{ money.amount }}</div>
      </div>
      <div class="spacer" />
      <div class="buttons">
        <button class="btn green" type="button">充值</button>
        <button class="btn gray" type="button">提现</button>
      </div>
      <div class="foot">
        <div class="faq">常见问题</div>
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
.text {
  font: inherit;
  font-size: 16px;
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
  padding-top: 52px;
}
.coin {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  background: var(--wx-yellow);
  color: #fff;
  font-size: 30px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}
.label {
  margin-top: 32px;
  font-size: 15px;
}
.amount {
  margin-top: 10px;
  font-size: 40px;
  font-weight: 600;
  letter-spacing: 0.5px;
}
.yen {
  margin-right: 6px;
  font-size: 32px;
}
.spacer {
  flex: 1;
  min-height: 40px;
}
.buttons {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}
.btn {
  width: 170px;
  height: 44px;
  border: 0;
  border-radius: 6px;
  font: inherit;
  font-size: 16px;
  font-weight: 600;
}
.green {
  background: var(--wx-green);
  color: var(--wx-on-green);
}
.gray {
  background: #f2f2f2;
  color: var(--wx-text);
}
.foot {
  padding: 72px 0 24px;
  text-align: center;
}
.faq {
  font-size: 14px;
  color: var(--wx-link);
}
</style>
