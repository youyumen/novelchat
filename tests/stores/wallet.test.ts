import { describe, expect, it } from 'vitest'
import type { BalanceResult } from '../../src/core/ai/balance'
import { DEFAULT_AI, type AiSettings } from '../../src/core/ai/chat'
import { getSettings, recordUsage, saveAiSettings, saveBalance } from '../../src/db/settings'
import { makeWallet } from '../../src/stores/wallet'
import { freshDb } from '../engine/helpers'

function setup(reply: BalanceResult = { ok: true, amount: '49.74', currency: 'CNY' }) {
  const db = freshDb()
  const asked: AiSettings[] = []
  const wallet = makeWallet({ db, fetchBalance: async (ai) => (asked.push(ai), reply), now: () => 777 })
  return { db, asked, wallet }
}

describe('wallet store（计划 7）', () => {
  it('没填 Key：不查，余额是空的', async () => {
    const { asked, wallet } = setup()
    await wallet.refresh()
    expect(asked).toEqual([])
    expect(wallet.balance.value).toBeNull()
  })

  it('填了 Key：用设置里的地址和 Key 查，查到就显示并存下来', async () => {
    const { db, asked, wallet } = setup()
    await saveAiSettings(db, { ...DEFAULT_AI, apiKey: 'sk-1' })
    await wallet.refresh()
    expect(asked).toEqual([{ ...DEFAULT_AI, apiKey: 'sk-1' }])
    expect(wallet.balance.value).toEqual({ amount: '49.74', currency: 'CNY', at: 777 })
    expect((await getSettings(db)).balance).toEqual({ amount: '49.74', currency: 'CNY', at: 777 })
  })

  it('查不到（断网）：接着显示上次存的，不改存的', async () => {
    const { db, wallet } = setup({ ok: false, error: { kind: 'network' } })
    await saveAiSettings(db, { ...DEFAULT_AI, apiKey: 'sk-1' })
    await saveBalance(db, { amount: '50.09', currency: 'CNY', at: 1 })
    await wallet.refresh()
    expect(wallet.balance.value).toEqual({ amount: '50.09', currency: 'CNY', at: 1 })
    expect((await getSettings(db)).balance).toEqual({ amount: '50.09', currency: 'CNY', at: 1 })
  })

  it('账单：读出所有用量，新的在前', async () => {
    const { db, wallet } = setup()
    const base = { bookId: 'b', chapterId: 'c', groupName: '群', model: 'm', hit: 0, miss: 0, output: 0 }
    await recordUsage(db, { ...base, at: 1, total: 5 })
    await recordUsage(db, { ...base, at: 2, total: 7 })
    await wallet.loadBill()
    expect(wallet.bill.value.map((r) => r.total)).toEqual([7, 5])
  })
})
