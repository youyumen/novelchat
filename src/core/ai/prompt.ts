import type { CharacterRef, Unit } from '../model'
import { groupByPara, renderUnit, splitUnits } from '../parse/units'

/** 一组小块：每块一行"[编号] 文字"（引号照原样），段落之间空一行 */
export function formatUnits(units: Unit[]): string {
  return groupByPara(units)
    .map((para) => para.map((u) => `[${u.id}] ${renderUnit(u, true)}`).join('\n'))
    .join('\n\n')
}

/** 人物表：每行一个人物，别名写在括号里；旁白不放进去 */
export function formatCharacters(characters: CharacterRef[]): string {
  const people = characters.filter((c) => !c.isNarrator)
  if (people.length === 0) return '（还没有）'
  return people.map((c) => (c.aliases.length > 0 ? `${c.name}（别名：${c.aliases.join('、')}）` : c.name)).join('\n')
}

/** 上一次的结果哪里不好，再问一次时告诉 AI：没通过检查的原因；或者几乎都留给了旁白（total 条里有 narration 条） */
export type Problem = { reason: string } | { narration: number; total: number }

function formatProblem(problem: Problem): string {
  if ('reason' in problem) {
    return `上一次的结果没通过程序检查：${problem.reason}。这次改正它：改不好的小块，原样作为旁白（"k":"n"，不写 t）就行。其他照原来的规则输出这一批。`
  }
  return `上一次 ${problem.total} 条消息里有 ${problem.narration} 条是旁白，太多了。这次照规则 5、6 一句一句看：主要写某一个人物的句子（动作、神态、经历、处境、想法、感受），都放到他身上（"m" 或 "d"），只有真的不属于任何一个人物的句子才留作旁白。`
}

/**
 * 每次请求里变化的部分：人物表 + 参考小块 + 这一批要输出的小块。
 * problem：再问一次时上一次哪里不好，放在最后（前面和上一次一样，能用上缓存）
 */
export function buildUserPrompt(characters: CharacterRef[], context: Unit[], output: Unit[], problem?: Problem): string {
  const parts = [`【人物表】\n${formatCharacters(characters)}`]
  if (context.length > 0) parts.push(`【参考】（上一批最后几块，只看不输出）\n${formatUnits(context)}`)
  parts.push(`【原文】\n${formatUnits(output)}`)
  if (problem !== undefined) parts.push(`【上次的问题】\n${formatProblem(problem)}`)
  return parts.join('\n\n')
}

/** 第一人称小说里看不出"我"叫什么时用的名字；有了真名，程序会改用真名（见 merge.ts） */
export const PROTAGONIST = '主角'

/** 说明文字里的例子（设计文档 6.3），测试保证它能通过程序检查 */
const EXAMPLE_SOURCE = [
  '林晚推开门，屋里一片漆黑。',
  '“有人吗？”她小声问。',
  '“走吧，”陈默说，“天黑了。”',
  '林晚笑了笑：“怕什么。”',
  '“我没怕。”',
  '林晚说：别怕。',
  '小默叹了口气，没再说话。',
].join('\n')

const EXAMPLE_REPLY = {
  characters: [{ name: '陈默', aliases: ['小默'] }],
  messages: [
    { u: [1], k: 'n' },
    { u: [2], k: 'd', s: '林晚', a: [3], at: '小声问' },
    { u: [4], k: 'd', s: '陈默' },
    { u: [6], k: 'd', s: '陈默' },
    { u: [8], k: 'd', s: '林晚', a: [7], at: '笑了笑' },
    { u: [9], k: 'd', s: '陈默' },
    { u: [10], k: 'd', s: '林晚', t: '别怕。' },
    { u: [11], k: 'm', s: '陈默', t: '叹了口气，没再说话' },
  ],
}

export const PROMPT_EXAMPLE = {
  source: EXAMPLE_SOURCE,
  input: buildUserPrompt([{ id: 'example', name: '林晚', aliases: [], isNarrator: false }], [], splitUnits(EXAMPLE_SOURCE)),
  reply: JSON.stringify(EXAMPLE_REPLY),
}

/** 第一人称的例子：尽量把句子放到人物身上，"我"心里的话算"我"说的（2026-12-12） */
const FIRST_PERSON_SOURCE = [
  '走廊里很安静，只有钟在响。',
  '我站在门口，迟迟没有敲门。',
  '说真的，我有点怕她。',
  '这两年她一封信都没回，我还以为她早就搬走了。',
  '也难怪，当初是我先不告而别的。',
  '林晚拉开门，看了我一眼。',
  '“进来吧。”',
  '“打扰了。”我小声说。',
  '屋里的东西都旧了，她和老周大概很久没收拾过。',
  '这下麻烦了。',
].join('\n')

const FIRST_PERSON_REPLY = {
  characters: [{ name: PROTAGONIST, aliases: [] }],
  messages: [
    { u: [1], k: 'n' },
    { u: [2], k: 'm', s: PROTAGONIST, t: '站在门口，迟迟没有敲门' },
    { u: [3], k: 'd', s: PROTAGONIST },
    { u: [4], k: 'd', s: PROTAGONIST },
    { u: [5], k: 'd', s: PROTAGONIST },
    { u: [6], k: 'm', s: '林晚', t: '拉开门，看了我一眼' },
    { u: [7], k: 'd', s: '林晚' },
    { u: [8], k: 'd', s: PROTAGONIST, a: [9], at: '小声说' },
    { u: [10], k: 'n' },
    { u: [11], k: 'd', s: PROTAGONIST },
  ],
}

export const FIRST_PERSON_EXAMPLE = {
  source: FIRST_PERSON_SOURCE,
  input: buildUserPrompt([{ id: 'example', name: '林晚', aliases: [], isNarrator: false }], [], splitUnits(FIRST_PERSON_SOURCE)),
  reply: JSON.stringify(FIRST_PERSON_REPLY),
}

/** 第三人称、跟着一个人物写的例子：他的经历、处境、想法都是他的括号消息，不留给旁白（2026-12-24） */
const FOLLOWING_SOURCE = [
  '林晚在这家店做了三年学徒。',
  '去年冬天她摔伤了手，再也拿不稳刻刀。',
  '老板没有多说什么，只让她去前台记账。',
  '她很清楚，这已经是最好的安排。',
  '要是连账都记不好，就只能回乡下了。',
  '镇子不大，一条河从中间穿过去。',
  '最近常来的那个客人让她有些在意。',
  '「该不会是来讨债的吧？」',
  '不过，林晚不打算多问。',
].join('\n')

const FOLLOWING_REPLY = {
  characters: [{ name: '老板', aliases: [], title: true }],
  messages: [
    { u: [1], k: 'm', s: '林晚', t: '在这家店做了三年学徒' },
    { u: [2], k: 'm', s: '林晚' },
    { u: [3], k: 'm', s: '老板', t: '没有多说什么，只让她去前台记账' },
    { u: [4], k: 'm', s: '林晚', t: '很清楚，这已经是最好的安排' },
    { u: [5], k: 'm', s: '林晚' },
    { u: [6], k: 'n' },
    { u: [7], k: 'm', s: '林晚' },
    { u: [8], k: 'd', s: '林晚' },
    { u: [9], k: 'm', s: '林晚', t: '不过，不打算多问' },
  ],
}

export const FOLLOWING_EXAMPLE = {
  source: FOLLOWING_SOURCE,
  input: buildUserPrompt([{ id: 'example', name: '林晚', aliases: [], isNarrator: false }], [], splitUnits(FOLLOWING_SOURCE)),
  reply: JSON.stringify(FOLLOWING_REPLY),
}

/** 固定的说明文字，每次请求都一样（设计文档 6.4） */
export const SYSTEM_PROMPT = `你负责把小说原文改成微信群聊消息，尽量保留原文。

【输入】
- 【人物表】：已经认识的人物，每行一个，括号里是别名。
- 【参考】：上一批的最后几块，只帮助理解上下文，不要输出。
- 【原文】：这次要处理的小块，每行一块："[编号] 文字"。引号里的话和引号外的叙述是分开的小块；空行分隔段落。

【输出】
只输出一个 JSON 对象，不要解释，不要代码块标记：{"characters":[人物],"messages":[消息]}
- 人物：{"name":"名字","aliases":["别的叫法"]}
- 消息按原文顺序，每条消息：
  - "u"：这条消息用到的小块编号，从小到大。
  - "k"："n" 旁白；"d" 对白；"m" 人物单独发的括号消息（动作、神态）。
  - "s"：说话人。"d" 拿不准是谁说的就不写 s；"m" 必须写 s。
  - "a"：附在这句对白后面的动作小块编号，只有 "d" 能带。
  - "t"、"at"：改过的消息文字、动作文字；没改就不写，程序会用原文。

【规则】
1. 每个小块都要放进某条消息的 u 或 a。只有"陈默说""她笑道"这种只交代谁在说话的提示语小块，可以不放进任何消息。
2. 只能小改：删掉提示语、删掉括号消息开头的人名或代词、调整标点、把长旁白拆成几条。不能加字、不能换字、不能概括、不能改写。引号里的话一个字都不能删。
3. 引号里的话一般是对白。如果只是引用、称呼或强调（比如 他说这叫“正义”），没有人在说话，就和前后文一起作为旁白，引号保留，引号前后的字也一个都不能删。
4. 没有引号的对白也是对白，比如"林晚说：别怕。"，用 t 写成"别怕。"。
5. 人物心里想的也算他说的对白：带"心想""暗道""她想"这类提示语的，删掉提示语。
6. 尽量把句子放到对应的人物身上，不要整段留给旁白。先看叙述里有没有"我"：
   - 第一人称（叙述里说"我"）："我"的想法、感受、判断、吐槽、回忆、对别人的看法，是"我"在心里说的话，都是"我"说的对白 "d"，不加括号，原句照用。"我"做的动作才是 "m"。
   - 第三人称（叙述里只说"他""她"和名字）：跟着某一个人物写的时候，写他的经历、处境、想法、感受、打算的句子，都是他的括号消息 "m"，没写主语的也算。
   - 不管哪种人称，一句话主要写某一个人物的动作、神态或状态（句子里提到别人没关系，"她看了我一眼"是她的），就是他的括号消息：紧挨着他自己的对白，就放进那条对白的 a；否则单独一条 "m"。用 t 或 at 去掉开头的人名或代词。以整句为单位，不要把一句话拆开。
   - 只有写环境的、讲背景设定的、同时写好几个人的句子，或者一句里混着这些内容的，才留作旁白。连着很多句都是同一个人的，就每句都算他的。
7. 同一段里被提示语隔开的对白，拆成两条，都算这个人说的。
8. 说话人按上下文判断，包括"他说"这类代词、没有任何提示语的对白。第一人称小说里"我"说的话：能看出"我"叫什么就用名字，看不出就写"${PROTAGONIST}"。
9. 人物表里已有的人物，s 必须用人物表里的名字。新出场的人物写进 characters；发现了已有人物的新叫法，也写进 characters，name 用人物表里的名字。aliases 只写这个人自己的叫法，不写"大哥""师父""老板"这种很多人都会被叫的称呼；已经属于别人的叫法，不要放进另一个人的 aliases。只有称呼没有名字的人（比如"老者""店小二"），可以用称呼当名字，并加 "title":true；以后知道了他的真名，照常把真名写进 aliases。
10. 对白的文字不要加引号。只有"……"的对白也要输出。t、at 不能只剩标点。
11. 编号整体从小到大；同一个小块不能同时放进一条消息的 u 和 a。

【例子】
输入：
${PROMPT_EXAMPLE.input}

输出：
${PROMPT_EXAMPLE.reply}

【例子二：第三人称，跟着一个人物写】
输入：
${FOLLOWING_EXAMPLE.input}

输出：
${FOLLOWING_EXAMPLE.reply}

【例子三：第一人称】
输入：
${FIRST_PERSON_EXAMPLE.input}

输出：
${FIRST_PERSON_EXAMPLE.reply}`
