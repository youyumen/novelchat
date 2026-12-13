/**
 * 选一个文件。用一个看不见的 <input type="file">；
 * 选好了给 File，取消了给 null（浏览器支持 cancel 事件时）。
 */
function pickFile(accept?: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    if (accept) input.accept = accept
    input.style.display = 'none'
    const done = (file: File | null) => {
      input.remove()
      resolve(file)
    }
    input.addEventListener('change', () => done(input.files?.[0] ?? null))
    input.addEventListener('cancel', () => done(null))
    document.body.appendChild(input)
    input.click()
  })
}

/** 选一本书：txt 或 epub（⊕ → 发起群聊；epub 见计划 12） */
export const pickBookFile = (): Promise<File | null> => pickFile('.txt,.epub,text/plain,application/epub+zip')

/** 选任意文件（恢复备份，计划 10）：不限类型，有的手机认不出 .json */
export const pickAnyFile = (): Promise<File | null> => pickFile()

/** 选一张图片（换头像）：手机上打开相册 */
export const pickImageFile = (): Promise<File | null> => pickFile('image/*')
