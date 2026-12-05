import type { Router } from 'vue-router'

/** 有上一页就退回去，没有（刷新过、直接打开的链接）就回聊天列表 */
export function goBack(router: Router): void {
  if (history.state?.back) router.back()
  else void router.replace('/chats')
}
