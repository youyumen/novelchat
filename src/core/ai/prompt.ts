import type { CharacterRef, Unit } from '../model'
import { splitPieces } from '../parse/pieces'
import { groupByPara, renderUnit, splitUnits } from '../parse/units'

/** 一组句子：每句一行"[编号] 文字"（引号照原样），段落之间空一行 */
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
    return `上一次的结果没通过程序检查：${problem.reason}。这次改正它：改不好的句子，原样作为旁白（"k":"n"，不写 t）就行。其他照原来的规则输出这一批。`
  }
  return `上一次 ${problem.total} 条消息里有 ${problem.narration} 条是旁白，太多了。这次照规则 6 一句一句看：主要写某一个人物的句子（动作、神态、经历、处境、想法、感受），都放到他身上（"m" 或 "d"），只有真的不属于任何一个人物的句子才留作旁白。`
}

/** 引号外的句子至少有这么多，才看得出人称 */
const MIN_NARRATED = 5
/** 引号外的句子里，带"我"的占到这么多就是第一人称（真实的书里第一人称每批都在 18% 以上，第三人称是 0） */
const FIRST_PERSON_SHARE = 0.08

/** 这一批叙述是第几人称，程序数得出来就直接告诉 AI；拿不准（只有零星几个"我"，多半是心里的话）返回 undefined，让它自己看 */
export function narrationPerson(units: Unit[]): 'first' | 'third' | undefined {
  const narrated = units.filter((u) => !u.quoted)
  if (narrated.length < MIN_NARRATED) return undefined
  const withMe = narrated.filter((u) => u.text.includes('我')).length
  if (withMe === 0) return 'third'
  return withMe >= narrated.length * FIRST_PERSON_SHARE ? 'first' : undefined
}

const PERSON_TEXT = { first: '第一人称（叙述里说"我"）', third: '第三人称（叙述里没有"我"）' }

/**
 * 每次请求里变化的部分：章节名 + 人物表 + 人称 + 参考的句子 + 这一批要输出的句子。
 * 章节名能帮 AI 看出这一章的"我"是谁（外传　「格雷拉特家的母亲」）。
 * problem：再问一次时上一次哪里不好，放在最后（前面和上一次一样，能用上缓存）
 */
export function buildUserPrompt(title: string, characters: CharacterRef[], context: Unit[], output: Unit[], problem?: Problem): string {
  const parts = [`【章节】\n${title}`, `【人物表】\n${formatCharacters(characters)}`]
  const person = narrationPerson(output)
  if (person !== undefined) parts.push(`【人称】\n${PERSON_TEXT[person]}`)
  if (context.length > 0) parts.push(`【参考】（上一批最后几句，只看不输出）\n${formatUnits(context)}`)
  parts.push(`【原文】\n${formatUnits(output)}`)
  if (problem !== undefined) parts.push(`【上次的问题】\n${formatProblem(problem)}`)
  return parts.join('\n\n')
}

/** 第一人称小说里看不出"我"叫什么时用的名字；有了真名，程序会改用真名（见 merge.ts） */
export const PROTAGONIST = '主角'

/** 说明文字里的一个例子：原文、给 AI 看的输入、它该给的返回。测试保证返回能通过程序检查 */
function example(title: string, source: string[], reply: { characters: object[]; messages: object[] }) {
  const text = source.join('\n')
  const linwan: CharacterRef = { id: 'example', name: '林晚', aliases: [], isNarrator: false }
  return { source: text, input: buildUserPrompt(title, [linwan], [], splitPieces(splitUnits(text))), reply: JSON.stringify(reply) }
}

/** 对白多的（设计文档 6.3） */
export const PROMPT_EXAMPLE = example(
  '第一章',
  [
    '林晚推开门，屋里一片漆黑。',
    '“有人吗？”她小声问。',
    '“走吧，”陈默说，“天黑了。”',
    '林晚笑了笑：“怕什么。”',
    '“我没怕。”',
    '林晚说：别怕。',
    '小默叹了口气，没再说话。',
  ],
  {
    characters: [{ name: '陈默', aliases: ['小默'] }],
    messages: [
      { u: [1], k: 'm', s: '林晚' },
      { u: [2], k: 'd', s: '林晚' },
      { u: [3], k: 'm', s: '林晚' },
      { u: [4], k: 'd', s: '陈默' },
      { u: [6], k: 'd', s: '陈默' },
      { u: [7], k: 'm', s: '林晚' },
      { u: [8], k: 'd', s: '林晚' },
      { u: [9], k: 'd', s: '陈默' },
      { u: [10], k: 'd', s: '林晚', t: '别怕。' },
      { u: [11], k: 'm', s: '陈默' },
    ],
  },
)

/** 第三人称、一段里好几句的（2026-12-24）：写景、这个人的动作和处境、那个人的动作，一句一句分开给 */
export const PARAGRAPH_EXAMPLE = example(
  '第二章',
  [
    '雨下了一整夜，巷子里的灯一盏都没亮。林晚收起伞，在铺子门口站了一会儿。她在这家店做了三年学徒，去年冬天摔伤了手，再也拿不稳刻刀。要是连账都记不好，就只能回乡下了。',
    '老板从里屋探出头来。“怎么不进来？”他打量着她湿透的鞋，皱了皱眉，“火上有姜汤。”林晚心里一暖，低头道了声谢。这个人嘴上凶，心倒不坏。',
    '镇上的人管这条巷子叫“鬼市”，天一黑就没人敢来。两人谁也没提那封信。',
  ],
  {
    characters: [{ name: '老板', aliases: [], title: true }],
    messages: [
      { u: [1], k: 'n' },
      { u: [2], k: 'm', s: '林晚' },
      { u: [3], k: 'm', s: '林晚' },
      { u: [4], k: 'm', s: '林晚' },
      { u: [5], k: 'm', s: '老板' },
      { u: [6], k: 'd', s: '老板' },
      { u: [7], k: 'm', s: '老板' },
      { u: [8], k: 'd', s: '老板' },
      { u: [9], k: 'm', s: '林晚' },
      { u: [10], k: 'm', s: '林晚' },
      { u: [11], k: 'n' },
      { u: [12], k: 'n' },
    ],
  },
)

/** 第一人称的例子：尽量把句子放到人物身上，"我"心里的话算"我"说的（2026-12-12） */
export const FIRST_PERSON_EXAMPLE = example(
  '第三章',
  [
    '走廊里很安静，只有钟在响。',
    '我站在门口，迟迟没有敲门。说真的，我有点怕她。',
    '这两年她一封信都没回，我还以为她早就搬走了。',
    '也难怪，当初是我先不告而别的。',
    '林晚拉开门，看了我一眼。',
    '“进来吧。”',
    '“打扰了。”我小声说。',
    '屋里的东西都旧了，墙角堆着没拆的纸箱。',
    '这下麻烦了。',
  ],
  {
    characters: [{ name: PROTAGONIST, aliases: [] }],
    messages: [
      { u: [1], k: 'n' },
      { u: [2], k: 'm', s: PROTAGONIST },
      { u: [3], k: 'd', s: PROTAGONIST },
      { u: [4], k: 'd', s: PROTAGONIST },
      { u: [5], k: 'd', s: PROTAGONIST },
      { u: [6], k: 'm', s: '林晚' },
      { u: [7], k: 'd', s: '林晚' },
      { u: [8], k: 'd', s: PROTAGONIST },
      { u: [9], k: 'm', s: PROTAGONIST },
      { u: [10], k: 'n' },
      { u: [11], k: 'd', s: PROTAGONIST },
    ],
  },
)

/** 固定的说明文字，每次请求都一样（设计文档 6.4） */
export const SYSTEM_PROMPT = `你负责把小说改成微信群聊：人物都在群里，每句话由最合适的人发出来。你只决定每一句由谁发、怎么发，文字用原文。

【输入】
- 【章节】：这一章的标题。
- 【人物表】：已经认识的人物，每行一个，括号里是别名。
- 【人称】：这一批的叙述是第几人称。没写就自己看。
- 【参考】：上一批的最后几句，只帮助理解上下文，不要输出。
- 【原文】：这次要处理的句子，每行一句："[编号] 文字"。人物说的话（引号里的）单独一句，叙述也一句一句分好了；空行分隔段落。

【输出】
只输出一个 JSON 对象，不要解释，不要代码块标记：{"characters":[人物],"messages":[消息]}
- 人物：{"name":"名字","aliases":["别的叫法"]}
- 消息按原文顺序，一句一条：
  - "u"：句子的编号，写成 [编号]。
  - "k"："d" 他说的话、他心里的话；"m" 写他的句子（动作、神态、经历、处境、想法），会放在括号里；"n" 旁白。
  - "s"：谁发的。"d" 拿不准是谁说的就不写 s；"m" 必须写 s。
  - "t"：只有规则 4、5 要删提示语时才写。别的都不写，程序会用原文，也会去掉括号开头的人名、代词，把短的动作附在他的对白后面。

【规则】
1. 每一句都要放进某条消息的 u。只有"陈默说""她笑道"这种只交代谁在说话的提示语，可以不放进任何消息。
2. 不能加字、换字、概括、改写，t 只能删掉提示语。引号里的话一个字都不能删。
3. 引号里的话一般是对白。如果没有人在说话（引用、称呼、强调），就和前后的句子写进同一条的 u。
4. 没有引号的对白也是对白，比如"林晚说：别怕。"，用 t 写成"别怕。"。
5. 人物心里直接说的话也是对白：带"心想""暗道""她想"这类提示语的，用 t 删掉提示语。
6. 一句一句看，每句放到它写的那个人物身上，不要留给旁白，也不要整段算给一个人：一段里常常有写景的、写这个人的、写那个人的。
   - 第一人称（叙述里说"我"）："我"的想法、感受、判断、吐槽、回忆、对别人的看法，是"我"在心里说的话，都是"我"说的对白 "d"。"我"做的动作才是 "m"。
   - 第三人称（叙述里只说"他""她"和名字）：跟着某一个人物写的时候，写他的身份、来历、经历、处境、想法、感受、打算的句子，都是他的 "m"，没写主语的也算。
   - 不管哪种人称，写某一个人物的动作、神态、样子的句子，就是他的 "m"。看这句话的主语是谁，后面带到了别人、带到了周围的样子没关系："她看了我一眼"是她的，"我一进门就看到她站在那儿"是我的，"林晚推开门，屋里一片漆黑"是林晚的。
   - 只有写环境的、讲背景设定的、写好几个人一起的（"两人继续赶路"）句子，才留作旁白。
7. 同一段里被提示语隔开的对白，是两条，都算这个人说的。
8. 说话人按上下文判断，包括"他说"这类代词、没有任何提示语的对白。回忆、转述里别人说过的话，算说这话的那个人的，不算正在想的人的。
   第一人称小说里"我"说的话，先看出"我"是谁：别人怎么叫"我"、这一章写的是谁的故事。人物表里有这个人，就写他的名字（同时有"${PROTAGONIST}"也一样）；人物表里没有这个人、只有"${PROTAGONIST}"，就写"${PROTAGONIST}"，看出来的名字写进"${PROTAGONIST}"的 aliases；看不出来也写"${PROTAGONIST}"。换了一章，"我"可能换了人。
9. 人物表里已有的人物，s 必须用人物表里的名字。新出场的人物写进 characters，name 用叙述里的叫法，不用别人对他的称呼（叙述里写"王屠户"，别人叫他"王大哥"，就用"王屠户"）；外国人的全名只取平时叫的那一截（"爱德华・埃尔利克"写"爱德华"），全名写进 aliases。发现了已有人物的新叫法，也写进 characters，name 用人物表里的名字。aliases 只写这个人自己的叫法，不写"大哥""师父""老板"这种很多人都会被叫的称呼；已经属于别人的叫法，不要放进另一个人的 aliases。只有称呼没有名字的人（比如"老者""店小二"），可以用称呼当名字，并加 "title":true；以后知道了他的真名，照常把真名写进 aliases。
10. 只有"……"的对白也要输出。t 不能只剩标点。
11. 编号从小到大，同一句不要用两次。

【例子】
输入：
${PROMPT_EXAMPLE.input}

输出：
${PROMPT_EXAMPLE.reply}

【例子二：第三人称，一段里好几句】
输入：
${PARAGRAPH_EXAMPLE.input}

输出：
${PARAGRAPH_EXAMPLE.reply}

【例子三：第一人称】
输入：
${FIRST_PERSON_EXAMPLE.input}

输出：
${FIRST_PERSON_EXAMPLE.reply}`
