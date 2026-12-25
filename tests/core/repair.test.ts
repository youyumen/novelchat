import { describe, expect, it } from 'vitest'
import type { AiMessage, AiResult } from '../../src/core/ai/protocol'
import { repairResult } from '../../src/core/ai/repair'
import { validateResult } from '../../src/core/ai/validate'
import { splitUnits } from '../../src/core/parse/units'

const say = (u: number, s = '陈默'): AiMessage => ({ u: [u], k: 'd', s })
const narrate = (...u: number[]): AiMessage => ({ u, k: 'n' })
const KNOWN = ['陈默', '林晚']

/** 修完一定要能通过检查 */
function repair(text: string, messages: AiMessage[], characters: AiResult['characters'] = []) {
  const units = splitUnits(text)
  const r = repairResult(units, { characters, messages }, KNOWN)
  if (r === null) throw new Error('修不了')
  expect(validateResult(units, r.result, KNOWN)).toEqual({ ok: true })
  return { messages: r.result.messages, characters: r.result.characters, fixed: r.fixed }
}

describe('repairResult：漏掉的句子', () => {
  it('漏掉的叙述块按原文补成旁白，放回原来的位置', () => {
    const r = repair('“走吧。”\n第二天。\n“好。”', [say(1), say(3, '林晚')])
    expect(r.fixed).toEqual([2])
    expect(r.messages).toEqual([say(1), narrate(2), say(3, '林晚')])
  })

  it('漏在最前面、最后面的也补；挨着的几块各补一条', () => {
    const r = repair('天黑了。\n“走吧。”\n他们走了。\n路很长。', [say(2)])
    expect(r.fixed).toEqual([1, 3, 4])
    expect(r.messages).toEqual([narrate(1), say(2), narrate(3), narrate(4)])
  })

  it('超过 15 字的大段叙述也补回来', () => {
    const r = repair('“走吧。”\n屋里很安静，只听得见窗外的风声和远处偶尔传来的狗叫。', [say(1)])
    expect(r.messages).toEqual([say(1), narrate(2)])
  })

  it('能删的提示语、只有标点的小块不补', () => {
    const messages = [say(1), say(5, '林晚')]
    const r = repair('“走吧。”他说。\n＊＊＊\n所以我开口：\n“好。”', messages)
    expect(r.fixed).toEqual([])
    expect(r.messages).toEqual(messages)
  })

  it('漏掉的对白：整段就是一句话的，补成不知道谁说的；夹在叙述里的按原文当旁白', () => {
    expect(repair('“走吧。”\n“好。”', [say(1)])).toMatchObject({ messages: [say(1), { u: [2], k: 'd' }], fixed: [2] })
    expect(repair('“走吧。”\n他说这叫“正义”。', [say(1), narrate(2)]).messages).toEqual([say(1), narrate(2), narrate(3)])
  })

  it('夹在一条消息用到的小块中间的，放进那条消息', () => {
    const r = repair('甲走了。\n乙来了。\n丙笑了。', [narrate(1, 3)])
    expect(r.messages).toEqual([narrate(1, 2, 3)])
  })

  it('夹在对白中间的长叙述放不进气泡：这几块按原文当旁白，别的照用', () => {
    const text = '“走吧，”他一边收拾桌上的东西一边头也不回地对着门口的人说，“天黑了。”\n“好。”'
    const r = repair(text, [{ u: [1, 3], k: 'd', s: '陈默' }, say(4, '林晚')])
    expect(r.messages).toEqual([narrate(1, 2, 3), say(4, '林晚')])
    expect(r.fixed).toEqual([1, 2, 3])
  })
})

describe('repairResult：文字不对', () => {
  it('文字写对了、编号漏写了：补上编号，还是他的（真实试跑里最常见的一种）', () => {
    const t = '当她猜想「不会吧？」的下一瞬间……'
    const r = repair('林晚停下了。\n当她猜想「不会吧？」的下一瞬间……', [narrate(1), { u: [2, 3], k: 'm', s: '林晚', t }])
    expect(r).toMatchObject({ messages: [narrate(1), { u: [2, 3, 4], k: 'm', s: '林晚', t }], fixed: [] })
  })

  it('括号消息删多了：用原文，还是他的', () => {
    const text = '发现我到这种时候还找着各种借口不愿意出门，林晚露出诧异的表情。'
    const r = repair(text, [{ u: [1], k: 'm', s: '林晚', t: '露出诧异的表情' }])
    expect(r).toMatchObject({ messages: [{ u: [1], k: 'm', s: '林晚' }], fixed: [] })
    expect(r.messages[0]).not.toHaveProperty('t')
  })

  it('引号里的话被改了：用原文，说话人不变', () => {
    expect(repair('“走吧。”', [{ ...say(1), t: '走啊。' }]).messages).toEqual([say(1)])
  })

  it('同一句写进了两条：留前面那条，后面那条去掉这句，不剩别的就不要', () => {
    const his = (...u: number[]): AiMessage => ({ u, k: 'm', s: '陈默' })
    const r = repair('他笑了笑。他站起身来。\n他推开门。', [his(1), his(1, 2), his(2)])
    expect(r).toMatchObject({ messages: [his(1), his(2)], fixed: [] })
    expect(r.messages).toHaveLength(2)
  })

  it('对白把引号外的长叙述删了：原文放不进气泡，这几块当旁白', () => {
    const r = repair('虽然会取笑我不知世事，却还是会一边抱怨“真没办法”边伸出援手。\n“好。”', [
      { u: [1, 2, 3], k: 'd', s: '陈默', t: '真没办法' },
      say(4, '林晚'),
    ])
    expect(r).toMatchObject({ messages: [narrate(1, 2, 3), say(4, '林晚')], fixed: [1, 2, 3] })
  })

  it('一块拆给两条、后一条忘了写文字：补上剩下的；没有剩下的不要这条', () => {
    const text = '林晚犹豫了两秒，把手抽出来。掌心里攥着一把钥匙。\n林晚笑了。'
    const r = repair(text, [{ u: [1], k: 'm', s: '林晚', t: '犹豫了两秒，把手抽出来' }, narrate(1), { u: [2], k: 'm', s: '林晚', t: '笑了' }, narrate(2)])
    expect(r).toMatchObject({
      messages: [
        { u: [1], k: 'm', s: '林晚', t: '犹豫了两秒，把手抽出来' },
        { u: [1], k: 'n', t: '掌心里攥着一把钥匙。' },
        { u: [2], k: 'm', s: '林晚', t: '笑了' },
      ],
      fixed: [],
    })
    expect(r.messages).toHaveLength(3)
  })

  it('一块拆给两条、有一条乱写：这一块按原文当旁白，只留一条', () => {
    const r = repair('林晚推开门。屋里很暗。\n“谁？”', [
      { u: [1], k: 'm', s: '林晚', t: '推开门' },
      { u: [1], k: 'n', t: '屋里非常暗。' },
      say(2),
    ])
    expect(r.messages).toEqual([narrate(1), say(2)])
  })
})

describe('repairResult：编号、顺序、说话人', () => {
  it('编号不存在的那条不要；重复、反着写的编号排好', () => {
    const r = repair('甲走了。\n乙来了。\n“好。”', [{ u: [2, 1, 1], k: 'n' }, say(3), narrate(99)])
    expect(r).toMatchObject({ messages: [narrate(1, 2), say(3)], fixed: [] })
  })

  it('一条放错了位置：别的都留着', () => {
    const r = repair('“一。”\n“二。”\n“三。”\n“四。”', [say(4), say(1), say(2, '林晚'), say(3)])
    expect(r.messages).toEqual([say(1), say(2, '林晚'), say(3), { u: [4], k: 'd' }])
  })

  it('说话人忘了写进人物里：补上', () => {
    const r = repair('“走吧。”', [say(1, '洛琪希')])
    expect(r.characters).toEqual([{ name: '洛琪希', aliases: [] }])
    expect(r.messages).toEqual([say(1, '洛琪希')])
  })

  it('说话人写成"我"：当主角', () => {
    const r = repair('“走吧。”', [say(1, '我')])
    expect(r.characters).toEqual([{ name: '主角', aliases: [] }])
    expect(r.messages).toEqual([say(1, '主角')])
  })

  it('说话人是代词、小助手：对白不写是谁说的，括号消息当旁白，不加成人物', () => {
    const r = repair('“走吧。”\n他叹了口气。', [say(1, '小助手'), { u: [2], k: 'm', s: '他', t: '叹了口气' }])
    expect(r.characters).toEqual([])
    expect(r.messages).toEqual([{ u: [1], k: 'd' }, narrate(2)])
  })
})

it('不改传进来的结果', () => {
  const units = splitUnits('“走吧。”\n第二天。\n林晚笑了。')
  const result: AiResult = { characters: [], messages: [say(1, '洛琪希'), { u: [3], k: 'm', s: '林晚', t: '哭了' }] }
  const copy = structuredClone(result)
  repairResult(units, result, KNOWN)
  expect(result).toEqual(copy)
})
