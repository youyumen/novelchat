<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { pickImageFile } from '../../../platform/pickFile'
import { MY_AVATAR_ID, useAvatarsStore } from '../../../stores/avatars'
import { characterAvatar, MY_AVATAR } from '../avatar'
import { pendingAvatar } from '../avatarPick'
import { goBack } from '../goBack'
import ActionSheet from '../components/ActionSheet.vue'
import Icon from '../components/Icon.vue'
import { useAvatarSrc } from '../useAvatarSrc'
import { useBookPage } from '../useBookPage'

/**
 * 头像大图（换头像）：照真安卓微信"个人资料 → 点头像里的图片"那一页：黑底，标题"头像"，右上角 ···。
 * ··· 弹出"从手机相册选择 / 查看上一张头像 / 保存到手机 / 取消"（和微信一字不差；保存到手机没反应）。
 * 人物和小助手（/chat/:bookId/member/:charId/avatar）、你自己（/me/avatar）共用。
 * 地址带 ?prev=1 是"上一张头像"页：底下"使用此头像"，点了换成这张、回到"头像"页。
 */
const route = useRoute()
const { reading, router, bookId, ready } = useBookPage()
const store = useAvatarsStore()
const avatars = useAvatarSrc()
const charId = computed(() => (route.params.charId === undefined ? null : String(route.params.charId)))
const id = computed(() => charId.value ?? MY_AVATAR_ID)
const person = computed(() => (charId.value && ready.value ? reading.character(charId.value) : undefined))
const isPrev = computed(() => route.query.prev === '1')

/** 程序画的默认头像 */
const drawn = computed(() => (charId.value === null ? MY_AVATAR : person.value ? characterAvatar(person.value) : ''))
const src = computed(() => {
  if (charId.value !== null && !person.value) return ''
  if (!isPrev.value) return charId.value === null ? avatars.me() : avatars.of(person.value!)
  const prev = store.prev(id.value)
  return prev === undefined ? '' : (prev ?? drawn.value)
})

const sheet = ref(false)

async function pick(i: number): Promise<void> {
  sheet.value = false
  if (i === 0) {
    const file = await pickImageFile()
    if (!file || !file.type.startsWith('image/')) return
    pendingAvatar.value = { id: id.value, bookId: charId.value === null ? '' : bookId.value, src: URL.createObjectURL(file) }
    void router.push('/avatar/crop')
  }
  if (i === 1 && store.prev(id.value) !== undefined) void router.push({ path: route.path, query: { prev: '1' } })
}

async function usePrev(): Promise<void> {
  await store.usePrev(id.value)
  goBack(router)
}
</script>

<template>
  <div class="page">
    <header class="nav">
      <button class="btn" type="button" @click="goBack(router)"><Icon name="back" :size="24" /></button>
      <div class="title">{{ isPrev ? '上一张头像' : '头像' }}</div>
      <button class="btn more" type="button" @click="sheet = true"><Icon name="more" :size="24" /></button>
    </header>
    <div class="body">
      <img v-if="src" class="big" :src="src" alt="" />
    </div>
    <div v-if="isPrev && src" class="use" @click="usePrev">使用此头像</div>
    <ActionSheet
      v-if="sheet"
      :items="[{ text: '从手机相册选择' }, { text: '查看上一张头像' }, { text: '保存到手机' }]"
      @pick="pick"
      @close="sheet = false"
    />
  </div>
</template>

<style scoped>
.page {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #000;
  color: #fff;
}
.nav {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 44px;
  padding: 0 6px 0 0;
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
  color: rgb(255 255 255 / 85%);
}
.title {
  font-size: 16px;
  color: rgb(255 255 255 / 85%);
}
.body {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
}
.big {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
}
.use {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(28px + env(safe-area-inset-bottom));
  padding: 8px 0;
  font-size: 14px;
  text-align: center;
}
</style>
