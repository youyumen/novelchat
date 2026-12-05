<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useFriendsStore } from '../../../stores/friends'
import { goBack } from '../goBack'
import Cell from '../components/Cell.vue'
import CellGroup from '../components/CellGroup.vue'
import DeleteContactSheet from '../components/DeleteContactSheet.vue'
import NavBar from '../components/NavBar.vue'
import Switch from '../components/Switch.vue'

/** 朋友设置（计划 8）：照真微信列出每一行，只有最底下的"删除"能用。找不到朋友就退回上一页 */
const route = useRoute()
const router = useRouter()
const friends = useFriendsStore()
const id = String(route.params.id ?? '')
const friend = computed(() => friends.find(id))
const asking = ref(false)

onMounted(async () => {
  await friends.refresh()
  if (!friend.value) goBack(router)
})

/** 删掉朋友和私聊，退回打开朋友资料之前的那一页（一般是通讯录）；没有上一页就去通讯录 */
async function remove(): Promise<void> {
  asking.value = false
  await friends.remove(id)
  if (history.state?.back) router.go(-2)
  else void router.replace('/contacts')
}
</script>

<template>
  <div class="page">
    <NavBar title="朋友设置" back />
    <CellGroup>
      <Cell title="设置朋友资料" arrow />
      <Cell title="朋友权限" arrow />
    </CellGroup>
    <CellGroup>
      <Cell title="把他推荐给朋友" arrow />
      <Cell title="添加到桌面" arrow />
    </CellGroup>
    <CellGroup>
      <Cell title="设为星标朋友"><template #right><Switch /></template></Cell>
    </CellGroup>
    <CellGroup>
      <Cell title="加入黑名单"><template #right><Switch /></template></Cell>
      <Cell title="投诉" arrow />
    </CellGroup>
    <CellGroup>
      <Cell title="删除" center danger @click="asking = true" />
    </CellGroup>
    <DeleteContactSheet v-if="asking" :name="friend?.name ?? ''" @confirm="remove" @close="asking = false" />
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
}
</style>
