import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useReadingStore } from '../../stores/reading'

/**
 * 群里往下点进去的页面（聊天信息、查找聊天记录、文件、章节列表）共用：按地址里的 bookId 打开这本书
 * （同一本书什么都不做）；打开以后还不是这本书（书没了）就回聊天列表。ready 之前页面什么都不显示。
 */
export function useBookPage() {
  const reading = useReadingStore()
  const route = useRoute()
  const router = useRouter()
  const bookId = computed(() => String(route.params.bookId ?? ''))
  const ready = computed(() => reading.bookId === bookId.value)
  watch(
    bookId,
    async (id) => {
      if (!id) return
      await reading.open(id)
      if (reading.bookId !== id) void router.replace('/chats')
    },
    { immediate: true },
  )
  return { reading, router, bookId, ready }
}
