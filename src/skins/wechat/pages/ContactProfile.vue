<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { randomWxid } from '../../../core/contacts'
import { useFriendsStore } from '../../../stores/friends'
import { characterAvatar, SCENE_COUNT } from '../avatar'
import { goBack } from '../goBack'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'

/**
 * 资料页（计划 8）：/contact/new?name=… 是搜出来的陌生人，底下"添加到通讯录"；
 * /contact/:id 是加过的朋友，底下"发消息""音视频通话"，右上角 ··· 进朋友设置。
 * 找不到朋友（删了、地址不对）、陌生人没有名字：退回上一页。
 */
const route = useRoute()
const router = useRouter()
const friends = useFriendsStore()
const id = computed(() => String(route.params.id ?? ''))
const isNew = computed(() => id.value === 'new')
const friend = computed(() => (isNew.value ? undefined : friends.find(id.value)))
/** 陌生人：进这一页时随机好头像和微信号，加上以后就是这两个 */
const stranger = { name: String(route.query.name ?? '').trim(), avatar: Math.floor(Math.random() * SCENE_COUNT), wxid: randomWxid() }
const loaded = ref(false)
const name = computed(() => friend.value?.name ?? stranger.name)
const avatar = computed(() => characterAvatar({ isNarrator: false, colorIndex: friend.value?.avatar ?? stranger.avatar }))

onMounted(async () => {
  await friends.refresh()
  if (isNew.value ? stranger.name === '' : !friend.value) {
    goBack(router)
    return
  }
  loaded.value = true
})

/** 添加到通讯录：马上加上，地址换成这个朋友的（返回键不会回到陌生人那一页） */
async function add(): Promise<void> {
  const added = await friends.add({ name: stranger.name, wxid: stranger.wxid, avatar: stranger.avatar })
  void router.replace(`/contact/${added.id}`)
}

function more(): void {
  if (friend.value) void router.push(`/contact/${friend.value.id}/settings`)
}
</script>

<template>
  <div class="page">
    <NavBar class="nav-white" back>
      <template #right>
        <button type="button" @click="more"><Icon name="more" :size="24" /></button>
      </template>
    </NavBar>
    <div v-if="loaded" class="head">
      <img class="av" :src="avatar" alt="" />
      <div class="info">
        <div class="name">{{ name }}</div>
        <div v-if="friend" class="line">微信号：{{ friend.wxid }}</div>
      </div>
    </div>
    <template v-if="!loaded" />
    <template v-else-if="friend">
      <div class="group">
        <div class="row"><span class="title">朋友资料</span><Icon class="arrow" name="chevron-right" :size="16" /></div>
        <div class="row"><span class="title">朋友权限</span><Icon class="arrow" name="chevron-right" :size="16" /></div>
      </div>
      <div class="group">
        <div class="row"><span class="title">朋友圈</span><Icon class="arrow" name="chevron-right" :size="16" /></div>
      </div>
      <div class="group">
        <button type="button" class="action" @click="router.push(`/dm/${friend.id}`)">
          <Icon name="msg-bubble" :size="20" />发消息
        </button>
        <button type="button" class="action"><Icon name="av-call" :size="20" />音视频通话</button>
      </div>
    </template>
    <template v-else>
      <div class="group">
        <div class="row flat"><span class="title">朋友资料</span><Icon class="arrow" name="chevron-right" :size="16" /></div>
        <div class="info-line"><span class="label">来源</span><span class="value">来自账号搜索</span></div>
      </div>
      <div class="group">
        <button type="button" class="action" @click="add">添加到通讯录</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.nav-white {
  background: var(--wx-cell-bg);
}
.head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 24px 32px;
  background: var(--wx-cell-bg);
}
.av {
  flex: none;
  width: 64px;
  height: 64px;
  border-radius: 6px;
  object-fit: cover;
}
.info {
  min-width: 0;
}
.name {
  font-size: 20px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.line {
  margin-top: 6px;
  font-size: 14px;
  color: var(--wx-text-2);
}
.group {
  margin-top: 8px;
  background: var(--wx-cell-bg);
}
.head + .group {
  margin-top: 0;
  border-top: 0.5px solid var(--wx-line);
}
.row {
  display: flex;
  align-items: center;
  height: 56px;
  margin-left: 24px;
  padding-right: 16px;
  border-bottom: 0.5px solid var(--wx-line);
  font-size: 17px;
}
.row:last-child,
.row.flat {
  border-bottom: 0;
}
.title {
  flex: 1;
  font-size: 16px;
  font-weight: 600;
}
.info-line {
  display: flex;
  margin: -8px 0 0 24px;
  padding: 0 16px 14px 0;
  font-size: 15px;
}
.label {
  width: 64px;
  color: var(--wx-text-2);
}
.value {
  flex: 1;
  color: var(--wx-text-2);
}
.arrow {
  color: var(--wx-text-3);
}
.action {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  height: 56px;
  padding: 0;
  border: 0;
  border-bottom: 0.5px solid var(--wx-line);
  background: none;
  font: inherit;
  font-size: 17px;
  font-weight: 500;
  color: var(--wx-link);
}
.action:last-child {
  border-bottom: 0;
}
</style>
