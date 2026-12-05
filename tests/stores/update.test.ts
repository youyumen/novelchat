import { describe, expect, it } from 'vitest'
import type { Installer } from '../../src/platform/apkInstaller'
import { makeUpdate, type UpdateDeps } from '../../src/stores/update'

/** GitHub /releases 里的一项 */
function release(tag: string) {
  const v = tag.slice(1)
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    body: `- ${v} 的说明`,
    assets: [{ name: `workbench-${v}.apk`, size: 100, browser_download_url: `https://example.com/${v}.apk` }],
  }
}

class FakeInstaller implements Installer {
  downloads: { url: string; size: number; sha256: string | null }[] = []
  installed: string[] = []
  allowed = true
  failDownload = false
  /** 下载停在这里，直到 finish() */
  private finish: (() => void) | null = null
  progress: ((received: number, total: number) => void) | null = null

  download(apk: { url: string; size: number; sha256: string | null }, onProgress: (received: number, total: number) => void) {
    this.downloads.push(apk)
    this.progress = onProgress
    return new Promise<string>((resolve, reject) => {
      this.finish = () => (this.failDownload ? reject(new Error('断网')) : resolve(`/cache/updates/update.apk`))
    })
  }
  done() {
    this.finish?.()
  }
  async canInstall() {
    return this.allowed
  }
  async openInstallSettings() {}
  async install(path: string) {
    this.installed.push(path)
  }
}

function setup(over: Partial<UpdateDeps> = {}) {
  let releases: unknown = [release('v1.0.1'), release('v1.0.0')]
  let failFetch = false
  const installer = new FakeInstaller()
  const update = makeUpdate({
    current: '1.0.0',
    native: true,
    fetchReleases: async () => {
      if (failFetch) throw new Error('断网')
      return releases
    },
    installer,
    ...over,
  })
  return {
    update,
    installer,
    setReleases: (r: unknown) => (releases = r),
    setFailFetch: (f: boolean) => (failFetch = f),
  }
}

const tick = () => new Promise((r) => setTimeout(r, 0))

describe('update store', () => {
  it('查到比现在新的：hasNew 为真，phase 是 ready', async () => {
    const { update } = setup()
    expect(await update.check()).toBe('ok')
    expect(update.hasNew.value).toBe(true)
    expect(update.result.value?.latest?.version).toBe('1.0.1')
    expect(update.phase.value).toBe('ready')
    expect(update.checkFailed.value).toBe(false)
  })

  it('最新的就是现在这个：hasNew 为假', async () => {
    const { update } = setup({ current: '1.0.1' })
    await update.check()
    expect(update.hasNew.value).toBe(false)
  })

  it('查的时候出错或者数据不对：返回 false，checkFailed 为真，原来查到的还在', async () => {
    const { update, setFailFetch, setReleases } = setup()
    await update.check()
    setFailFetch(true)
    expect(await update.check()).toBe('failed')
    expect(update.checkFailed.value).toBe(true)
    expect(update.result.value?.latest?.version).toBe('1.0.1')
    expect(update.phase.value).toBe('ready')

    setFailFetch(false)
    setReleases({ message: 'API rate limit exceeded' })
    expect(await update.check()).toBe('failed')

    const fresh = setup()
    fresh.setFailFetch(true)
    await fresh.update.check()
    expect(fresh.update.phase.value).toBe('idle')
  })

  it('下载：进度跟着变，下好以后 phase 是 downloaded', async () => {
    const { update, installer } = setup()
    await update.check()
    const done = update.download()
    await tick()
    expect(update.phase.value).toBe('downloading')
    expect(installer.downloads).toEqual([{ url: 'https://example.com/1.0.1.apk', size: 100, sha256: null }])
    installer.progress!(45, 100)
    expect(update.percent.value).toBe(45)
    installer.done()
    expect(await done).toBe('done')
    expect(update.phase.value).toBe('downloaded')
    expect(update.apkPath.value).toBe('/cache/updates/update.apk')
  })

  it('下载失败：返回 failed，phase 回到 ready', async () => {
    const { update, installer } = setup()
    await update.check()
    installer.failDownload = true
    const done = update.download()
    await tick()
    installer.done()
    expect(await done).toBe('failed')
    expect(update.phase.value).toBe('ready')
    expect(update.apkPath.value).toBeNull()
  })

  it('不在安卓上、或者没有新版本：download 什么都不做', async () => {
    const web = setup({ native: false })
    await web.update.check()
    expect(await web.update.download()).toBe('skipped')
    expect(web.installer.downloads).toHaveLength(0)

    const latest = setup({ current: '1.0.1' })
    await latest.update.check()
    expect(await latest.update.download()).toBe('skipped')
    expect(latest.installer.downloads).toHaveLength(0)
  })

  it('安装：没有权限先要权限，有权限交给系统', async () => {
    const { update, installer } = setup()
    await update.check()
    const done = update.download()
    await tick()
    installer.done()
    await done

    installer.allowed = false
    expect(await update.install()).toBe('need-permission')
    expect(installer.installed).toHaveLength(0)

    installer.allowed = true
    expect(await update.install()).toBe('started')
    expect(installer.installed).toEqual(['/cache/updates/update.apk'])
  })

  it('还没下好就点安装：failed', async () => {
    const { update } = setup()
    await update.check()
    expect(await update.install()).toBe('failed')
  })

  it('下载中再查不动；下好以后再查到同一个版本，还是 downloaded', async () => {
    const { update, installer, setReleases } = setup()
    await update.check()
    const done = update.download()
    await tick()
    setReleases([release('v1.0.2')])
    expect(await update.check()).toBe('busy')
    expect(update.phase.value).toBe('downloading')
    expect(update.result.value?.latest?.version).toBe('1.0.1')
    installer.done()
    await done

    setReleases([release('v1.0.1')])
    await update.check()
    expect(update.phase.value).toBe('downloaded')

    setReleases([release('v1.0.2')])
    await update.check()
    expect(update.phase.value).toBe('ready')
  })
})
