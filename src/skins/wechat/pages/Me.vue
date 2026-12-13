<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAvatarSrc } from '../useAvatarSrc'
import Avatar from '../components/Avatar.vue'
import Cell from '../components/Cell.vue'
import CellGroup from '../components/CellGroup.vue'
import Icon from '../components/Icon.vue'
import { MY_WXID } from '../me'

const router = useRouter()
const avatars = useAvatarSrc()

const GROUPS = [
  [{ title: '服务', icon: 'service', color: 'var(--wx-green)' }],
  [
    { title: '收藏', icon: 'favorites', color: 'var(--wx-orange)' },
    { title: '朋友圈', icon: 'album', color: 'var(--wx-blue)' },
    { title: '订单与卡包', icon: 'card', color: 'var(--wx-blue)' },
    { title: '表情', icon: 'sticker', color: 'var(--wx-yellow)' },
  ],
  [{ title: '设置', icon: 'settings', color: 'var(--wx-blue)' }],
]

function open(title: string): void {
  if (title === '服务') void router.push('/service')
  if (title === '设置') void router.push('/settings')
}
</script>

<template>
  <div class="me status-white">
    <div class="profile" @click="router.push('/me/profile')">
      <Avatar :src="avatars.me()" :size="64" :radius="8" />
      <div class="info">
        <div class="name">我</div>
        <div class="wxid">微信号：{{ MY_WXID }}</div>
        <span class="status">+ 状态</span>
      </div>
      <Icon class="qr" name="qrcode" :size="20" />
      <Icon class="arrow" name="chevron-right" :size="16" />
    </div>
    <CellGroup v-for="(g, i) in GROUPS" :key="i">
      <Cell v-for="r in g" :key="r.title" :title="r.title" arrow @click="open(r.title)">
        <template #icon>
          <span :style="{ color: r.color, display: 'flex' }"><Icon :name="r.icon" :size="24" /></span>
        </template>
      </Cell>
    </CellGroup>
  </div>
</template>

<style scoped>
.profile {
  display: flex;
  align-items: flex-start;
  padding: 64px 24px 32px;
  margin-bottom: 8px;
  background: var(--wx-cell-bg);
}
.info {
  flex: 1;
  min-width: 0;
  margin-left: 16px;
}
.name {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.3;
}
.wxid {
  margin-top: 4px;
  font-size: 15px;
  color: var(--wx-text-2);
}
.status {
  display: inline-block;
  margin-top: 8px;
  padding: 2px 10px;
  border: 0.5px solid var(--wx-line);
  border-radius: 12px;
  font-size: 13px;
  color: var(--wx-text-2);
}
.qr {
  margin: 20px 8px 0 0;
  color: var(--wx-text-2);
}
.arrow {
  margin-top: 22px;
  color: var(--wx-text-3);
}
</style>
