import { describe, expect, it } from 'vitest'
import type { AiErrorKind } from '../../src/core/ai/chat'
import { aiErrorText } from '../../src/core/ai/errorText'

describe('aiErrorText', () => {
  it('每种原因都有中文说明', () => {
    const kinds: AiErrorKind[] = ['noKey', 'network', 'timeout', 'auth', 'balance', 'rateLimit', 'server', 'rejected', 'badResponse', 'truncated', 'internal', 'cancelled']
    for (const kind of kinds) expect(aiErrorText({ kind }).length, kind).toBeGreaterThan(0)
    expect(aiErrorText({ kind: 'noKey' })).toBe('还没有填 Key')
    expect(aiErrorText({ kind: 'auth' })).toBe('Key 不对')
  })

  it('对方给了说明就附在后面', () => {
    expect(aiErrorText({ kind: 'balance', message: 'Insufficient Balance' })).toBe('余额不足（Insufficient Balance）')
  })
})
