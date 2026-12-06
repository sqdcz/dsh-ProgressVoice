import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const voices = Object.freeze({
  huihui: { windows: 'Microsoft Huihui', label: '慧慧（女声）' },
  yaoyao: { windows: 'Microsoft Yaoyao', label: '瑶瑶（女声）' },
  kangkang: { windows: 'Microsoft Kangkang', label: '康康（男声）' },
  huayan: { label: '华妍（本地神经网络）' },
})

export function createSpeaker() {
  const script = readFileSync(new URL('./speak.ps1', import.meta.url), 'utf8')
  const encoded = Buffer.from(script, 'utf16le').toString('base64')
  const powershell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  let active
  let pendingProgress
  let pendingNotice
  let lastError
  let disposed = false

  async function play(text, settings, signal) {
    if (process.platform !== 'win32') throw new Error('此版本的语音播报需要 Windows。')
    const voice = voices[settings.voice]
    const neural = !voice.windows
    let executable = powershell
    let args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded]
    let env = process.env
    if (neural) {
      const home = join(process.env.LOCALAPPDATA, 'DSHProgressVoice')
      const runtime = join(home, 'runtime.json')
      if (!existsSync(runtime)) throw new Error('华妍尚未安装。请按插件 README 安装本地神经语音。')
      const { python, model, packages } = JSON.parse(readFileSync(runtime, 'utf8').replace(/^\uFEFF/, ''))
      executable = python
      args = [fileURLToPath(new URL('./neural.py', import.meta.url)), model]
      env = { ...process.env, PYTHONPATH: packages, PYTHONNOUSERSITE: '1' }
    }
    return new Promise((resolve, reject) => {
      signal.throwIfAborted()
      const child = spawn(executable, args, {
        env,
        windowsHide: true,
        stdio: ['pipe', 'ignore', 'ignore'],
        signal,
        timeout: 25000,
      })
      let processError
      child.once('error', (error) => { processError = error })
      child.once('close', (code) => {
        if (processError) reject(processError)
        else if (code === 0) resolve()
        else reject(new Error(`${neural ? '华妍神经语音' : 'Windows 语音'}播放失败（退出状态 ${code ?? '超时或取消'}）。请检查音频输出和语音安装。`))
      })
      child.stdin.on('error', () => {})
      child.stdin.end(JSON.stringify({
        text,
        voice: voices[settings.voice].windows,
        rate: settings.speed / 100,
        volume: settings.volume / 100,
      }), 'utf8')
    })
  }

  function start(text, settings, signal) {
    const playback = new AbortController()
    active = playback
    const combined = signal ? AbortSignal.any([playback.signal, signal]) : playback.signal
    return play(text, settings, combined).then(() => {
      lastError = undefined
    }, (error) => {
      if (!combined.aborted) lastError = error.message
      throw error
    }).finally(() => {
      active = undefined
      drain()
    })
  }

  function drain() {
    if (disposed || active) return
    const item = pendingNotice ?? pendingProgress
    if (!item) return
    if (pendingNotice) pendingNotice = undefined
    else pendingProgress = undefined
    if (Date.now() > item.expires) return drain()
    void start(item.text, item.settings).catch(() => {})
  }

  function stop() {
    pendingProgress = undefined
    pendingNotice = undefined
    active?.abort()
  }

  return {
    enqueue(text, settings, notice = false) {
      if (settings.volume === 0) return
      const item = { text, settings, expires: Date.now() + 20000 }
      if (notice) {
        pendingProgress = undefined
        pendingNotice = item
      } else {
        pendingProgress = item
      }
      drain()
    },
    async preview(text, settings, signal) {
      if (settings.volume === 0) throw new Error('当前音量为零。请先调高音量。')
      if (active) throw new Error('正在播报，请稍后再试听。')
      await start(text, settings, signal)
    },
    get lastError() { return lastError },
    stop,
    dispose() {
      disposed = true
      stop()
    },
  }
}
