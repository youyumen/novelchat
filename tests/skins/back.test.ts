import { afterEach, describe, expect, it, vi } from 'vitest'
import { backAction, handleBack, registerBack } from '../../src/skins/wechat/back'

describe('backAction：安卓返回键该做什么', () => {
  it('有弹出的东西先关它；正在加载什么都不做', () => {
    expect(backAction({ path: '/chat/1', overlay: 'close', hasHistory: true })).toBe('close')
    expect(backAction({ path: '/chats', overlay: 'close', hasHistory: false })).toBe('close')
    expect(backAction({ path: '/rename', overlay: 'block', hasHistory: true })).toBe('none')
  })

  it('在四个标签页回到桌面', () => {
    for (const path of ['/chats', '/contacts', '/discover', '/me']) {
      expect(backAction({ path, overlay: 'none', hasHistory: true })).toBe('minimize')
    }
  })

  it('别的页面有上一页就退回去，没有就回聊天列表', () => {
    expect(backAction({ path: '/chat/1/info', overlay: 'none', hasHistory: true })).toBe('back')
    expect(backAction({ path: '/settings', overlay: 'none', hasHistory: false })).toBe('home')
  })
})

describe('handleBack：按登记的弹出层和页面做', () => {
  const offs: (() => void)[] = []
  const register = (...args: Parameters<typeof registerBack>) => offs.push(registerBack(...args))
  afterEach(() => offs.splice(0).forEach((off) => off()))
  const deps = (path: string, hasHistory = true) => ({ path, hasHistory, back: vi.fn(), home: vi.fn(), minimize: vi.fn() })

  it('关最上面那个还开着的；关掉以后再按就退页面', () => {
    const lower = vi.fn()
    const upper = vi.fn()
    let upperOpen = true
    register({ close: lower })
    register({ close: upper, active: () => upperOpen })
    const d = deps('/chat/1')
    expect(handleBack(d)).toBe('close')
    expect(upper).toHaveBeenCalledOnce()
    expect(lower).not.toHaveBeenCalled()

    upperOpen = false
    expect(handleBack(d)).toBe('close')
    expect(lower).toHaveBeenCalledOnce()

    offs.splice(0).forEach((off) => off())
    expect(handleBack(d)).toBe('back')
    expect(d.back).toHaveBeenCalledOnce()
  })

  it('有正在加载的挡着：什么都不做', () => {
    const close = vi.fn()
    register({ close })
    register({ block: true })
    const d = deps('/rename')
    expect(handleBack(d)).toBe('none')
    expect(close).not.toHaveBeenCalled()
    expect(d.back).not.toHaveBeenCalled()
  })

  it('标签页回到桌面，没有上一页回聊天列表', () => {
    const tab = deps('/me')
    handleBack(tab)
    expect(tab.minimize).toHaveBeenCalledOnce()
    const fresh = deps('/settings/general', false)
    handleBack(fresh)
    expect(fresh.home).toHaveBeenCalledOnce()
  })
})
