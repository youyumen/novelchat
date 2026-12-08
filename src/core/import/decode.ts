export type Encoding = 'utf-8' | 'gbk' | 'big5' | 'utf-16le' | 'utf-16be'

/** 超过 20MB 的 txt 不导入（需求 IMP-09） */
export const MAX_FILE_BYTES = 20 * 1024 * 1024

/** noSpace：手机存储空间不够（存数据库时才知道）；badEpub、drm、noText：epub 读不出来（计划 12） */
export type ImportErrorReason = 'tooLarge' | 'empty' | 'notText' | 'noSpace' | 'badEpub' | 'drm' | 'noText'

export class ImportError extends Error {
  readonly reason: ImportErrorReason

  constructor(reason: ImportErrorReason, message: string) {
    super(message)
    this.name = 'ImportError'
    this.reason = reason
  }
}

export interface Decoded {
  text: string
  encoding: Encoding
}

/** 插图在原文里的占位字（计划 12）；txt 和网页里本来有的都去掉，不会和插图混 */
export const OBJECT_MARK = String.fromCharCode(0xfffc)

/** 解码 txt：太大、不是文本、空的都不导入 */
export function decodeText(bytes: Uint8Array): Decoded {
  if (bytes.length > MAX_FILE_BYTES) throw new ImportError('tooLarge', '文件超过 20MB，不能导入')
  if (bomOf(bytes) === null && looksBinary(bytes)) throw new ImportError('notText', '这不是文本文件，不能导入')
  const decoded = decodeBytes(bytes)
  if (decoded.text.trim() === '') throw new ImportError('empty', '文件是空的，不能导入')
  return decoded
}

/**
 * 解码一段文字（txt 整本、epub 里的每个网页都用它）：按 BOM；没有 BOM 先按 UTF-8 严格解码，
 * 失败再在 GBK 和 Big5 里挑。换行统一成 \n，去掉 U+FFFC
 */
export function decodeBytes(bytes: Uint8Array): Decoded {
  const bom = bomOf(bytes)
  if (bom) return finish(bytes.subarray(bom.length), bom.encoding)
  try {
    return finish(bytes, 'utf-8', true)
  } catch (e) {
    if (!(e instanceof TypeError)) throw e
  }
  // 只坏了个别字节（比如最后一个字被截断）还按 UTF-8；GBK 文件按 UTF-8 读几乎每个汉字都是乱码，走不到这里
  if (replacementRatio(bytes) <= 1 / 1000) return finish(bytes, 'utf-8')
  return finish(bytes, guessChinese(bytes))
}

function bomOf(bytes: Uint8Array): { length: number; encoding: Encoding } | null {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { length: 3, encoding: 'utf-8' }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { length: 2, encoding: 'utf-16le' }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { length: 2, encoding: 'utf-16be' }
  return null
}

/** 判断编码时只看文件开头这么多字节 */
const SAMPLE_BYTES = 1024 * 1024

/** 宽松地按 UTF-8 读文件开头，解不出来的字（U+FFFD）占多少；最后半个字不算（stream） */
function replacementRatio(bytes: Uint8Array): number {
  const text = new TextDecoder('utf-8').decode(bytes.subarray(0, SAMPLE_BYTES), { stream: true })
  let bad = 0
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 0xfffd) bad++
  return text.length === 0 ? 1 : bad / text.length
}

/**
 * 最常用的字，简体和繁体写法都有（计划 12）。GBK 和 Big5 挑哪个就数解出来的文字里有多少个这些字：
 * Big5 的字节在 GBK 里也合法（反过来也差不多），只看解不解得出来分不开；解错了出来的多半是生僻字
 */
const COMMON = new Set(
  '的一是不了人我在有他个们这中来上大为和到说时要就出会可也你对生能而子那得于着下自之年过发后作里用道行所然家种事成方多经么去法学如都同现当没动面起看定天分还进好小部其些主样理心她本前开但因只从想实日者意无力它与长把机十第公此已使情明知全三又关点正外将两高间问很最重手应向头文体相见被什二等新己身加月话合回特代内信表老给世位次度门常先通教儿原声提立及比员水名真处走义各入几口认条平气题活更别打女变四神总何电少才结反目太量再感做接必场件计管直资命山金指许统便空决马五基眼书非则听白却界达光放强即像难且象完色路记品住告求据程北边死张该交万取拉格望觉领共确传师观清今切让识候带笑飞风步改收根干言联持每车亲极服快办往元近失转夫令准布始怎呢存未远叫单具字爱流备连调深算质集百需花城石级离况请际约示复病息线似火断精满支视消越器容照须九增写称八功吗包片乎轻易早除找装显吧阿李谈吃图念六引历首医局突费号尽另周较注语仅考落青随选红响虽推势参希古众房半节土某案黑划致陈足态七兴孩验责星够章音跟志底站例族供效续施留讲型料终答紧黄绝奇察母京段依批群项故按河米围江害斗双境客纪采举杀攻父苏密低朝友诉止细愿千值仍男钱破网热助倒育属坐限船脸职速刻乐否刚威毛状率甚独球般普怕弹校苦创假久错承印晚兰试股拿脑预谁益阳若哪微尼继送急血惊伤素药适波夜省初喜卫源食险待述陆习置居劳财环排福纳欢雷警获模充负云停木游龙树疑层冷洲冲射略范竟句室异激汉村哈策演简卡罪判担州静退既衣您宗积余痛检差富灵协角占配征修皮挥胜降阶审沉坚善妈刘读啊超免压银买皇养伊怀执副乱抗犯追帮宣佛岁航优怪香著田铁控税左右份穿艺背阵草脚概恶块顿敢守酒岛托央户烈洋哥索胡款靠评版宝座释景顾弟登货互付伯慢欧换闻危忙核暗姐介坏讨丽良序升监临亮露永呼味野架域沙掉括舰鱼杂误湖钟' +
    '這個們來為國說時會對過發後裡處種現當沒動還進樣實開從長經麼學見問頭聽話機點關間讓東車門氣兩邊無聲電應給讀書親覺張將與萬條歡樂離難總體愛場戰認識變號隊錢許請誰議論師員區買賣歲則嗎傳導帶紅黃島陽陰飛風雲龍鳥馬魚紙錯雙熱團記試',
)

/** 挑 GBK 还是 Big5 只看开头这么多字节 */
const GUESS_BYTES = 64 * 1024

function guessChinese(bytes: Uint8Array): 'gbk' | 'big5' {
  const sample = bytes.subarray(0, GUESS_BYTES)
  const score = (encoding: 'gbk' | 'big5') => {
    const text = new TextDecoder(encoding).decode(sample, { stream: true })
    let n = 0
    for (const ch of text) if (COMMON.has(ch)) n++
    return n
  }
  return score('big5') > score('gbk') ? 'big5' : 'gbk'
}

/** 前 8000 个字节里有 0 字节，就当成二进制文件（没有 BOM 的 UTF-16 也会被拦下，需求只要求带 BOM 的） */
function looksBinary(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.length, 8000)
  for (let i = 0; i < n; i++) if (bytes[i] === 0) return true
  return false
}

function finish(body: Uint8Array, encoding: Encoding, fatal = false): Decoded {
  const text = new TextDecoder(encoding, { fatal }).decode(body).replace(/\r\n?/g, '\n').split(OBJECT_MARK).join('')
  return { text, encoding }
}
