import { shallowRef } from 'vue'

/** 从相册选好、等着裁剪的图：给谁换（人物 id 或你自己）、在哪本书（你自己是 ''）、图片的地址 */
export interface PendingAvatar {
  id: string
  bookId: string
  src: string
}

/** "头像"页选好图放这里，裁剪页拿去用；裁完或取消就清掉 */
export const pendingAvatar = shallowRef<PendingAvatar | null>(null)

/** 清掉等着裁剪的图（地址还回去） */
export function clearPendingAvatar(): void {
  if (pendingAvatar.value) URL.revokeObjectURL(pendingAvatar.value.src)
  pendingAvatar.value = null
}
