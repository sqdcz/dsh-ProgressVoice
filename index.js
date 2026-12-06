import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createSpeaker, voices } from './speech.js'

const { default: z } = await import('@deepseek-ai/schemastery').catch((error) => {
  // DSH local-directory installs can be links without a private node_modules.
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
  const installDir = process.env.DSH_INSTALL_DIR
    ?? join(dirname(process.execPath), 'resources', 'app.asar', 'dsh')
  const installedRequire = createRequire(join(installDir, 'package.json'))
  const schemaRoot = dirname(installedRequire.resolve('@deepseek-ai/schemastery/package.json'))
  return import(pathToFileURL(join(schemaRoot, 'lib', 'index.mjs')).href)
})

export const inject = ['commands', 'configEditor']
export const Config = z.object({
  sessionId: z.string().default('').volatile(),
  allConversations: z.boolean().default(false).volatile(),
  paused: z.boolean().default(false).volatile(),
  voice: z.union(Object.keys(voices)).default('yaoyao').volatile(),
  speed: z.number().min(75).max(150).step(1).default(100).volatile(),
  volume: z.number().min(0).max(100).step(1).default(65).volatile(),
})

const turnNotices = {
  completed: '这一轮任务完成了。',
  error: '这一轮任务遇到了错误，请查看聊天。',
  blocked: '这一轮任务暂停了，请查看聊天。',
  'max-tokens': '这一轮任务达到输出上限，请查看聊天。',
}

const help = [
  '`/progress-voice on` 在当前会话开启播报',
  '`/progress-voice all` 一键开启所有对话的播报',
  '`/progress-voice off` 暂停当前播报范围',
  '`/progress-voice preview [音色]` 试听当前或指定音色',
  '`/progress-voice voice <音色>` 切换音色',
  '`/progress-voice speed <75–150>` 调整语速（100 为正常）',
  '`/progress-voice volume <0–100>` 调整音量',
  '可用音色 ' + Object.entries(voices).map(([key, voice]) => `\`${key}\` ${voice.label}`).join('、'),
].join('\n\n')

function progressText({ message, interrupted }) {
  if (interrupted || !message.content.some((block) => block.type === 'tool-call')) return ''
  const text = message.content.filter((block) => block.type === 'text').map((block) => block.text).join(' ')
    .replace(/^[ \t]*(?:```+|~~~+)[^\r\n]*[\r\n][\s\S]*?^[ \t]*(?:```+|~~~+)[^\r\n]*$/gm, ' ')
    .replace(/^[ \t]*(?:```+|~~~+)[\s\S]*$/m, ' ')
    .replace(/`+[^`\r\n]*`+/g, ' ')
    .replace(/!?\[([^\]\n]*)\]\([^\n)]*\)/g, '$1')
    .replace(/https?:\/\/[^\s<>，。！？）]+/gi, ' ')
    .replace(/^[ \t]*(?:#{1,6}|>|[-*+] |\d+[.)] )\s*/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= 220) return text
  const prefix = Array.from(text).slice(0, 220).join('')
  const sentenceEnd = Math.max(...Array.from(prefix.matchAll(/[。！？!?]|\.(?=\s)/g), (match) => match.index))
  return sentenceEnd >= 30 ? prefix.slice(0, sentenceEnd + 1) : `${prefix}……`
}

export function apply(ctx, config) {
  const speaker = createSpeaker()
  const entry = ctx.fiber.entry
  const settings = () => ({ voice: config.voice.get(), speed: config.speed.get(), volume: config.volume.get() })
  const save = (patch) => ctx.configEditor.edit(entry, (current) => ({ ...current, ...patch }))
  const isEnabled = (id) => Boolean(id) && (config.allConversations.get() || config.sessionId.get() === id)

  ctx.effect(() => () => speaker.dispose())
  ctx.on('settings/document-updated', (namespace) => {
    if (namespace === 'progress-voice' && (config.paused.get() || config.volume.get() === 0)) speaker.stop()
  })
  ctx.on('session/event', (session, event) => {
    if (config.paused.get() || !isEnabled(session.id)) return
    if (event.type === 'assistant/message') {
      const text = progressText(event.data)
      if (text) speaker.enqueue(text, settings())
    }
    if (event.type === 'turn/end') {
      const notice = turnNotices[event.data.reason.kind]
      if (notice) speaker.enqueue(notice, settings(), true)
    }
  })
  function announceQuestion(request, next) {
    if (!config.paused.get() && isEnabled(request.agent?.id) && !request.signal?.aborted) {
      speaker.enqueue('这一步需要你确认，请查看聊天。', settings(), true)
    }
    return next()
  }
  ctx.on('user-questions/request', announceQuestion)
  ctx.on('approval/request', announceQuestion)

  ctx.effect(() => ctx.commands.register({
    name: 'progress-voice',
    description: '进度朗读 · 开关、试听和选择音色',
    input: { hint: 'on / all / off / preview / voice / speed / volume' },
    async handler({ agent, rawInput, signal }) {
      const [action = '', value, ...extra] = rawInput.trim().toLowerCase().split(/\s+/)
      const success = (text) => ({ kind: 'success', text })
      const failure = (text) => ({ kind: 'error', text })
      if (extra.length > 0 || (value !== undefined && ['', 'status', 'help', 'on', 'all', 'off'].includes(action))) {
        return failure('参数过多。输入 `/progress-voice` 查看用法。')
      }
      try {
        switch (action) {
          case '':
          case 'status':
          case 'help': {
            const current = settings()
            const state = isEnabled(agent.id) ? (config.paused.get() ? '已暂停' : '已开启') : '未开启'
            const otherSession = config.sessionId.get() && !isEnabled(agent.id)
              ? '\n\n另一个会话已选为播报对象。用 `/progress-voice on` 切换到这里。'
              : ''
            const error = speaker.lastError ? `\n\n最近播放状态：${speaker.lastError}` : ''
            const scope = config.allConversations.get() ? '全部对话' : '当前会话'
            return success(`${scope}${state}。${voices[current.voice].label}，语速 ${current.speed}，音量 ${current.volume}。${otherSession}${error}\n\n${help}`)
          }
          case 'all':
          case 'on':
            await save({ sessionId: agent.id, allConversations: action === 'all', paused: false })
            speaker.stop()
            return success(action === 'all' ? '已开启全部对话播报。' : '已开启当前会话播报。')
          case 'off':
            if (!isEnabled(agent.id)) {
              return success(config.sessionId.get() ? '本会话未开启播报。可在设置中暂停另一个会话的播报。' : '本会话未开启播报。')
            }
            await save({ paused: true })
            speaker.stop()
            return success('已暂停进度朗读，可以在设置中恢复。')
          case 'preview':
          case 'voice': {
            const voice = value ?? settings().voice
            if (!Object.hasOwn(voices, voice)) return failure(`没有这个音色。可用音色：${Object.keys(voices).join('、')}。`)
            if (action === 'preview') {
              await speaker.preview('你好，我是你的进度播报助手。任务有新进展时，我会用这把声音告诉你。', { ...settings(), voice }, signal)
              return success(`已播放${voices[voice].label}的试听。`)
            }
            if (!value) return success(`当前音色为 ${voices[voice].label}。${help}`)
            await save({ voice })
            return success(`音色已切换为 ${voices[voice].label}。输入 \`/progress-voice preview\` 试听。`)
          }
          case 'speed':
          case 'volume': {
            const [min, max, label] = action === 'speed' ? [75, 150, '语速'] : [0, 100, '音量']
            const number = Number(value)
            if (!/^\d+$/.test(value ?? '') || number < min || number > max) return failure(`${label}需要填写 ${min} 至 ${max} 之间的整数。`)
            await save({ [action]: number })
            if (action === 'volume' && number === 0) speaker.stop()
            return success(`${label}已设为 ${number}。`)
          }
          default:
            return failure('无法识别该操作。输入 `/progress-voice` 查看用法。')
        }
      } catch (error) {
        return failure(error instanceof Error ? error.message : String(error))
      }
    },
  }))
}
