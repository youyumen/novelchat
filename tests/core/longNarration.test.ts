import { describe, expect, it } from 'vitest'
import { endsSentence, splitLongNarration, splitSentences } from '../../src/core/parse/longNarration'

const s30 = '一'.repeat(29) + '。'

describe('splitSentences', () => {
  it('在句末标点处断句，连着的标点算在同一句', () => {
    expect(splitSentences('你好！真的吗？……好吧')).toEqual(['你好！', '真的吗？……', '好吧'])
  })

  it('后括号、后单引号跟着前一句', () => {
    expect(splitSentences('（他笑了。）她也笑了。他说‘好。’然后走了。')).toEqual(['（他笑了。）', '她也笑了。', '他说‘好。’', '然后走了。'])
  })

  it('引号、括号里面不断开，里面有好几句的也是一句', () => {
    expect(splitSentences('"走吧。我们快点。"他说。"好。"她点头。')).toEqual(['"走吧。我们快点。"', '他说。', '"好。"', '她点头。'])
    expect(splitSentences('他写着「你好！我是陈默。」就走了。她（其实没看懂。真的。）点点头。')).toEqual(['他写着「你好！我是陈默。」', '就走了。', '她（其实没看懂。真的。）', '点点头。'])
  })

  it('引号里说完了一句，后面接着"这种话""之类的"，还是同一句', () => {
    expect(splitSentences('她总说「没关系的。」这种话。他听腻了。')).toEqual(['她总说「没关系的。」这种话。', '他听腻了。'])
    expect(splitSentences('他写下「再见。」她看了很久。')).toEqual(['他写下「再见。」', '她看了很久。'])
  })

  it('左引号、左括号后面没有另一半的，照常断开', () => {
    expect(splitSentences('他说“走吧。我们快点。')).toEqual(['他说“走吧。', '我们快点。'])
  })

  it('"……"后面还有字，不算说完；半角句号前面是汉字才算', () => {
    expect(splitSentences('真……真让人不爽。那个……')).toEqual(['真……真让人不爽。', '那个……'])
    expect(splitSentences('涨了3.5倍.他笑了.')).toEqual(['涨了3.5倍.', '他笑了.'])
  })

  it('直引号只有是后引号时才跟着前一句', () => {
    expect(splitSentences('他站起来。"走吧。"他说。')).toEqual(['他站起来。', '"走吧。"', '他说。'])
  })
})

describe('splitLongNarration', () => {
  it('不超过 80 字的不动', () => {
    expect(splitLongNarration('短句。')).toEqual(['短句。'])
  })

  it('超过 80 字的按句子凑，每条不超过 80 字', () => {
    expect(splitLongNarration(s30 + s30 + s30)).toEqual([s30 + s30, s30])
  })

  it('跨段拼起来的旁白拆开后，每条不以换行开头', () => {
    expect(splitLongNarration(s30 + s30 + '\n' + s30)).toEqual([s30 + s30, s30])
  })

  it('一句话本身超过 80 字、中间没有可以断的地方，不拆', () => {
    const long = '二'.repeat(100)
    expect(splitLongNarration(long)).toEqual([long])
    const commas = `${'二'.repeat(50)}，${'三'.repeat(50)}。`
    expect(splitLongNarration(commas)).toEqual([commas])
  })

  it('一句话超过 80 字：引号里面的句末、省略号、分号后面也能断', () => {
    const [a, b] = ['二'.repeat(49), '三'.repeat(49)]
    expect(splitLongNarration(`（${a}。${b}。）`)).toEqual([`（${a}。`, `${b}。）`])
    expect(splitLongNarration(`${a}……${b}。`)).toEqual([`${a}……`, `${b}。`])
    expect(splitLongNarration(`${a}；${b}。`)).toEqual([`${a}；`, `${b}。`])
  })

  it('后引号跟着前一句', () => {
    const first = '他说“' + '三'.repeat(40) + '。”'
    const second = '四'.repeat(39) + '。'
    expect(splitLongNarration(first + second)).toEqual([first, second])
  })
})

describe('endsSentence', () => {
  it('最后是句末标点（后面可以跟后引号、后括号）才算说完一句话', () => {
    expect(['他走了。', '真的吗？', '说不定……', '「走吧。」', '（他笑了！）', '"好。" '].map(endsSentence)).toEqual([true, true, true, true, true, true])
    expect(['这是这个国家的', '我很感谢「身体能够行动」', '他说：', '虽然我不好，但', '──'].map(endsSentence)).toEqual([false, false, false, false, false])
  })
})
