/**
 * 一条命令发布新版本到 GitHub（计划 6）：
 *   npm run release -- patch "第一条说明" "第二条说明"      patch 也可以是 minor / major
 *   npx tsx scripts/release.ts patch "说明" --try           只试前几步（检查、测试、改版本号、打包、核对），然后把版本号改回去；不提交、不推送、不上传
 * 步骤：检查 → 测试和类型检查 → 改版本号 → 打包 apk → 核对 apk → 提交、打标签 → 推送 main 和标签 → 在 GitHub 上建发布、传 apk。
 * 要先装好 GitHub 命令行并登录：winget install --id GitHub.cli，然后 gh auth login。
 * 更新说明朋友也会看到，所以要自己写，不拿提交信息凑。
 */
import { spawnSync } from 'node:child_process'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bumpVersion, GITHUB_REPO, versionCode } from '../src/core/update'

const KINDS = ['major', 'minor', 'patch'] as const
type Kind = (typeof KINDS)[number]
const APK_DIR = 'android/app/build/outputs/apk/release'
const PUSH_TRIES = 5

/** 停下来，告诉用户为什么 */
class Stop extends Error {}

/** 跑 npm 命令，输出直接打到屏幕上。npm 在 Windows 上是 .cmd，要经过 shell 才能跑；这里只传固定的单词 */
function npm(...args: string[]): boolean {
  return spawnSync(`npm ${args.join(' ')}`, { stdio: 'inherit', shell: true }).status === 0
}

/** 跑 git / gh，输出直接打到屏幕上 */
function run(cmd: string, args: string[]): boolean {
  return spawnSync(cmd, args, { stdio: 'inherit' }).status === 0
}

/** 跑 git / gh，拿它的输出；失败（或者没装）给 null */
function read(cmd: string, args: string[]): string | null {
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  return r.status === 0 ? r.stdout.trimEnd() : null
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const step = (s: string): void => console.log(`\n== ${s}`)

/** 改 package.json 和 package-lock.json 里的版本号；返回原来的内容，用来改回去 */
function writeVersion(next: string): () => void {
  const pkg = readFileSync('package.json', 'utf8')
  const lock = readFileSync('package-lock.json', 'utf8')
  writeFileSync('package.json', pkg.replace(/("version":\s*")[^"]*(")/, `$1${next}$2`))
  const lockJson = JSON.parse(lock) as { version: string; packages: Record<string, { version?: string }> }
  lockJson.version = next
  lockJson.packages['']!.version = next
  writeFileSync('package-lock.json', `${JSON.stringify(lockJson, null, 2)}\n`)
  return () => {
    writeFileSync('package.json', pkg)
    writeFileSync('package-lock.json', lock)
  }
}

/** 读 Gradle 打包后的 output-metadata.json，核对版本号和签名，返回 apk 的路径 */
function checkApk(next: string): string {
  const meta = JSON.parse(readFileSync(join(APK_DIR, 'output-metadata.json'), 'utf8')) as {
    elements: { versionName: string; versionCode: number; outputFile: string }[]
  }
  const apk = meta.elements[0]
  if (!apk) throw new Stop('output-metadata.json 里没有 apk')
  if (apk.versionName !== next || apk.versionCode !== versionCode(next)) {
    throw new Stop(`apk 的版本号不对：${apk.versionName} / ${apk.versionCode}，应该是 ${next} / ${versionCode(next)}`)
  }
  if (apk.outputFile.includes('unsigned')) throw new Stop('apk 没签名：检查 android/keystore.properties')
  return join(APK_DIR, apk.outputFile)
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2)
  const tryOnly = argv.includes('--try')
  const [kind, ...rest] = argv.filter((a) => a !== '--try')
  const notes = rest.map((s) => s.trim()).filter((s) => s.length > 0)
  if (!KINDS.includes(kind as Kind) || notes.length === 0) {
    throw new Stop('用法：npm run release -- patch "第一条说明" "第二条说明"（patch 也可以是 minor / major）')
  }

  const current = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version
  const next = bumpVersion(current, kind as Kind)
  const tag = `v${next}`
  console.log(`发布 ${current} → ${next}${tryOnly ? '（只试，不发）' : ''}`)
  for (const n of notes) console.log(`  - ${n}`)

  step('检查（这时还什么都没改）')
  // 只试的时候，只跟真发布有关的问题（不在 main 上、有没提交的改动、gh 没装好）当提醒
  const problems: string[] = []
  const complain = (s: string, onlyForRelease: boolean): void => {
    if (tryOnly && onlyForRelease) console.log(`提醒：${s}`)
    else problems.push(s)
  }
  const branch = read('git', ['rev-parse', '--abbrev-ref', 'HEAD'])
  if (branch !== 'main') complain(`现在在 ${branch ?? '?'} 分支，要在 main 上发布`, true)
  const dirty = read('git', ['status', '--porcelain'])
  if (dirty !== '') complain(`有没提交的改动，先提交：\n${dirty ?? '（git status 出错）'}`, true)
  if (read('git', ['tag', '--list', tag])) complain(`标签 ${tag} 已经有了`, false)
  if (read('gh', ['--version']) === null) {
    complain('没找到 GitHub 命令行 gh。先装好再登录：winget install --id GitHub.cli，然后 gh auth login（装完要重开终端）', true)
  } else if (read('gh', ['auth', 'token']) === null) {
    complain('gh 还没登录：先运行 gh auth login', true)
  }
  if (problems.length > 0) throw new Stop(problems.join('\n'))

  step('测试和类型检查')
  if (!npm('test')) throw new Stop('测试没过')
  if (!npm('run', 'typecheck')) throw new Stop('类型检查没过')

  step(`改版本号 → ${next}`)
  const restore = writeVersion(next)
  let apkPath: string
  try {
    step('打包 apk')
    if (!npm('run', 'android:apk')) throw new Stop('打包失败')
    step('核对 apk')
    apkPath = checkApk(next)
    console.log(`${apkPath}：${next} / ${versionCode(next)}，已签名`)
  } catch (e) {
    restore()
    console.log('版本号已经改回去了')
    throw e
  }
  if (tryOnly) {
    restore()
    console.log(`\n试完了：前几步都没问题。版本号已经改回 ${current}，没有提交、推送、上传。`)
    return
  }

  step(`提交、打标签 ${tag}`)
  if (!run('git', ['add', 'package.json', 'package-lock.json']) || !run('git', ['commit', '-q', '-m', `chore: 发布 ${next}`])) {
    restore()
    throw new Stop('提交失败，版本号已经改回去了')
  }
  if (!run('git', ['tag', tag])) throw new Stop(`打标签失败。已经提交了"chore: 发布 ${next}"，手动运行：git tag ${tag}，再接着推送和发布`)

  const assetPath = join(APK_DIR, `workbench-${next}.apk`)
  copyFileSync(apkPath, assetPath)
  const notesPath = join(tmpdir(), `novelchat-${tag}-notes.md`)
  writeFileSync(notesPath, `${notes.map((n) => `- ${n}`).join('\n')}\n`)
  const createArgs = ['release', 'create', tag, assetPath, '--repo', GITHUB_REPO, '--title', next, '--notes-file', notesPath, '--verify-tag']
  const createCmd = `gh ${createArgs.map((a) => (/[\s\\]/.test(a) ? `"${a}"` : a)).join(' ')}`

  step('推送 main 和标签')
  let pushed = false
  for (let i = 1; i <= PUSH_TRIES && !pushed; i++) {
    if (i > 1) {
      console.log(`第 ${i} 次推送……`)
      await sleep(3000)
    }
    pushed = run('git', ['push', '--atomic', 'origin', 'main', `refs/tags/${tag}`])
  }
  if (!pushed) {
    throw new Stop(`推送失败（试了 ${PUSH_TRIES} 次）。已经提交、打好标签了，网络好了以后依次运行：\n  git push --atomic origin main refs/tags/${tag}\n  ${createCmd}`)
  }

  step('在 GitHub 上建发布、传 apk')
  if (!run('gh', createArgs)) {
    throw new Stop(
      [
        '建发布或者上传 apk 失败。先到 GitHub 的发布页看一眼：',
        `  - 没有 ${tag}：运行 ${createCmd}`,
        `  - 有 ${tag}，但没有 apk 或者还是草稿：运行 gh release upload ${tag} "${assetPath}" --repo ${GITHUB_REPO} --clobber，再运行 gh release edit ${tag} --repo ${GITHUB_REPO} --draft=false`,
      ].join('\n'),
    )
  }
  console.log(`\n发布好了：${next}。手机上打开 我 → 设置 → 关于工作台 → 版本更新，就能看到。`)
}

main().catch((e: unknown) => {
  console.error(`\n停下了：${e instanceof Error ? e.message : String(e)}`)
  process.exitCode = 1
})
