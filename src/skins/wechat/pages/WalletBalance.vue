<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useWalletStore } from '../../../stores/wallet'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { balanceParts } from '../wallet'

/**
 * 钱包 → 零钱：照安卓微信的样子（白底；黄色圆形图标、"我的零钱"、大字金额；转入零钱通一行；充值、提现两个按钮）。
 * 金额是 AI 余额；别的都点了没反应。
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
      <div class="promo">
        <span class="promo-icon"><Icon name="diamond" :size="22" /></span>
        <div class="promo-body">
          <div class="promo-title">转入零钱通，能赚又能花</div>
          <div class="promo-sub">零钱通 七日年化1.18%</div>
        </div>
        <Icon class="arrow" name="chevron-right" :size="16" />
      </div>
      <div class="spacer" />
      <div class="buttons">
        <button class="btn green" type="button">充值</button>
        <button class="btn gray" type="button">提现</button>
      </div>
      <div class="foot">
        <div class="faq">常见问题</div>
        <div class="small">本服务由财付通提供</div>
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
.promo {
  display: flex;
  align-items: center;
  margin: 28px 24px 0;
  padding: 12px 0;
  border-top: 0.5px solid var(--wx-line);
  border-bottom: 0.5px solid var(--wx-line);
}
.promo-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: #f5f5f5;
  color: var(--wx-yellow);
}
.promo-body {
  flex: 1;
  margin-left: 12px;
}
.promo-title {
  font-size: 16px;
}
.promo-sub {
  margin-top: 4px;
  font-size: 13px;
  color: var(--wx-text);
}
.arrow {
  color: var(--wx-text-3);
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
.small {
  margin-top: 8px;
  font-size: 12px;
  color: var(--wx-text-3);
}
</style>
