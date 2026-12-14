<script setup lang="ts">
import { computed, ref } from 'vue'
import { groupByInitial } from '../../../core/contacts'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { useAvatarSrc } from '../useAvatarSrc'
import { useBookPage } from '../useBookPage'

/**
 * 按群成员查找（查找聊天记录 → 群成员，2026-12-14，照安卓微信 2026-05 的截图）：搜索框、群成员一行一个（你自己也在，叫"我"），
 * 按拼音排，右边 A–Z 索引；点一个人看他在群里显示着的全部消息
 */
const { reading, router, bookId, ready } = useBookPage()
const avatars = useAvatarSrc()
const INDEX = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#']

const filter = ref('')
const groups = computed(() => {
  const all = [{ id: 'me', name: '我', avatar: avatars.me() }, ...reading.members.map((c) => ({ id: c.id, name: c.name, avatar: avatars.of(c) }))]
  const word = filter.value.trim().toLowerCase()
  return groupByInitial(word ? all.filter((m) => m.name.toLowerCase().includes(word)) : all)
})

const scrollEl = ref<HTMLElement | null>(null)
function jump(letter: string): void {
  const order = INDEX.indexOf(letter)
  const target = groups.value.find(([g]) => INDEX.indexOf(g) >= order)?.[0]
  const row = target ? scrollEl.value?.querySelector<HTMLElement>(`[data-letter="${target}"]`) : null
  if (row && scrollEl.value) scrollEl.value.scrollTo({ top: row.offsetTop })
}
</script>

<template>
  <div class="page">
    <NavBar title="按群成员查找" back />
    <div class="search">
      <label class="box">
        <Icon name="search" :size="18" />
        <input v-model="filter" class="input" placeholder="搜索" />
      </label>
    </div>
    <div v-if="ready" class="wrap">
      <div ref="scrollEl" class="scroll">
        <template v-for="[letter, list] in groups" :key="letter">
          <div
            v-for="(m, i) in list"
            :key="m.id"
            class="member"
            :data-letter="i === 0 ? letter : undefined"
            @click="router.push(`/chat/${bookId}/search/members/${m.id}`)"
          >
            <img class="av" :src="m.avatar" alt="" />
            <div class="name">{{ m.name }}</div>
          </div>
        </template>
      </div>
      <div class="index">
        <span v-for="l in INDEX" :key="l" @click="jump(l)">{{ l }}</span>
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
.search {
  flex: none;
  padding: 4px 12px 8px;
}
.box {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--wx-cell-bg);
  color: var(--wx-text-3);
}
.input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 16px;
  color: var(--wx-text);
  caret-color: var(--wx-green);
}
.input::placeholder {
  color: var(--wx-text-3);
}
.wrap {
  flex: 1;
  min-height: 0;
  position: relative;
}
.scroll {
  position: relative;
  height: 100%;
  overflow-y: auto;
  background: var(--wx-cell-bg);
}
.member {
  display: flex;
  align-items: center;
  height: 56px;
  padding-left: 16px;
}
.av {
  flex: none;
  width: 40px;
  height: 40px;
  margin-right: 12px;
  border-radius: 4px;
  object-fit: cover;
}
.name {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  border-bottom: 0.5px solid var(--wx-line);
  font-size: 17px;
}
.index {
  position: absolute;
  top: 50%;
  right: 2px;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 20px;
  font-size: 11px;
  line-height: 16px;
  color: var(--wx-text-2);
}
</style>
