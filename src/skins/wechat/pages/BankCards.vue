<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useSettingsStore } from '../../../stores/settings'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { cardColor, cardName, keyTail } from '../wallet'

/**
 * 钱包 → 银行卡：照安卓微信的样子（灰底；一张张彩色圆角卡片；"添加银行卡"一行；最底下"申请信用卡"）。
 * 每张卡是一套 AI 接口（地址、Key、模型，计划 9），正在用的排第一张、不加标记；没有卡只有"添加银行卡"。点卡片进卡片详情。
 * 不写"本服务由财付通提供"（不冒充持牌支付公司）。
 */
const router = useRouter()
const settings = useSettingsStore()
onMounted(() => void settings.load())
/** store 里已经排好序了 */
const CARDS = computed(() =>
  settings.cards.map((c) => ({ id: c.id, name: cardName(c.baseUrl), color: cardColor(c.baseUrl), type: '储蓄卡', last4: keyTail(c.apiKey) })),
)
</script>

<template>
  <div class="page">
    <NavBar title="银行卡" back>
      <template #right>
        <button type="button"><Icon name="more" :size="24" /></button>
      </template>
    </NavBar>
    <div class="scroll">
      <div
        v-for="c in CARDS"
        :key="c.id"
        class="card"
        :style="{ background: c.color }"
        @click="router.push('/wallet/cards/' + c.id)"
      >
        <div class="card-top">
          <span class="badge" :style="{ color: c.color }"><Icon name="card" :size="16" /></span>
          <div>
            <div class="card-name">{{ c.name }}</div>
            <div class="card-type">{{ c.type }}</div>
          </div>
        </div>
        <div class="card-no">
          <span>••••</span><span>••••</span><span>••••</span><span class="last4">{{ c.last4 }}</span>
        </div>
        <Icon class="watermark" name="card" :size="120" />
      </div>
      <div class="add" @click="router.push('/wallet/cards/add')">
        <Icon name="plus" :size="22" />
        <span>添加银行卡</span>
      </div>
      <div class="spacer" />
      <div class="foot">
        <div class="apply"><Icon name="card" :size="16" /><span>申请信用卡</span></div>
      </div>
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
  display: flex;
  flex-direction: column;
  padding: 4px 12px 0;
}
.card {
  position: relative;
  overflow: hidden;
  height: 112px;
  margin-bottom: 8px;
  padding: 16px 16px 0;
  box-sizing: border-box;
  border-radius: 8px;
  color: #fff;
}
.card-top {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.badge {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #fff;
}
.card-name {
  font-size: 16px;
  font-weight: 500;
  line-height: 26px;
}
.card-type {
  font-size: 12px;
  opacity: 0.7;
}
.card-no {
  display: flex;
  gap: 14px;
  margin: 18px 0 0 36px;
  font-size: 16px;
  letter-spacing: 1px;
}
.last4 {
  letter-spacing: 0.5px;
}
.watermark {
  position: absolute;
  right: -16px;
  top: -10px;
  opacity: 0.12;
}
.add {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 74px;
  padding: 0 16px;
  border-radius: 8px;
  background: var(--wx-cell-bg);
  font-size: 16px;
}
.spacer {
  flex: 1;
}
.foot {
  padding: 24px 0 16px;
  text-align: center;
}
.apply {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  color: var(--wx-text-2);
}
</style>
