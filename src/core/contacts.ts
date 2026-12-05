/** 通讯录（计划 8）：名字的首字母分组、随机微信号 */

/** 按拼音比较的排序规则（Node 和安卓 WebView 都带完整的 ICU，不用拼音库） */
const pinyin = new Intl.Collator('zh-Hans-CN-u-co-pinyin')

/** 每个字母拼音最靠前的字：一个汉字排在哪个边界字后面，首字母就是哪个（I、U、V 没有汉字开头） */
const BOUNDARIES: [string, string][] = [
  ['A', '阿'], ['B', '八'], ['C', '嚓'], ['D', '哒'], ['E', '妸'], ['F', '发'], ['G', '旮'], ['H', '哈'],
  ['J', '讥'], ['K', '咔'], ['L', '垃'], ['M', '妈'], ['N', '拏'], ['O', '噢'], ['P', '妑'], ['Q', '七'],
  ['R', '呥'], ['S', '仨'], ['T', '他'], ['W', '屲'], ['X', '夕'], ['Y', '丫'], ['Z', '帀'],
]

/** 名字的首字母：英文字母照写（大写），汉字取拼音首字母，其他（数字、符号、表情、空的）是 # */
export function initialOf(name: string): string {
  const first = [...name.trim()][0] ?? ''
  if (/^[a-z]$/i.test(first)) return first.toUpperCase()
  if (!/^\p{Script=Han}$/u.test(first)) return '#'
  let letter = '#'
  for (const [l, boundary] of BOUNDARIES) if (pinyin.compare(boundary, first) <= 0) letter = l
  return letter
}

/** 按首字母分组：A–Z 按字母顺序，# 放最后；组里按拼音排。没有的字母不出现 */
export function groupByInitial<T extends { name: string }>(list: readonly T[]): [string, T[]][] {
  const groups = new Map<string, T[]>()
  for (const item of list) {
    const letter = initialOf(item.name)
    groups.set(letter, [...(groups.get(letter) ?? []), item])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
    .map(([letter, group]) => [letter, group.sort((x, y) => pinyin.compare(x.name, y.name))])
}

const WXID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789'

/** 随机微信号："wxid_" 加 14 位小写字母和数字 */
export function randomWxid(random: () => number = Math.random): string {
  let id = 'wxid_'
  for (let i = 0; i < 14; i++) id += WXID_CHARS[Math.floor(random() * WXID_CHARS.length)]
  return id
}
