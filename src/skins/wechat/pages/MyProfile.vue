<script setup lang="ts">
import { useRouter } from 'vue-router'
import Cell from '../components/Cell.vue'
import CellGroup from '../components/CellGroup.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { MY_WXID } from '../me'
import { useAvatarSrc } from '../useAvatarSrc'

/**
 * 个人资料：我 → 点最上面那一块进来；群里单击自己的头像、聊天信息里点"我"也进这里。
 * 照真安卓微信（2025-05）列出每一行；只有"头像"能点（进黑底头像页），其他行没反应。
 */
const router = useRouter()
const avatars = useAvatarSrc()
</script>

<template>
  <div class="page">
    <NavBar title="个人资料" back />
    <div class="scroll">
      <CellGroup>
        <Cell title="头像" arrow @click="router.push('/me/avatar')">
          <template #right><img class="thumb" :src="avatars.me()" alt="" /></template>
        </Cell>
        <Cell title="名字" value="我" arrow />
        <Cell title="性别" arrow />
        <Cell title="地区" arrow />
        <Cell title="手机号" arrow />
        <Cell title="微信号" :value="MY_WXID" arrow />
        <Cell title="我的二维码" arrow>
          <template #right><Icon class="qr" name="qrcode" :size="18" /></template>
        </Cell>
        <Cell title="拍一拍" arrow />
        <Cell title="签名" arrow />
      </CellGroup>
      <CellGroup><Cell title="来电铃声" arrow /></CellGroup>
      <CellGroup>
        <Cell title="我的地址" arrow />
        <Cell title="我的发票抬头" arrow />
      </CellGroup>
      <CellGroup><Cell title="微信豆" arrow /></CellGroup>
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
  padding-bottom: 32px;
}
.thumb {
  display: block;
  width: 36px;
  height: 36px;
  border-radius: 4px;
  object-fit: cover;
}
.qr {
  color: var(--wx-text-3);
}
</style>
