<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { DEFAULT_AI } from '../../../core/ai/chat'
import { aiErrorText } from '../../../core/ai/errorText'
import { useSettingsStore } from '../../../stores/settings'
import { useWalletStore } from '../../../stores/wallet'
import Dialog from '../components/Dialog.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import Toast from '../components/Toast.vue'

/**
 * 银行卡 → 添加银行卡：照安卓微信的样子（大标题；"免输卡号添加"银行列表；"输入卡号添加"框；最底下小字）。
 * "输入卡号添加"框里卡号、地址、模型三行（计划 9），地址、模型默认填好 DeepSeek 的。
 * 填了卡号就出现"下一步"：用这三项测一次连接，通了才加卡（还没有正在用的卡时它就是正在用的），换成"已添加"页；
 * 不通就弹框写原因。测的时候离开了页面，结果回来就不管了。银行列表点了没反应。
 * 不写"本服务由财付通提供"（不冒充持牌支付公司）。
 */
const router = useRouter()
const settings = useSettingsStore()
const wallet = useWalletStore()
const cardNo = ref('')
/** 地址、模型默认填好 DeepSeek 的（计划 9：每张卡一套地址、Key、模型） */
const baseUrl = ref(DEFAULT_AI.baseUrl)
const model = ref(DEFAULT_AI.model)
const busy = ref(false)
const message = ref('')
let alive = true
onMounted(() => void settings.load())
onUnmounted(() => (alive = false))

async function next(): Promise<void> {
  if (busy.value || cardNo.value.trim() === '') return
  busy.value = true
  const ai = { baseUrl: baseUrl.value, apiKey: cardNo.value, model: model.value }
  const result = await settings.test(ai)
  if (!alive) return
  if (!result.ok) {
    busy.value = false
    message.value = aiErrorText(result.error)
    return
  }
  await settings.add(ai)
  busy.value = false
  void wallet.refresh()
  void router.replace('/wallet/cards/added')
}
const BANKS = [
  { name: '农业银行', color: '#0f9d78' },
  { name: '工商银行', color: '#e0383e' },
  { name: '建设银行', color: '#2563b6' },
  { name: '邮储银行', color: '#1a8f4c' },
  { name: '中国银行', color: '#c8242b' },
  { name: '招商银行', color: '#d6262c' },
]
</script>

<template>
  <div class="page">
    <NavBar back>
      <template #right>
        <button type="button"><Icon name="help-circle" :size="22" /></button>
      </template>
    </NavBar>
    <div class="scroll">
      <div class="title">添加银行卡</div>
      <div class="box">
        <div class="box-title">免输卡号添加</div>
        <div v-for="b in BANKS" :key="b.name" class="bank">
          <span class="dot" :style="{ borderColor: b.color }"><i :style="{ background: b.color }" /></span>
          <span class="bank-name">{{ b.name }}</span>
          <Icon class="arrow" name="chevron-right" :size="16" />
        </div>
        <div class="all">全部129家银行</div>
      </div>
      <div class="box">
        <div class="box-title">输入卡号添加</div>
        <label class="input-row">
          <span class="label">卡号</span>
          <input v-model="cardNo" class="input" type="text" placeholder="输入本人银行卡号" autocomplete="off" spellcheck="false" />
          <Icon class="camera" name="camera" :size="22" />
        </label>
        <label class="input-row">
          <span class="label">地址</span>
          <input v-model="baseUrl" class="input" type="url" autocomplete="off" spellcheck="false" />
        </label>
        <label class="input-row">
          <span class="label">模型</span>
          <input v-model="model" class="input" type="text" autocomplete="off" spellcheck="false" />
        </label>
      </div>
      <div v-if="cardNo.trim()" class="next-wrap">
        <button class="next" type="button" @click="next">下一步</button>
      </div>
    </div>
    <Toast v-if="busy" icon="loading" />
    <Dialog v-if="message" :message="message" @close="message = ''" />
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
  padding: 0 20px 24px;
}
.title {
  padding: 28px 0 28px;
  text-align: center;
  font-size: 20px;
  font-weight: 600;
}
.box {
  margin-bottom: 12px;
  padding: 16px 16px 4px;
  border-radius: 8px;
  background: var(--wx-cell-bg);
}
.box-title {
  padding-bottom: 6px;
  font-size: 15px;
  font-weight: 500;
}
.bank {
  display: flex;
  align-items: center;
  height: 52px;
  border-bottom: 0.5px solid var(--wx-line);
}
.dot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: 1.5px solid;
  border-radius: 50%;
  box-sizing: border-box;
}
.dot i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.bank-name {
  flex: 1;
  margin-left: 14px;
  font-size: 15px;
}
.arrow {
  color: var(--wx-text-3);
}
.all {
  padding: 14px 0 10px;
  text-align: center;
  font-size: 13px;
  color: var(--wx-text-2);
}
.input-row {
  display: flex;
  align-items: center;
  height: 56px;
}
/* 真微信标题下面和每一行之间都有线 */
.box-title + .bank,
.input-row {
  border-top: 0.5px solid var(--wx-line);
}
.label {
  flex: none;
  width: 72px;
  font-size: 15px;
}
.input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: none;
  font: inherit;
  font-size: 15px;
  color: var(--wx-text);
  caret-color: var(--wx-green);
}
.input::placeholder {
  color: var(--wx-text-3);
}
.camera {
  color: var(--wx-text-3);
}
.next-wrap {
  display: flex;
  justify-content: center;
  padding-top: 20px;
}
.next {
  width: 184px;
  height: 44px;
  border: 0;
  border-radius: 6px;
  background: var(--wx-green);
  color: var(--wx-on-green);
  font: inherit;
  font-size: 16px;
  font-weight: 600;
}
</style>
