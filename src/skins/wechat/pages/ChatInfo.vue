<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLibraryStore } from '../../../stores/library'
import { useAvatarSrc } from '../useAvatarSrc'
import ActionSheet from '../components/ActionSheet.vue'
import Cell from '../components/Cell.vue'
import CellGroup from '../components/CellGroup.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import Switch from '../components/Switch.vue'
import { useBookPage } from '../useBookPage'

/**
 * 聊天信息（设计文档第 7 节"群聊信息"，名字照真微信）：成员格子、照真微信列出的每一行。
 * 点成员进人物资料（你自己进个人资料）；能用的还有"查看更多群成员"（原地展开 / 收起）、"群聊名称"、"查找聊天记录"和最底下的"退出群聊"（删掉这本书）；
 * 其他行点了没反应，开关不动。
 */
const { reading, router, bookId, ready } = useBookPage()
const library = useLibraryStore()

/** 一行 5 个，收起时最多 18 个人，再加"+""−"正好 4 行 */
const MAX_SHOWN = 18
const avatars = useAvatarSrc()
const people = computed(() => [
  { key: 'me', src: avatars.me(), name: '我' },
  ...reading.members.map((c) => ({ key: c.id, src: avatars.of(c), name: c.name })),
])
const expanded = ref(false)
const shown = computed(() => (expanded.value ? people.value : people.value.slice(0, MAX_SHOWN)))
const title = computed(() => (ready.value ? `聊天信息(${people.value.length})` : ''))

const asking = ref(false)
const leaving = ref(false)
async function leave(): Promise<void> {
  if (leaving.value) return
  leaving.value = true
  await library.remove(bookId.value)
  void router.replace('/chats')
}
</script>

<template>
  <div class="page">
    <NavBar :title="title" back />
    <div v-if="ready" class="scroll">
      <div class="members">
        <div class="grid">
          <div
            v-for="p in shown"
            :key="p.key"
            class="member"
            @click="router.push(p.key === 'me' ? '/me/profile' : `/chat/${bookId}/member/${p.key}`)"
          >
            <img class="av" :src="p.src" alt="" />
            <span class="name">{{ p.name }}</span>
          </div>
          <div class="member"><span class="op"><Icon name="plus" :size="28" /></span></div>
          <div class="member"><span class="op"><Icon name="minus" :size="28" /></span></div>
        </div>
        <div v-if="people.length > MAX_SHOWN" class="more" @click="expanded = !expanded">
          <template v-if="expanded">收起</template>
          <template v-else>查看更多群成员<Icon name="chevron-right" :size="14" /></template>
        </div>
      </div>
      <CellGroup>
        <Cell title="群聊名称" :value="reading.groupName" arrow @click="router.push(`/chat/${bookId}/rename`)" />
        <Cell title="群二维码" arrow>
          <template #right><Icon class="qr" name="qrcode" :size="18" /></template>
        </Cell>
        <Cell title="群公告" arrow />
        <Cell title="群管理" arrow />
        <Cell title="备注" arrow />
      </CellGroup>
      <CellGroup>
        <Cell title="查找聊天记录" arrow @click="router.push(`/chat/${bookId}/search`)" />
      </CellGroup>
      <CellGroup>
        <Cell title="消息免打扰"><template #right><Switch /></template></Cell>
        <Cell title="置顶聊天"><template #right><Switch /></template></Cell>
        <Cell title="保存到通讯录"><template #right><Switch /></template></Cell>
      </CellGroup>
      <CellGroup>
        <Cell title="我在群里的昵称" value="我" arrow />
        <Cell title="显示群成员昵称"><template #right><Switch on /></template></Cell>
      </CellGroup>
      <CellGroup><Cell title="设置当前聊天背景" arrow /></CellGroup>
      <CellGroup><Cell title="清空聊天记录" arrow /></CellGroup>
      <CellGroup><Cell title="投诉" arrow /></CellGroup>
      <CellGroup><Cell title="退出群聊" center danger @click="asking = true" /></CellGroup>
    </div>
    <ActionSheet
      v-if="asking"
      tip="退出后不会通知群聊中其他成员，且不会再接收此群聊消息"
      :items="[{ text: '退出', danger: true }]"
      @pick="leave"
      @close="asking = false"
    />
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
.members {
  margin-bottom: 8px;
  padding: 16px 12px 4px;
  background: var(--wx-cell-bg);
}
.grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  row-gap: 12px;
}
.member {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.av,
.op {
  display: block;
  width: 52px;
  height: 52px;
  border-radius: 4px;
}
.av {
  object-fit: cover;
}
.op {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px dashed var(--wx-text-3);
  color: var(--wx-text-3);
}
.name {
  max-width: 100%;
  font-size: 12px;
  color: var(--wx-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 12px 0 8px;
  font-size: 14px;
  color: var(--wx-text-2);
}
.qr {
  color: var(--wx-text-3);
}
</style>
