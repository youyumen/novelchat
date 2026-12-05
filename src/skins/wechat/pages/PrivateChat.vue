<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { formatChatTime } from '../../../core/read/fakeTime'
import type { DmRow } from '../../../db/schema'
import { useFriendsStore } from '../../../stores/friends'
import { addedTip } from '../chatRows'
import { goBack } from '../goBack'
import DmMessage from '../components/DmMessage.vue'
import Icon from '../components/Icon.vue'
import InputBar from '../components/InputBar.vue'
import NavBar from '../components/NavBar.vue'
import TipLine from '../components/TipLine.vue'
import { TEAM_ID, TEAM_INTRO, TEAM_NAME } from '../team'

/**
 * 私聊（计划 8）：朋友和"微信团队"共用。对方在左、你在右；隔 5 分钟以上加一条时间灰字；
 * 你能发消息（存下来），对方不回。找不到朋友（删了、地址不对）就退回上一页。
 */
const route = useRoute()
const router = useRouter()
const friends = useFriendsStore()
const id = String(route.params.id ?? '')
const isTeam = id === TEAM_ID
const friend = computed(() => friends.find(id))
const title = computed(() => (isTeam ? TEAM_NAME : (friend.value?.name ?? '')))
const now = ref(Date.now())
const GAP_MS = 5 * 60_000
const loaded = ref(false)
/** 你在这个私聊里发的消息，按时间 */
const sent = shallowRef<DmRow[]>([])

type Item =
  | { key: string; type: 'time'; at: number }
  | { key: string; type: 'tip'; text: string }
  | { key: string; type: 'theirs' | 'mine'; text: string }

/** 显示的东西：对方的（说明或加朋友的灰字）在前，你发的在后；第一条前面、和上一条隔 5 分钟以上的前面加时间 */
const items = computed<Item[]>(() => {
  const out: Item[] = []
  if (!loaded.value) return out
  let last = -Infinity
  const stamp = (at: number, key: string) => {
    if (at - last > GAP_MS) out.push({ key: `t${key}`, type: 'time', at })
    last = at
  }
  if (isTeam) {
    TEAM_INTRO.forEach((text, i) => {
      stamp(friends.introAt, `i${i}`)
      out.push({ key: `i${i}`, type: 'theirs', text })
    })
  } else if (friend.value) {
    stamp(friend.value.addedAt, 'add')
    out.push({ key: 'add', type: 'tip', text: addedTip(friend.value.name) })
  }
  for (const m of sent.value) {
    stamp(m.at, `m${m.id}`)
    out.push({ key: `m${m.id}`, type: 'mine', text: m.text })
  }
  return out
})

const scrollEl = ref<HTMLElement | null>(null)
async function toBottom(): Promise<void> {
  await nextTick()
  const el = scrollEl.value
  if (el) el.scrollTop = el.scrollHeight
}

onMounted(async () => {
  await friends.refresh()
  if (!isTeam && !friend.value) {
    goBack(router)
    return
  }
  sent.value = await friends.messages(id)
  now.value = Date.now()
  loaded.value = true
  await toBottom()
})

async function send(text: string): Promise<void> {
  const row = await friends.send(id, text)
  if (!row) return
  now.value = Date.now()
  sent.value = [...sent.value, row]
  await toBottom()
}
</script>

<template>
  <div class="page">
    <NavBar :title="title" back>
      <template #right>
        <button type="button"><Icon name="more" :size="24" /></button>
      </template>
    </NavBar>
    <div ref="scrollEl" class="scroll">
      <template v-for="item in items" :key="item.key">
        <TipLine v-if="item.type === 'time'">{{ formatChatTime(item.at, now) }}</TipLine>
        <TipLine v-else-if="item.type === 'tip'">{{ item.text }}</TipLine>
        <DmMessage v-else-if="item.type === 'mine'" :text="item.text" mine />
        <DmMessage v-else :text="item.text">
          <template #avatar><span class="team"><Icon name="team-logo" :size="40" /></span></template>
        </DmMessage>
      </template>
    </div>
    <InputBar @send="send" />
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
  padding: 8px 0;
}
.team {
  flex: none;
  display: block;
  width: 40px;
  height: 40px;
  border-radius: 4px;
  overflow: hidden;
}
</style>
