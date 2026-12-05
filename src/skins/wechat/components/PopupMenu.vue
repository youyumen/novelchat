<script setup lang="ts">
import { useBackClose } from '../back'
import Icon from './Icon.vue'

/** 标题栏 ⊕ 弹出的深色菜单（照微信列出每一项，"发起群聊"和"添加朋友"能用） */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; pick: []; addFriend: [] }>()
useBackClose(() => emit('close'), () => props.open)

const ITEMS = [
  { title: '发起群聊', icon: 'group-chat' },
  { title: '添加朋友', icon: 'add-friend' },
  { title: '扫一扫', icon: 'scan' },
  { title: '收付款', icon: 'pay' },
]

function choose(title: string): void {
  if (title === '发起群聊') {
    emit('close')
    emit('pick')
  } else if (title === '添加朋友') {
    emit('close')
    emit('addFriend')
  }
}
</script>

<template>
  <div v-if="open" class="mask" @click.self="emit('close')">
    <div class="menu">
      <div v-for="item in ITEMS" :key="item.title" class="item" @click="choose(item.title)">
        <Icon :name="item.icon" :size="24" />
        <span class="text">{{ item.title }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mask {
  position: absolute;
  inset: 0;
  z-index: 20;
}
.menu {
  position: absolute;
  top: 44px;
  right: 8px;
  width: 160px;
  border-radius: 6px;
  background: var(--wx-menu-bg);
  color: var(--wx-menu-text);
}
.menu::before {
  content: '';
  position: absolute;
  top: -5px;
  right: 18px;
  width: 10px;
  height: 10px;
  background: var(--wx-menu-bg);
  transform: rotate(45deg);
}
.item {
  position: relative;
  display: flex;
  align-items: center;
  height: 56px;
  padding-left: 20px;
}
.text {
  flex: 1;
  height: 100%;
  display: flex;
  align-items: center;
  margin-left: 16px;
  font-size: 16px;
  border-bottom: 0.5px solid var(--wx-menu-line);
}
.item:last-child .text {
  border-bottom: 0;
}
</style>
