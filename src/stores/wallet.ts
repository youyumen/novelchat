import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { fetchBalance, type BalanceResult } from '../core/ai/balance'
import type { AiSettings } from '../core/ai/chat'
import { activeAi, activeCard, saveCardBalance } from '../db/cards'
import { listUsage } from '../db/queries'
import type { BalanceInfo, NovelDb, UsageRow } from '../db/schema'
import { getSettings } from '../db/settings'
import { db as appDb } from '../engine/app'
import { transport } from '../platform/http'

export interface WalletDeps {
  db: NovelDb
  /** 查一次余额；测试里换成假的 */
  fetchBalance: (ai: AiSettings) => Promise<BalanceResult>
  now?: () => number
}

/**
 * 钱包（计划 7）：零钱 = AI 余额，账单 = 每次 AI 请求的用量。
 * 余额是正在用的那张卡的（计划 9）：先显示这张卡上次存的，再悄悄查一次；查不到不提示（别家的卡查不到，就是 ¥0.00）。
 */
export function makeWallet(deps: WalletDeps) {
  const now = deps.now ?? Date.now
  /** null = 从没查到过（页面显示 ¥0.00） */
  const balance = shallowRef<BalanceInfo | null>(null)
  const bill = shallowRef<UsageRow[]>([])

  /** 先拿出正在用的卡存着的余额，有卡就再查一次 */
  async function refresh(): Promise<void> {
    const s = await getSettings(deps.db)
    const card = activeCard(s)
    balance.value = card?.balance ?? null
    if (!card || card.apiKey.trim() === '') return
    const r = await deps.fetchBalance(activeAi(s))
    if (!r.ok) return
    const info: BalanceInfo = { amount: r.amount, currency: r.currency, at: now() }
    await saveCardBalance(deps.db, card.id, info)
    balance.value = info
  }

  async function loadBill(): Promise<void> {
    bill.value = await listUsage(deps.db)
  }

  return { balance, bill, refresh, loadBill }
}

export const useWalletStore = defineStore('wallet', () =>
  makeWallet({ db: appDb, fetchBalance: (ai) => fetchBalance(ai, transport) }),
)
