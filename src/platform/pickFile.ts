/**
 * 选一个 txt 文件（⊕ → 发起群聊）。用一个看不见的 <input type="file">；
 * 选好了给 File，取消了给 null（浏览器支持 cancel 事件时）。
 */
export function pickTxtFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.txt,text/plain'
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
