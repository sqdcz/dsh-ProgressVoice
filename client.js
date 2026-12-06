window.__ModuleLoader__.load({
  id: '@local/dsh-progress-voice',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ns = 'progress-voice'
    const dictionaries = {
      zh: {
        title: '进度朗读', description: '从这台 Windows 电脑播放任务进度和完成提示。',
        playback: '自动播报', allConversations: '播报全部对话', allHint: '此开关会立即保存，并开启全部对话播报。', voice: '普通话音色', speed: '语速（%）', volume: '音量（%）',
        preview: '试听', testing: '正在试听…', save: '保存', saving: '正在保存…', saved: '已保存。',
        sent: '试听已发送，播放结果会显示在对应会话中。',
        previewHint: '试听使用所选音色和已保存的语速、音量。',
        switchChat: '要切换播报会话，请在目标聊天中输入 /progress-voice on。',
        speedRange: '范围 75–150，100 为正常语速。', volumeRange: '范围 0–100，0 为静音。',
        selectChat: '请先在聊天中输入 /progress-voice on，选择要播报的会话。',
        closeChat: '请先打开已选择的会话，再回来试听。',
        unavailable: '暂时无法读取播报设置。', loading: '正在加载…',
        rejected: '设置保存失败，请重试。', previewFailed: '试听请求失败，请查看会话。',
        huihui: '慧慧（女声）', yaoyao: '瑶瑶（女声）', kangkang: '康康（男声）', huayan: '华妍（本地神经网络，需安装模型）',
      },
      en: {
        title: 'Progress voice', description: 'Play task progress and completion notices on this Windows computer.',
        playback: 'Automatic speech', allConversations: 'Read all conversations', allHint: 'This switch saves immediately and enables speech for all chats.', voice: 'Mandarin voice', speed: 'Speed (%)', volume: 'Volume (%)',
        preview: 'Preview', testing: 'Playing preview…', save: 'Save', saving: 'Saving…', saved: 'Saved.',
        sent: 'Preview requested. See the selected chat for the playback result.',
        previewHint: 'Preview uses the selected voice and saved speed and volume.',
        switchChat: 'To switch chats, enter /progress-voice on in the chat you want to hear.',
        speedRange: '75–150. Normal speed is 100.', volumeRange: '0–100. Use 0 to mute.',
        selectChat: 'Enter /progress-voice on in the chat you want to hear.',
        closeChat: 'Open the selected chat before previewing.',
        unavailable: 'Speech settings are unavailable.', loading: 'Loading…',
        rejected: 'Could not save settings. Try again.', previewFailed: 'Could not request the preview. Check the chat.',
        huihui: 'Huihui (female)', yaoyao: 'Yaoyao (female)', kangkang: 'Kangkang (male)', huayan: 'Huayan (local neural, model required)',
      },
    }
    const voiceIds = ['yaoyao', 'huihui', 'kangkang', 'huayan']
    const control = {
      background: 'var(--dsw-alias-bg-base)', color: 'inherit', font: 'inherit',
      border: '1px solid var(--dsw-alias-border-base, currentColor)', borderRadius: 8, padding: '6px 10px',
    }
    const row = { display: 'flex', gap: 12, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }

    return {
      inject: ['slots', 'locale', 'configForms', 'sessions'],
      apply(ctx) {
        const locale = ctx.get('locale')
        const slots = ctx.get('slots')
        const sessions = ctx.get('sessions')
        const form = ctx.get('configForms').get(ns)
        ctx.effect(() => {
          const dispose = Object.entries(dictionaries).map(([id, dictionary]) => locale.register(ns, id, dictionary))
          return () => dispose.forEach((fn) => fn())
        })
        const t = locale.bind(ns)

        function VoiceSettings() {
          React.useSyncExternalStore((fn) => locale.subscribe(fn), () => locale.getSnapshot())
          const { status, value, writable } = React.useSyncExternalStore(
            (fn) => form.subscribe(fn), () => form.getSnapshot(),
          )
          const [draft, setDraft] = React.useState({})
          const [busy, setBusy] = React.useState('')
          const [feedback, setFeedback] = React.useState('')
          if (status !== 'ready' || !value) return h('p', { role: 'status' }, t(status === 'loading' ? 'loading' : 'unavailable'))

          const fields = { ...value, ...draft }
          const dirty = Object.keys(draft).some((key) => draft[key] !== value[key])
          const disabled = !writable || Boolean(busy)
          const valid = Number.isInteger(fields.speed) && fields.speed >= 75 && fields.speed <= 150
            && Number.isInteger(fields.volume) && fields.volume >= 0 && fields.volume <= 100
          function edit(key, next) {
            setDraft((previous) => ({ ...previous, [key]: next }))
            setFeedback('')
          }
          async function save(event) {
            event.preventDefault()
            if (disabled || !valid || !dirty) return
            setBusy('saving')
            setFeedback('')
            try {
              const ops = Object.entries(draft).filter(([key, next]) => next !== value[key])
                .map(([key, next]) => ({ op: 'set', path: [key], value: next }))
              const saved = await form.mutate(ops)
              setFeedback(saved ? 'saved' : 'rejected')
              if (saved) setDraft({})
            } catch {
              setFeedback('rejected')
            } finally {
              setBusy('')
            }
          }
          async function setAll(enabled) {
            setBusy('saving')
            setFeedback('')
            try {
              const changes = [{ op: 'set', path: ['allConversations'], value: enabled }]
              if (enabled) changes.push({ op: 'set', path: ['paused'], value: false })
              const saved = await form.mutate(changes)
              if (saved && enabled) setDraft((previous) => {
                const { paused, ...rest } = previous
                return rest
              })
              setFeedback(saved ? 'saved' : 'rejected')
            } catch {
              setFeedback('rejected')
            } finally {
              setBusy('')
            }
          }
          async function preview() {
            const chat = value.sessionId && sessions.binding(value.sessionId)?.session
            if (!chat) return setFeedback(value.sessionId ? 'closeChat' : 'selectChat')
            setBusy('testing')
            setFeedback('')
            try {
              const result = await chat.command(`/progress-voice preview ${fields.voice}`)
              setFeedback(result.ok && result.value.matched ? 'sent' : 'previewFailed')
            } catch {
              setFeedback('previewFailed')
            } finally {
              setBusy('')
            }
          }
          const numberRow = (key, min, max) => h('label', { style: row },
            h('span', null, t(key), h('small', { id: `${ns}-${key}-range`, style: { display: 'block' } }, t(`${key}Range`))),
            h('input', {
              type: 'number', min, max, step: 1, required: true, disabled,
              'aria-describedby': `${ns}-${key}-range`,
              value: fields[key], style: { ...control, width: 84 },
              onChange: (event) => edit(key, event.target.value === '' ? '' : event.target.valueAsNumber),
            }))
          return h('section', { style: { padding: '20px 24px', maxWidth: 560 } },
            h('h2', { style: { margin: '0 0 8px', fontSize: '1.25em' } }, t('title')),
            h('p', { style: { margin: '0 0 20px' } }, t('description')),
            h('form', { onSubmit: save, style: { display: 'grid', gap: 14 } },
              h('label', { style: row }, t('allConversations'), h('input', {
                type: 'checkbox', role: 'switch', checked: Boolean(value.allConversations), disabled,
                'aria-describedby': 'progress-voice-all-hint',
                onChange: (event) => { void setAll(event.target.checked) },
              })),
              h('small', { id: 'progress-voice-all-hint' }, t('allHint')),
              h('label', { style: row }, t('playback'), h('input', {
                type: 'checkbox', role: 'switch', checked: Boolean(value.sessionId || value.allConversations) && !fields.paused,
                disabled: disabled || !(value.sessionId || value.allConversations), onChange: (event) => edit('paused', !event.target.checked),
              })),
              h('small', null, t(value.sessionId ? 'switchChat' : 'selectChat')),
              h('label', { style: row }, t('voice'), h('select', {
                value: fields.voice, disabled, style: control, onChange: (event) => edit('voice', event.target.value),
              }, voiceIds.map((id) => h('option', { key: id, value: id }, t(id))))),
              numberRow('speed', 75, 150), numberRow('volume', 0, 100),
              h('div', { style: { display: 'flex', gap: 8 } },
                h('button', { type: 'button', style: control, disabled: Boolean(busy), onClick: preview }, t(busy === 'testing' ? 'testing' : 'preview')),
                h('button', { type: 'submit', style: control, disabled: disabled || !dirty || !valid }, t(busy === 'saving' ? 'saving' : 'save'))),
              h('small', null, t('previewHint')),
              h('div', { role: 'status', 'aria-live': 'polite' }, feedback ? t(feedback) : '')))
        }

        ctx.effect(() => slots.inject('settings.section', () => slots.register({
          name: 'settings.section', id: ns, order: 7, label: () => t('title'),
        }, VoiceSettings)))
      },
    }
  },
})
