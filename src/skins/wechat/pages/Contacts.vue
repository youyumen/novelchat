<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { groupByInitial } from '../../../core/contacts'
import { useFriendsStore } from '../../../stores/friends'
import { characterAvatar } from '../avatar'
import Cell from '../components/Cell.vue'
import CellGroup from '../components/CellGroup.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'

/**
 * 通讯录：顶上那几行照真微信（点了没反应）；下面按首字母分组列出你加的朋友（计划 8），
 * 右边字母索引条，最底下"N个朋友"。
 */
const router = useRouter()
const friends = useFriendsStore()
onMounted(() => void friends.refresh())

const ROWS = [
  { title: '新的朋友', icon: 'new-friend', color: 'var(--wx-orange)' },
  { title: '仅聊天的朋友', icon: 'chat-only', color: 'var(--wx-orange)' },
  { title: '群聊', icon: 'group-chat', color: 'var(--wx-green)' },
  { title: '标签', icon: 'tag', color: 'var(--wx-blue)' },
  { title: '公众号', icon: 'official', color: 'var(--wx-blue)' },
  { title: '服务号', icon: 'service-account', color: 'var(--wx-red)' },
]
const INDEX = ['↑', '☆', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#']

const groups = computed(() => groupByInitial(friends.list))

const scrollEl = ref<HTMLElement | null>(null)
function jump(letter: string): void {
  const el = scrollEl.value
  if (!el) return
  if (letter === '↑' || letter === '☆') {
    el.scrollTo({ top: 0 })
    return
  }
  const order = INDEX.indexOf(letter)
  const target = groups.value.find(([g]) => INDEX.indexOf(g) >= order)?.[0]
  const head = target ? el.querySelector<HTMLElement>(`[data-letter="${target}"]`) : null
  if (head) el.scrollTo({ top: head.offsetTop })
}
</script>

<template>
  <div class="page">
    <NavBar title="通讯录">
      <template #right>
        <button type="button"><Icon name="search" :size="24" /></button>
        <button type="button" @click="router.push('/add-friend')"><Icon name="add-friend" :size="24" /></button>
      </template>
    </NavBar>
    <div class="wrap">
      <div ref="scrollEl" class="scroll">
        <CellGroup>
          <Cell v-for="r in ROWS" :key="r.title" class="compact" :title="r.title">
            <template #icon>
              <span class="sq" :style="{ background: r.color }"><Icon :name="r.icon" :size="22" /></span>
            </template>
          </Cell>
        </CellGroup>
        <template v-for="[letter, list] in groups" :key="letter">
          <div class="letter" :data-letter="letter">{{ letter }}</div>
          <div class="friends">
            <div v-for="f in list" :key="f.id" class="friend" @click="router.push(`/contact/${f.id}`)">
              <img class="av" :src="characterAvatar({ isNarrator: false, colorIndex: f.avatar })" alt="" />
              <div class="name">{{ f.name }}</div>
            </div>
          </div>
        </template>
        <div v-if="friends.list.length > 0" class="count">{{ friends.list.length }}个朋友</div>
      </div>
      <div v-if="friends.list.length > 0" class="index">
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
.wrap {
  flex: 1;
  min-height: 0;
  position: relative;
}
.scroll {
  position: relative;
  height: 100%;
  overflow-y: auto;
}
.compact {
  height: 50px;
}
.sq {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 4px;
  color: var(--wx-on-green);
}
.letter {
  height: 28px;
  padding-left: 16px;
  line-height: 28px;
  font-size: 13px;
  color: var(--wx-text-2);
}
.friends {
  background: var(--wx-cell-bg);
}
.friend {
  display: flex;
  align-items: center;
  height: 50px;
  padding-left: 16px;
}
.av {
  flex: none;
  width: 36px;
  height: 36px;
  margin-right: 16px;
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
.friend:last-child .name {
  border-bottom: 0;
}
.count {
  padding: 16px 0 24px;
  background: var(--wx-cell-bg);
  text-align: center;
  font-size: 16px;
  color: var(--wx-text-3);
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
