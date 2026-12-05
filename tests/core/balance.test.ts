import { describe, expect, it } from 'vitest'
import { balanceUrl, fetchBalance, readBalance } from '../../src/core/ai/balance'
import { TransportError, type Transport } from '../../src/core/ai/chat'

const ai = { baseUrl: 'https://api.deepseek.com/', apiKey: ' sk-test ', model: 'deepseek-flash' }
const body = (infos: { currency: string; total_balance: string }[]) => JSON.stringify({ is_available: true, balance_infos: infos })

describe('balanceUrl', () => {
  it('去掉末尾的斜杠，接上 /user/balance', () => {
    expect(balanceUrl(' https://api.deepseek.com/ ')).toBe('https://api.deepseek.com/user/balance')
  })
})

describe('fetchBalance（查 DeepSeek 余额）', () => {
  it('发 GET，不带正文，带上 Key；取人民币那一条', async () => {
    const sent: Parameters<Transport>[] = []
    const transport: Transport = async (...args) => {
      sent.push(args)
      return { status: 200, text: body([{ currency: 'CNY', total_balance: '49.74' }]) }
    }
    expect(await fetchBalance(ai, transport)).toEqual({ ok: true, amount: '49.74', currency: 'CNY' })
    const [url, init] = sent[0]!
    expect(url).toBe('https://api.deepseek.com/user/balance')
    expect(init.method).toBe('GET')
    expect(init.body).toBeUndefined()
    expect(init.headers.Authorization).toBe('Bearer sk-test')
  })

  it('没填 Key 不发请求', async () => {
    let called = false
    const transport: Transport = async () => {
      called = true
      return { status: 200, text: '' }
    }
    expect(await fetchBalance({ ...ai, apiKey: ' ' }, transport)).toEqual({ ok: false, error: { kind: 'noKey' } })
    expect(called).toBe(false)
  })

  it('连不上、超时', async () => {
    const fail = (kind: 'network' | 'timeout'): Transport => async () => {
      throw new TransportError(kind, 'x')
    }
    expect(await fetchBalance(ai, fail('network'))).toEqual({ ok: false, error: { kind: 'network', message: 'x' } })
    expect(await fetchBalance(ai, fail('timeout'))).toEqual({ ok: false, error: { kind: 'timeout', message: 'x' } })
  })
})

describe('readBalance', () => {
  it('有人民币就用人民币，不管排第几；没有就用第一条', () => {
    const both = body([
      { currency: 'USD', total_balance: '1.00' },
      { currency: 'CNY', total_balance: '7.10' },
    ])
    expect(readBalance({ status: 200, text: both })).toEqual({ ok: true, amount: '7.10', currency: 'CNY' })
    expect(readBalance({ status: 200, text: body([{ currency: 'USD', total_balance: '2.50' }]) })).toEqual({ ok: true, amount: '2.50', currency: 'USD' })
  })

  it('Key 不对、别家接口没有这个地址、返回的不对', () => {
    expect(readBalance({ status: 401, text: '' })).toMatchObject({ ok: false, error: { kind: 'auth' } })
    expect(readBalance({ status: 404, text: 'Not Found' })).toMatchObject({ ok: false, error: { kind: 'rejected' } })
    expect(readBalance({ status: 200, text: '<html>' })).toMatchObject({ ok: false, error: { kind: 'badResponse' } })
    expect(readBalance({ status: 200, text: body([]) })).toMatchObject({ ok: false, error: { kind: 'badResponse' } })
  })
})
