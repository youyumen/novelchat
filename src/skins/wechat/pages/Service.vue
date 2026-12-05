<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useWalletStore } from '../../../stores/wallet'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { balanceText } from '../wallet'

/**
 * 我 → 服务：照安卓微信的样子（绿色大卡片：收付款、钱包，钱包下面是余额；下面几块九宫格）。
 * 只有"钱包"能点；钱包下面的金额是 AI 余额。
 */
const router = useRouter()
const wallet = useWalletStore()
onMounted(() => void wallet.refresh())

const SECTIONS: { title: string; items: { name: string; icon: string; color: string }[] }[] = [
  {
    title: '金融理财',
    items: [
      { name: '信用卡还款', icon: 'svc-card', color: '#07c160' },
      { name: '理财通', icon: 'svc-drop', color: '#2782d7' },
      { name: '保险服务', icon: 'svc-shield', color: '#fa9d3b' },
    ],
  },
  {
    title: '生活服务',
    items: [
      { name: '手机充值', icon: 'svc-phone', color: '#2782d7' },
      { name: '生活缴费', icon: 'svc-leaf', color: '#07c160' },
      { name: 'Q币充值', icon: 'svc-bell', color: '#2782d7' },
      { name: '城市服务', icon: 'svc-city', color: '#07c160' },
      { name: '腾讯公益', icon: 'svc-heart', color: '#fa5151' },
      { name: '医疗健康', icon: 'svc-medical', color: '#fa9d3b' },
    ],
  },
  {
    title: '交通出行',
    items: [
      { name: '出行服务', icon: 'svc-compass', color: '#2782d7' },
      { name: '火车票机票', icon: 'svc-train', color: '#07c160' },
      { name: '滴滴出行', icon: 'svc-ride', color: '#fa9d3b' },
      { name: '酒店', icon: 'svc-hotel', color: '#07c160' },
    ],
  },
]
</script>

<template>
  <div class="page">
    <NavBar title="服务" back>
      <template #right>
        <button type="button"><Icon name="more" :size="24" /></button>
      </template>
    </NavBar>
    <div class="scroll">
      <div class="hero">
        <div class="hero-item">
          <Icon name="pay-code" :size="34" />
          <div class="hero-name">收付款</div>
        </div>
        <div class="hero-item" @click="router.push('/wallet')">
          <Icon name="wallet" :size="34" />
          <div class="hero-name">钱包</div>
          <div class="hero-sub">{{ balanceText(wallet.balance) }}</div>
        </div>
      </div>
      <div v-for="s in SECTIONS" :key="s.title" class="box">
        <div class="box-title">{{ s.title }}</div>
        <div class="grid">
          <div v-for="it in s.items" :key="it.name" class="cell">
            <span :style="{ color: it.color, display: 'flex' }"><Icon :name="it.icon" :size="30" /></span>
            <div class="cell-name">{{ it.name }}</div>
          </div>
        </div>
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
  padding: 0 8px 16px;
}
.hero {
  display: flex;
  height: 140px;
  border-radius: 8px;
  /* 真截图里取的颜色，比聊天里的绿色深一点 */
  background: #28ac64;
  color: var(--wx-on-green);
}
.hero-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 32px;
}
.hero-name {
  margin-top: 10px;
  font-size: 17px;
}
.hero-sub {
  margin-top: 4px;
  font-size: 13px;
  opacity: 0.7;
}
.box {
  margin-top: 8px;
  padding: 18px 0 10px;
  border-radius: 8px;
  background: var(--wx-cell-bg);
}
.box-title {
  padding: 0 16px;
  font-size: 13px;
  color: var(--wx-text-2);
}
.grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
}
.cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 22px 0 18px;
}
.cell-name {
  margin-top: 10px;
  font-size: 14px;
  color: var(--wx-text);
}
</style>
