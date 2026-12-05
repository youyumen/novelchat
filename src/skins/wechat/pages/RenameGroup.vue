<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ImportError } from '../../../core/import/decode'
import { useLibraryStore } from '../../../stores/library'
import { groupAvatarSrcs } from '../avatar'
import { useBackClose } from '../back'
import Dialog from '../components/Dialog.vue'
import GroupAvatar from '../components/GroupAvatar.vue'
import Icon from '../components/Icon.vue'
import Toast from '../components/Toast.vue'

/** 修改群聊名称：导入时选好文件以后到这里，名字是随机起的，点"完成"建群并进群 */
const library = useLibraryStore()
const router = useRouter()
const name = ref(library.pending?.name ?? '')
const input = ref<HTMLInputElement | null>(null)
const loading = ref(false)
const message = ref('')
const canFinish = computed(() => name.value.trim().length > 0 && !loading.value)

onMounted(async () => {
  if (!library.pending) {
    void router.replace('/chats')
    return
  }
  await nextTick()
  input.value?.focus()
  input.value?.select()
})

function cancel(): void {
  library.cancelImport()
  void router.replace('/chats')
}
useBackClose(cancel) // 安卓返回键和点 × 一样：取消这次导入

async function finish(): Promise<void> {
  if (!canFinish.value) return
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
      <button class="close" type="button" @click="cancel"><Icon name="close" :size="24" /></button>
    </div>
    <h1 class="title">修改群聊名称</h1>
    <p class="hint">修改群聊名称后，将在群内通知其他成员。</p>
    <div class="field">
      <GroupAvatar :srcs="groupAvatarSrcs([{ isNarrator: true, colorIndex: 0 }])" :size="44" />
      <input ref="input" v-model="name" class="input" type="text" maxlength="30" @keydown.enter="finish" />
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
