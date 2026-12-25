import type { CharacterRef } from '../../src/core/model'
import type { AiResult } from '../../src/core/ai/protocol'

/** 设计文档 6.3 的原文，一行一段 */
export const EXAMPLE_TEXT = [
  '林晚推开门，屋里一片漆黑。',
  '“有人吗？”她小声问。',
  '“走吧，”陈默说，“天黑了。”',
  '林晚笑了笑：“怕什么。”',
  '“我没怕。”',
  '林晚说：别怕。',
  '小默叹了口气，没再说话。',
].join('\n')

/** 设计文档 6.4 里 AI 对这段原文的返回 */
export const EXAMPLE_RESULT: AiResult = {
  characters: [{ name: '陈默', aliases: ['小默', '陈先生'] }],
  messages: [
    { u: [1], k: 'n' },
    { u: [2], k: 'd', s: '林晚' },
    { u: [3], k: 'm', s: '林晚' },
    { u: [4], k: 'd', s: '陈默' },
    { u: [6], k: 'd', s: '陈默' },
    { u: [7], k: 'm', s: '林晚' },
    { u: [8], k: 'd', s: '林晚' },
    { u: [9], k: 'd', s: '陈默' },
    { u: [10], k: 'd', s: '林晚', t: '别怕。' },
    { u: [11], k: 'm', s: '陈默', t: '叹了口气，没再说话' },
  ],
}

export const NARRATOR: CharacterRef = { id: 'n', name: '小助手', aliases: [], isNarrator: true }
export const LINWAN: CharacterRef = { id: 'c1', name: '林晚', aliases: [], isNarrator: false }
