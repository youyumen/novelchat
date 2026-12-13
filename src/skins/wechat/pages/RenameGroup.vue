<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ImportError } from '../../../core/import/decode'
import { useLibraryStore } from '../../../stores/library'
import { useReadingStore } from '../../../stores/reading'
import { groupAvatarSrcs } from '../avatar'
import { useAvatarSrc } from '../useAvatarSrc'
import { useBackClose } from '../back'
import { goBack } from '../goBack'
import Dialog from '../components/Dialog.vue'
import GroupAvatar from '../components/GroupAvatar.vue'
import Icon from '../components/Icon.vue'
import Toast from '../components/Toast.vue'

/**
 * 修改群聊名称，两种用法：
 * - /rename：导入时选好文件以后到这里，名字是随机起的，点"完成"建群并进群；
 * - /chat/:bookId/rename：聊天信息 → 群聊名称，改已有的群（计划 8）：只能改正打开着的那本书，不是就退回去；
 *   点"完成"改掉群名，群里出现灰字，退回聊天信息。
 */
const library = useLibraryStore()
const reading = useReadingStore()
const route = useRoute()
const router = useRouter()
const avatarSrc = useAvatarSrc()
const editing = computed(() => route.params.bookId !== undefined)
const bookId = String(route.params.bookId ?? '')
const current = editing.value ? reading.groupName : ''
const name = ref(editing.value ? current : (library.pending?.name ?? ''))
const input = ref<HTMLInputElement | null>(null)
const loading = ref(false)
const message = ref('')
const canFinish = computed(() => {
  const n = name.value.trim()
  return n.length > 0 && !loading.value && !(editing.value && n === current)
})
const avatars = computed(() =>
  editing.value ? avatarSrc.group(reading.members) : groupAvatarSrcs([{ isNarrator: true, colorIndex: 0 }], avatarSrc.me()),
)

onMounted(async () => {
  if (!editing.value && !library.pending) {
    void router.replace('/chats')
    return
  }
  if (editing.value && reading.bookId !== bookId) {
    goBack(router)
    return
  }
  await nextTick()
  input.value?.focus()
  input.value?.select()
})

function cancel(): void {
  if (editing.value) {
    goBack(router)
    return
  }
  library.cancelImport()
  void router.replace('/chats')
}
useBackClose(cancel) // 安卓返回键和点 × 一样：取消这次导入

async function finish(): Promise<void> {
  if (!canFinish.value) return
  if (editing.value) {
    await reading.rename(bookId, name.value)
    goBack(router)
    return
  }
  loading.value = true
  try {
    const id = await library.finishImport(name.value)
    void router.replace('/chat/' + id)
  } catch (e) {
    loading.value = false
    message.value = e instanceof ImportError ? e.message : '导入出错了'
  }
}

function closeDialog(): void {
  library.cancelImport()
  void router.replace('/chats')
}
</script>

<template>
  <div class="page">
    <div class="top">
      <button class="close" type="button" @click="cancel"><Icon :name="editing ? 'back' : 'close'" :size="24" /></button>
    </div>
    <h1 class="title">修改群聊名称</h1>
    <p class="hint">修改群聊名称后，将在群内通知其他成员。</p>
    <div class="field">
      <GroupAvatar :srcs="avatars" :size="44" />
      <input ref="input" v-model="name" class="input" type="text" maxlength="30" @keydown.enter="finish" />
      <button v-if="name" type="button" class="clear" @click="name = ''"><Icon name="close" :size="12" /></button>
    </div>
    <div class="bottom">
      <button class="done" type="button" :disabled="!canFinish" @click="finish">完成</button>
    </div>
    <Toast v-if="loading" icon="loading" />
    <Dialog v-if="message" :message="message" @close="closeDialog" />
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--wx-cell-bg);
}
.top {
  height: 44px;
  display: flex;
  align-items: center;
  padding-left: 8px;
}
.close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-left: -8px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wx-text);
}
.title {
  margin: 32px 0 0;
  font-size: 22px;
  font-weight: 500;
  text-align: center;
}
.hint {
  margin: 12px 32px 0;
  font-size: 14px;
  color: var(--wx-text-2);
  text-align: center;
}
.field {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 40px 32px 0;
  padding: 12px 0;
  border-top: 0.5px solid var(--wx-line);
  border-bottom: 0.5px solid var(--wx-line);
}
.input {
  flex: 1;
  min-width: 0;
  height: 44px;
  padding: 0;
  border: 0;
  outline: none;
  background: none;
  font: inherit;
  font-size: 17px;
  color: var(--wx-text);
  caret-color: var(--wx-green);
}
.clear {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--wx-text-2);
  color: var(--wx-cell-bg);
}
.bottom {
  margin-top: auto;
  padding-bottom: 48px;
  display: flex;
  justify-content: center;
}
.done {
  width: 184px;
  height: 40px;
  border: 0;
  border-radius: 4px;
  background: var(--wx-green);
  color: var(--wx-on-green);
  font: inherit;
  font-size: 17px;
  font-weight: 600;
}
.done:disabled {
  opacity: 0.4;
}
</style>
