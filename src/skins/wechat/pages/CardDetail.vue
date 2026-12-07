<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSettingsStore } from '../../../stores/settings'
import { useWalletStore } from '../../../stores/wallet'
import { goBack } from '../goBack'
import ActionSheet from '../components/ActionSheet.vue'
import Icon from '../components/Icon.vue'
import { cardColor, cardName, keyTail } from '../wallet'

/**
 * 银行卡 → 点一张卡：卡片详情（计划 9），照安卓微信的样子（整页是卡的颜色；左上 ×、右上 ···；
 * 中间图标、名字、卡号、"完整卡号"；下面白色圆角框）。框里原来的"交易明细""支付限额查询"换成卡号、地址、模型三行，
 * 点一行进修改页。··· 弹出底部菜单："优先使用"（正在用的卡没有这一项）、"解除绑定"、取消；
 * 优先使用、解除绑定以后都回到银行卡列表。这张卡不存在（刚解绑、乱填的地址）就回银行卡列表。
 */
const route = useRoute()
const router = useRouter()
const settings = useSettingsStore()
const wallet = useWalletStore()
const id = String(route.params.id)
const card = computed(() => settings.cards.find((c) => c.id === id))
const color = computed(() => (card.value ? cardColor(card.value.baseUrl) : ''))
const inUse = computed(() => settings.activeId === id)
const showFull = ref(false)
const sheet = ref(false)
const ITEMS = computed(() => (inUse.value ? ['解除绑定'] : ['优先使用', '解除绑定']))
const ROWS = computed(() =>
  card.value
    ? [
        { field: 'key', label: '卡号', value: '•••• ' + keyTail(card.value.apiKey) },
        { field: 'url', label: '地址', value: card.value.baseUrl },
        { field: 'model', label: '模型', value: card.value.model },
      ]
    : [],
)

onMounted(async () => {
  await settings.load()
  if (!card.value) void router.replace('/wallet/cards')
})

async function pick(index: number): Promise<void> {
  sheet.value = false
  if (ITEMS.value[index] === '优先使用') {
    await settings.use(id)
    void wallet.refresh()
  } else {
    await settings.remove(id)
  }
  goBack(router)
}
</script>

<template>
  <div v-if="card" class="page" :style="{ background: color }">
    <div class="top">
      <button class="btn" type="button" @click="goBack(router)"><Icon name="close" :size="24" /></button>
      <button class="btn" type="button" @click="sheet = true"><Icon name="more" :size="24" /></button>
    </div>
    <div class="head">
      <span class="badge" :style="{ color }"><Icon name="card" :size="18" /></span>
      <div class="name">{{ cardName(card.baseUrl) }} 储蓄卡</div>
      <div v-if="showFull" class="no full">{{ card.apiKey }}</div>
      <div v-else class="no"><span>****</span><span>****</span><span>****</span><span>{{ keyTail(card.apiKey) }}</span></div>
      <button class="pill" type="button" @click="showFull = !showFull">
        <Icon :name="showFull ? 'eye-off' : 'eye'" :size="14" />
        <span>{{ showFull ? '隐藏卡号' : '完整卡号' }}</span>
      </button>
    </div>
    <div class="box">
      <div v-for="r in ROWS" :key="r.field" class="row" @click="router.push(`/wallet/cards/${id}/edit/${r.field}`)">
        <span class="label">{{ r.label }}</span>
        <span class="value">{{ r.value }}</span>
        <Icon class="arrow" name="chevron-right" :size="16" />
      </div>
    </div>
    <ActionSheet v-if="sheet" :items="ITEMS.map((text) => ({ text }))" @pick="pick" @close="sheet = false" />
  </div>
</template>

<style scoped>
.page {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  color: #fff;
}
.top {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 44px;
  padding: 0 6px;
}
.btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: #fff;
}
.head {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 46px 24px 0;
}
.badge {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #fff;
}
.name {
  margin-top: 16px;
  font-size: 15px;
  line-height: 20px;
  opacity: 0.75;
}
.no {
  display: flex;
  gap: 8px;
  margin-top: 8px;
  font-size: 20px;
  line-height: 24px;
  letter-spacing: 1px;
}
.no.full {
  font-size: 15px;
  letter-spacing: 0;
  word-break: break-all;
  text-align: center;
}
.pill {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  margin-top: 21px;
  padding: 0 12px;
  border: 0;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.12);
  color: rgba(255, 255, 255, 0.85);
  font: inherit;
  font-size: 14px;
}
.box {
  margin: 40px 16px 0;
  border-radius: 8px;
  background: var(--wx-cell-bg);
  color: var(--wx-text);
}
.row {
  display: flex;
  align-items: center;
  height: 53px;
  padding: 0 12px 0 16px;
}
.label {
  flex: none;
  width: 56px;
  font-size: 16px;
}
.value {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-align: right;
  font-size: 15px;
  color: var(--wx-text-2);
}
.arrow {
  margin-left: 6px;
  color: var(--wx-text-3);
}
</style>
