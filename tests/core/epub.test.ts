import { describe, expect, it } from 'vitest'
import { ImportError, OBJECT_MARK } from '../../src/core/import/decode'
import { buildChapters, type SpinePage } from '../../src/core/import/epub/book'
import { readPage } from '../../src/core/import/epub/content'
import { imageInfo } from '../../src/core/import/epub/imageSize'
import { isZip, MAX_EPUB_BYTES, readEpub } from '../../src/core/import/epub'
import { resolvePath } from '../../src/core/import/epub/paths'
import { readNav, readNcx } from '../../src/core/import/epub/toc'
import { decodeEntities, tokenize } from '../../src/core/import/epub/xml'
import { prepareImport } from '../../src/core/import/prepare'
import { nav, ncx, opf, page, png, zipEpub } from './epubFixtures'

const IMG = (no: number) => OBJECT_MARK + String(no)

const reasonOf = (f: () => unknown): string | undefined => {
  try {
    f()
  } catch (e) {
    return e instanceof ImportError ? e.reason : 'other'
  }
  return undefined
}

describe('xml', () => {
  it('开始、结束、自闭合标签和属性；标签名小写、去掉命名空间', () => {
    expect(tokenize('<P class="a" ID=\'b\'>甲<br/><svg:image xlink:href="c.jpg" /></P>')).toEqual([
      { type: 'open', name: 'p', attrs: { class: 'a', id: 'b' }, selfClosing: false },
      { type: 'text', text: '甲' },
      { type: 'open', name: 'br', attrs: {}, selfClosing: true },
      { type: 'open', name: 'image', attrs: { 'xlink:href': 'c.jpg' }, selfClosing: true },
      { type: 'close', name: 'p' },
    ])
  })

  it('注释、DOCTYPE、<?xml?> 跳过；CDATA 当文字；script 里的 < 不当标签', () => {
    const tokens = tokenize('<?xml version="1.0"?><!DOCTYPE html><!-- 注释 <p> --><![CDATA[a<b]]><script>if (a < b) {}</script>乙')
    expect(tokens).toEqual([
      { type: 'text', text: 'a<b' },
      { type: 'open', name: 'script', attrs: {}, selfClosing: false },
      { type: 'close', name: 'script' },
      { type: 'text', text: '乙' },
    ])
  })

  it('字符实体换成字，认不出的原样留着', () => {
    expect(decodeEntities('&amp;&lt;&#20013;&#x6587;&hellip;&ldquo;&nbsp;&foo;')).toBe('&<中文…“ &foo;')
  })
})

describe('readPage', () => {
  it('块元素和换行断段；空段不要；head、script 里的不要', () => {
    const { blocks } = readPage(page('<div><p>甲。</p><p>乙<br/>丙</p><p><br/></p><h2>第一章</h2>丁<script>x</script></div>', '<title>标题</title><style>p{}</style>'))
    expect(blocks).toEqual(['甲。', '乙', '丙', '第一章', '丁'].map((text) => ({ kind: 'text', text })))
  })

  it('注音写进括号；注音和正文一样、或者是空的不加；rp 不要', () => {
    const { blocks } = readPage(page('<p>拿出<ruby>圣物<rp>(</rp><rt>内裤</rt><rp>)</rp></ruby>和<ruby>水弹<rt>水弹</rt></ruby><ruby>火<rt></rt></ruby>。</p>'))
    expect(blocks).toEqual([{ kind: 'text', text: '拿出圣物（内裤）和水弹火。' }])
  })

  it('单独占一段的图记下来；夹在句子里的小图标不要；svg 里的 image 也算', () => {
    const { blocks } = readPage(
      page('<p>水弹出现了。<a href="#n1"><sup><img src="../Images/note.png"/></sup></a></p><div class="illus"><img src="../Images/001.jpg"/></div><svg><image xlink:href="../Images/cover.jpg"/></svg>'),
    )
    expect(blocks).toEqual([
      { kind: 'text', text: '水弹出现了。' },
      { kind: 'image', src: '../Images/001.jpg' },
      { kind: 'image', src: '../Images/cover.jpg' },
    ])
  })

  it('译注（aside）留在原位，单独一段', () => {
    const { blocks } = readPage(page('<p>破！</p><aside epub:type="footnote" id="n1"><ol><li>注：出自某作品</li></ol></aside><p>这样吧？</p>'))
    expect(blocks.map((b) => (b.kind === 'text' ? b.text : ''))).toEqual(['破！', '注：出自某作品', '这样吧？'])
  })

  it('源码里段落中间的换行：挨着汉字的去掉，英文之间变成空格', () => {
    const { blocks } = readPage(page('<p>  我不想\n    工作。\n  I do not\n  want to work.</p>'))
    expect(blocks).toEqual([{ kind: 'text', text: '我不想工作。I do not want to work.' }])
  })

  it('记下每个 id 从第几段开始', () => {
    const { ids } = readPage(page('<p>甲</p><h2 id="c2">第二章</h2><p>乙<a id="mid"/>丙</p>'))
    expect(ids.get('c2')).toBe(1)
    expect(ids.get('mid')).toBe(2)
  })
})

describe('imageInfo', () => {
  it('PNG、GIF、JPEG、WebP 读出类型和宽高', () => {
    expect(imageInfo(png(800, 1200))).toEqual({ type: 'image/png', width: 800, height: 1200 })
    expect(imageInfo(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x20, 0x03, 0x58, 0x02]))).toEqual({ type: 'image/gif', width: 800, height: 600 })
    // FFD8，一个 APP0 段（长度 4），然后 SOF0：长度 17、精度 8、高 0x0258、宽 0x0320
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20, 0x03, 0, 0, 0, 0])
    expect(imageInfo(jpeg)).toEqual({ type: 'image/jpeg', width: 800, height: 600 })
    const webp = new Uint8Array(30)
    webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58])
    webp.set([0x1f, 0x03, 0x00, 0x57, 0x02, 0x00], 24) // 宽 800、高 600（存的是减 1）
    expect(imageInfo(webp)).toEqual({ type: 'image/webp', width: 800, height: 600 })
  })

  it('认不出的返回 null', () => {
    expect(imageInfo(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
    expect(imageInfo(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull()
  })
})

describe('目录', () => {
  it('toc.ncx：一层层展开成一串，记下上一级；地址相对 ncx 所在的文件夹', () => {
    const entries = readNcx(ncx([['封面', 'Text/cover.xhtml'], ['第一卷', 'Text/v1.xhtml', [['第一章 出发', 'Text/c1.xhtml#start']]]]), 'OEBPS/toc.ncx')
    expect(entries.map((e) => [e.title, e.path, e.fragment, e.parent?.title ?? null])).toEqual([
      ['封面', 'OEBPS/Text/cover.xhtml', null, null],
      ['第一卷', 'OEBPS/Text/v1.xhtml', null, null],
      ['第一章 出发', 'OEBPS/Text/c1.xhtml', 'start', '第一卷'],
    ])
  })

  it('EPUB3 的目录页：只读 epub:type="toc" 的那个 nav；只是分组的项没有地址', () => {
    const entries = readNav(nav([['第一部', '', [['第一章', 'c1.xhtml'], ['第二章', 'c2.xhtml']]]]), 'OEBPS/Text/nav.xhtml')
    expect(entries.map((e) => [e.title, e.path, e.parent?.title ?? null])).toEqual([
      ['第一部', null, null],
      ['第一章', 'OEBPS/Text/c1.xhtml', '第一部'],
      ['第二章', 'OEBPS/Text/c2.xhtml', '第一部'],
    ])
  })

  it('路径：../、./、%20 都换好；网址不算', () => {
    expect(resolvePath('OEBPS/Text/', '../Images/a%20b.jpg#x')).toBe('OEBPS/Images/a b.jpg')
    expect(resolvePath('', './OEBPS/a.xhtml')).toBe('OEBPS/a.xhtml')
    expect(resolvePath('OEBPS/', 'http://example.com/a.jpg')).toBeNull()
  })
})

/** 照《无职转生 01》的结构做的几个网页 */
function wuzhiPages(): SpinePage[] {
  const p = (name: string, body: string): SpinePage => ({ path: `OEBPS/Text/${name}.xhtml`, content: readPage(page(body)) })
  return [
    p('cover', '<div><img src="../Images/cover.jpg"/></div>'),
    p('message', '<p>制作信息</p><p>录入：kid</p>'),
    p('Illus1', '<div class="illus"><img src="../Images/co1.jpg"/></div>'),
    p('contents', '<p>目录</p><p>序章</p><p>第一话</p>'),
    p('Chapter1', '<p class="pius2">第一章　幼年期</p>'),
    p('S000', '<p class="pius1">序章</p><p>本人现年三十四岁。</p><div><img src="../Images/001.jpg"/></div><p>下雨了。</p>'),
    p('S001', '<p>第一话</p><p>「难道是：异世界」</p><p>恢复意识时。</p>'),
    p('S013', '<div><img src="../Images/011.jpg"/></div>'),
  ]
}
const WUZHI_TOC = () =>
  readNcx(
    ncx([
      ['封面', 'Text/cover.xhtml'],
      ['制作信息', 'Text/message.xhtml'],
      ['彩页', 'Text/Illus1.xhtml'],
      ['目录', 'Text/contents.xhtml'],
      ['第一章　幼年期', 'Text/Chapter1.xhtml', [['序章', 'Text/S000.xhtml'], ['第一话　「难道是：异世界」', 'Text/S001.xhtml'], ['人物设定草案', 'Text/S013.xhtml']]],
    ]),
    'OEBPS/toc.ncx',
  )

describe('buildChapters', () => {
  it('按目录切：第一个像章节标题的项之前并成"开头"；只有标题的卷首页不要；只有图的章留着', () => {
    const { chapters, imagePaths } = buildChapters(wuzhiPages(), WUZHI_TOC(), () => true)
    expect(chapters.map((c) => [c.index, c.title, c.isPreface])).toEqual([
      [0, '开头', true],
      [1, '序章', false],
      [2, '第一话　「难道是：异世界」', false],
      [3, '人物设定草案', false],
    ])
    expect(chapters[0]!.text).toBe([IMG(0), '制作信息', '录入：kid', IMG(1), '目录', '序章', '第一话'].join('\n'))
    expect(imagePaths).toEqual(['OEBPS/Images/cover.jpg', 'OEBPS/Images/co1.jpg', 'OEBPS/Images/001.jpg', 'OEBPS/Images/011.jpg'])
  })

  it('每章开头和章节名重复的段落去掉（标题分成两段写的也算）；插图在原位', () => {
    const { chapters } = buildChapters(wuzhiPages(), WUZHI_TOC(), () => true)
    expect(chapters[1]!.text).toBe(['本人现年三十四岁。', IMG(2), '下雨了。'].join('\n'))
    expect(chapters[2]!.text).toBe('恢复意识时。')
    expect(chapters[3]!.text).toBe(IMG(3))
  })

  it('不能用的图（书里没有、格式认不出）不发，也不占编号', () => {
    const { chapters, imagePaths } = buildChapters(wuzhiPages(), WUZHI_TOC(), (path) => !path.endsWith('001.jpg'))
    expect(chapters[1]!.text).toBe(['本人现年三十四岁。', '下雨了。'].join('\n'))
    expect(imagePaths).toEqual(['OEBPS/Images/cover.jpg', 'OEBPS/Images/co1.jpg', 'OEBPS/Images/011.jpg'])
  })

  it('卷下面套着章：章节名前面加卷名；已经带卷号的不加', () => {
    const pages: SpinePage[] = ['a', 'b', 'c'].map((n) => ({ path: `${n}.xhtml`, content: readPage(page(`<p>${n}的正文。</p>`)) }))
    const toc = readNcx(ncx([['第一卷 少年', 'a.xhtml', [['第一章 出发', 'a.xhtml'], ['第一卷 第二章 远行', 'b.xhtml']]], ['第二卷', 'c.xhtml', [['第一章 归来', 'c.xhtml']]]]), 'toc.ncx')
    expect(buildChapters(pages, toc, () => true).chapters.map((c) => c.title)).toEqual(['第一卷 少年 第一章 出发', '第一卷 第二章 远行', '第二卷 第一章 归来'])
  })

  it('目录指向网页里的 #位置：一个网页切成几章', () => {
    const pages: SpinePage[] = [{ path: 'all.xhtml', content: readPage(page('<h2 id="c1">第一章</h2><p>甲。</p><h2 id="c2">第二章</h2><p>乙。</p>')) }]
    const toc = readNcx(ncx([['第一章', 'all.xhtml#c1'], ['第二章', 'all.xhtml#c2']]), 'toc.ncx')
    expect(buildChapters(pages, toc, () => true).chapters.map((c) => [c.title, c.text])).toEqual([
      ['第一章', '甲。'],
      ['第二章', '乙。'],
    ])
  })

  it('目录里没有像章节标题的：只把最前面的"封面""目录"这类并进开头', () => {
    const pages: SpinePage[] = ['cover', 'toc', 'a', 'b'].map((n) => ({ path: `${n}.xhtml`, content: readPage(page(`<p>${n}。</p>`)) }))
    const toc = readNcx(ncx([['封面', 'cover.xhtml'], ['目 录', 'toc.xhtml'], ['雨夜', 'a.xhtml'], ['Chapter 2', 'b.xhtml']]), 'toc.ncx')
    expect(buildChapters(pages, toc, () => true).chapters.map((c) => [c.title, c.isPreface])).toEqual([
      ['开头', true],
      ['雨夜', false],
      ['Chapter 2', false],
    ])
  })

  it('没有目录（或者切不出两章）：全书连起来按 txt 的规则切', () => {
    const pages: SpinePage[] = [{ path: 'all.xhtml', content: readPage(page('<p>书名</p><p>第一章 甲</p><p>甲。</p><p>第二章 乙</p><p>乙。</p>')) }]
    expect(buildChapters(pages, [], () => true).chapters.map((c) => c.title)).toEqual(['开头', '第一章 甲', '第二章 乙'])
  })
})

describe('readEpub', () => {
  const basic = (extra: Record<string, string | Uint8Array> = {}, items = [{ id: 'ncx', href: 'toc.ncx', type: 'application/x-dtbncx+xml' }]) =>
    zipEpub({
      'OEBPS/content.opf': opf([...items, { id: 'c1', href: 'Text/c1.xhtml' }, { id: 'c2', href: 'Text/c2.xhtml' }, { id: 'i1', href: 'Images/1.png', type: 'image/png' }], ['c1', 'c2'], 'ncx'),
      'OEBPS/toc.ncx': ncx([['第一章 出发', 'Text/c1.xhtml'], ['第二章 远行', 'Text/c2.xhtml']]),
      'OEBPS/Text/c1.xhtml': page('<h1>第一章 出发</h1><p>甲。</p><p><img src="../Images/1.png"/></p><p>乙<img src="../Images/1.png"/>。</p>'),
      'OEBPS/Text/c2.xhtml': page('<p>丙。</p>'),
      'OEBPS/Images/1.png': png(640, 960),
      ...extra,
    })

  it('EPUB2：按 toc.ncx 切章，插图带编号、类型、宽高和内容', () => {
    const book = readEpub(basic())
    expect(book.chapters.map((c) => [c.title, c.text])).toEqual([
      ['第一章 出发', ['甲。', IMG(0), '乙。'].join('\n')],
      ['第二章 远行', '丙。'],
    ])
    expect(book.images).toHaveLength(1)
    expect(book.images[0]).toMatchObject({ no: 0, type: 'image/png', width: 640, height: 960 })
    expect(book.images[0]!.data).toEqual(png(640, 960))
  })

  it('EPUB3：有目录页就用目录页', () => {
    const bytes = zipEpub({
      'OEBPS/content.opf': opf([{ id: 'nav', href: 'nav.xhtml', properties: 'nav' }, { id: 'a', href: 'a.xhtml' }, { id: 'b', href: 'b.xhtml' }], ['nav', 'a', 'b']),
      'OEBPS/nav.xhtml': nav([['序章', 'a.xhtml'], ['终章', 'b.xhtml']]),
      'OEBPS/a.xhtml': page('<p>甲。</p>'),
      'OEBPS/b.xhtml': page('<p>乙。</p>'),
    })
    expect(readEpub(bytes).chapters.map((c) => [c.title, c.isPreface])).toEqual([
      ['开头', true],
      ['序章', false],
      ['终章', false],
    ])
  })

  it('网页写着 UTF-8 其实是 GBK，也能读对', () => {
    const head = new TextEncoder().encode('<?xml version="1.0" encoding="utf-8"?><html><body><p>')
    const tail = new TextEncoder().encode('</p></body></html>')
    // "你好。"的 GBK 编码
    const gbkPage = new Uint8Array([...head, 0xc4, 0xe3, 0xba, 0xc3, 0xa1, 0xa3, ...tail])
    expect(readEpub(basic({ 'OEBPS/Text/c2.xhtml': gbkPage })).chapters[1]!.text).toBe('你好。')
  })

  it('正文加了密：防复制保护；只给字体加密的照常读', () => {
    const enc = (uri: string) => `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><EncryptedData><CipherData><CipherReference URI="${uri}"/></CipherData></EncryptedData></encryption>`
    expect(reasonOf(() => readEpub(basic({ 'META-INF/encryption.xml': enc('OEBPS/Text/c1.xhtml') })))).toBe('drm')
    expect(reasonOf(() => readEpub(basic({ 'META-INF/encryption.xml': enc('OEBPS/Fonts/a.ttf') })))).toBeUndefined()
  })

  it('坏了的、没有清单文件的、全是图的给出原因', () => {
    expect(reasonOf(() => readEpub(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3])))).toBe('badEpub')
    expect(reasonOf(() => readEpub(zipEpub({ 'OEBPS/a.xhtml': page('<p>甲</p>') })))).toBe('badEpub')
    const comic = zipEpub({
      'OEBPS/content.opf': opf([{ id: 'a', href: 'a.xhtml' }, { id: 'i', href: '1.png', type: 'image/png' }], ['a']),
      'OEBPS/a.xhtml': page('<div><img src="1.png"/></div>'),
      'OEBPS/1.png': png(10, 10),
    })
    expect(reasonOf(() => readEpub(comic))).toBe('noText')
  })

  it('超过 100MB 不导入', () => {
    const big = new Uint8Array(MAX_EPUB_BYTES + 1)
    big.set([0x50, 0x4b, 0x03, 0x04])
    expect(reasonOf(() => readEpub(big))).toBe('tooLarge')
  })

  it('prepareImport 认出 zip 就按 epub 读，插图一起带出来；txt 不受影响', () => {
    const bytes = basic()
    expect(isZip(bytes)).toBe(true)
    const book = prepareImport(bytes)
    expect(book.chapters.map((c) => [c.title, c.batchCount])).toEqual([
      ['第一章 出发', 1],
      ['第二章 远行', 1],
    ])
    expect(book.images.map((i) => i.no)).toEqual([0])
    expect(isZip(new TextEncoder().encode('第一章'))).toBe(false)
  })
})
