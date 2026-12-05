<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useSettingsStore } from '../../../stores/settings'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { cardName, keyTail } from '../wallet'

/**
 * 钱包 → 银行卡：照安卓微信的样子（灰底；一张张彩色圆角卡片；"添加银行卡"一行；最底下"申请信用卡"）。
 * 填了 Key 就显示一张卡，卡号是 Key 的最后 4 位；没填只有"添加银行卡"。只有一张卡：再添加就是换 Key。点卡片没反应。
 */
const router = useRouter()
const settings = useSettingsStore()
onMounted(() => void settings.load())
const CARD = computed(() =>
  settings.ai.apiKey.trim() === '' ? null : { name: cardName(settings.ai.baseUrl), type: '储蓄卡', last4: keyTail(settings.ai.apiKey) },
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
      <div v-if="CARD" class="card">
        <div class="card-top">
          <span class="badge"><Icon name="card" :size="16" /></span>
          <div>
            <div class="card-name">{{ CARD.name }}</div>
            <div class="card-type">{{ CARD.type }}</div>
          </div>
        </div>
        <div class="card-no">
          <span>••••</span><span>••••</span><span>••••</span><span class="last4">{{ CARD.last4 }}</span>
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
  background: #2f7fd0;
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
  color: #2f7fd0;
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
.small {
  margin-top: 8px;
  font-size: 12px;
  color: var(--wx-text-3);
}
</style>
