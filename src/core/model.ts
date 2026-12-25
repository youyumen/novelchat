/** 原文切出来的一个小块（设计文档 6.2） */
export interface Unit {
  /** 本章里的编号，从 1 开始，只由原文决定 */
  id: number
  /** 第几段，从 0 开始 */
  para: number
  /** 小块的文字；引号块不含引号本身 */
  text: string
  quoted: boolean
  /** 引号块的左引号 */
  open?: string
  /** 引号块的右引号；引号到段尾还没闭合时没有 */
  close?: string
  /** 只有交给 AI 的一句（parse/pieces.ts）有：引号后面紧跟的标点，比如 说“算了”， 的逗号。当对白时不要，写进叙述里时要带上 */
  tail?: string
  /** 只有交给 AI 的一句有：它在原文的哪几个小块里 */
  units?: number[]
}

/** 切章节的结果（设计文档 6.1） */
export interface RawChapter {
  /** 从 0 开始；有"开头"时它是 0 */
  index: number
  title: string
  /** 段落用 \n 连接，已经去掉行首行尾空白和空行 */
  text: string
  /** 第一个标题之前的"开头"，默认不发进群 */
  isPreface: boolean
}

/** 程序认识的人物（旁白也算，isNarrator = true） */
export interface CharacterRef {
  id: string
  name: string
  aliases: string[]
  isNarrator: boolean
  /** 第一次出场时 AI 说名字只是称呼（少年、老者），记下这个称呼；名字还是它时，有了别名就改用第一个别名（2026-12-12） */
  titleName?: string
}

/** core 生成的消息草稿；存进数据库时再补上 id、chapterId、seq */
export interface MessageDraft {
  unitIds: number[]
  /** image：epub 的插图，小助手发，text 是空的（计划 12；不经过 AI） */
  kind: 'narration' | 'dialogue' | 'action' | 'image'
  text: string
  /** image 发的是这本书的第几张图 */
  imageNo?: number
  /** 附在对白后面括号里的动作 */
  action?: string
  /** 旁白消息是旁白的 id；null = 某人 */
  speakerId: string | null
}
