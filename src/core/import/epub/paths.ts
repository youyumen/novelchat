/** epub 里的路径：都相对压缩包根目录，用 / 分隔（计划 12） */

/** 文件所在的文件夹，带结尾的 /；在根目录是空的 */
export function dirOf(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash === -1 ? '' : path.slice(0, slash + 1)
}

/** 去掉 #位置 和 ?参数，%20 这类换回字 */
function cleanHref(href: string): string {
  const cut = href.search(/[#?]/)
  const raw = cut === -1 ? href : href.slice(0, cut)
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

/** href 里 # 后面的位置；没有就是 null */
export function fragmentOf(href: string): string | null {
  const hash = href.indexOf('#')
  if (hash === -1) return null
  const frag = href.slice(hash + 1)
  try {
    return frag === '' ? null : decodeURIComponent(frag)
  } catch {
    return frag
  }
}

/** 从 base 文件夹出发的相对地址换成压缩包里的路径（处理 ./ 和 ../）；网址、data: 这类返回 null */
export function resolvePath(baseDir: string, href: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return null
  const clean = cleanHref(href)
  const parts = (clean.startsWith('/') ? clean.slice(1) : baseDir + clean).split('/')
  const out: string[] = []
  for (const part of parts) {
    if (part === '' || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}
