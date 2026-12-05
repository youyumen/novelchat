import { onBeforeUnmount, onMounted } from 'vue'

/**
 * 安卓返回键（需求 PLAT-05、计划 5 第 7 条）：
 * 有弹出的东西先关它；正在加载什么都不做；在四个标签页回到桌面；别的页面退回上一页，没有上一页回聊天列表。
 */
export type BackAction = 'none' | 'close' | 'minimize' | 'back' | 'home'

/** 底部四个标签页：在这里按返回回到桌面 */
export const TAB_PATHS: readonly string[] = ['/chats', '/contacts', '/discover', '/me']

export function backAction(s: { path: string; overlay: 'none' | 'close' | 'block'; hasHistory: boolean }): BackAction {
  if (s.overlay === 'block') return 'none'
  if (s.overlay === 'close') return 'close'
  if (TAB_PATHS.includes(s.path)) return 'minimize'
  return s.hasHistory ? 'back' : 'home'
}

interface Entry {
  close: () => void
  active: () => boolean
  block: boolean
}
/** 登记着的弹出层，后登记的在上面 */
const entries: Entry[] = []

/**
 * 登记一个"按返回先关我"的东西（close），或者"正在加载、挡住返回"的东西（block）。
 * active 返回 false 时当它不在（比如一直挂着、只是没打开的菜单）。返回取消登记的函数。
 */
export function registerBack(entry: { close?: () => void; active?: () => boolean; block?: boolean }): () => void {
  const e: Entry = { close: entry.close ?? (() => {}), active: entry.active ?? (() => true), block: entry.block ?? false }
  entries.push(e)
  return () => {
    const i = entries.indexOf(e)
    if (i >= 0) entries.splice(i, 1)
  }
}

/** 组件里用：挂上时登记"按返回先关我"，卸下时取消 */
export function useBackClose(close: () => void, active?: () => boolean): void {
  let off: (() => void) | undefined
  onMounted(() => (off = registerBack({ close, active })))
  onBeforeUnmount(() => off?.())
}

/** 组件里用：挂着（而且 active）的时候按返回什么都不做 */
export function useBackBlock(active?: () => boolean): void {
  let off: (() => void) | undefined
  onMounted(() => (off = registerBack({ block: true, active })))
  onBeforeUnmount(() => off?.())
}

export interface BackDeps {
  path: string
  hasHistory: boolean
  back: () => void
  home: () => void
  minimize: () => void
}

/** 按一次返回键 */
export function handleBack(deps: BackDeps): BackAction {
  const open = entries.filter((e) => e.active())
  const top = open.at(-1)
  const overlay = open.some((e) => e.block) ? 'block' : top ? 'close' : 'none'
  const action = backAction({ path: deps.path, overlay, hasHistory: deps.hasHistory })
  if (action === 'close') top!.close()
  else if (action === 'minimize') deps.minimize()
  else if (action === 'back') deps.back()
  else if (action === 'home') deps.home()
  return action
}
