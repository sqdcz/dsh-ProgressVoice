import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Config, apply } from '../index.js'

function setup() {
  let rawConfig = {}
  let config = Config(rawConfig)
  const ref = (key) => ({ get: () => config[key].get() })
  let handler
  const events = new Map()
  const cleanup = []
  const ctx = {
    fiber: { entry: {} },
    configEditor: {
      async edit(_entry, update) {
        rawConfig = update(rawConfig)
        config = Config(rawConfig)
      },
    },
    commands: { register(command) { handler = command.handler; return () => {} } },
    effect(effect) { cleanup.push(effect()) },
    on(event, listener) { events.set(event, listener) },
  }
  apply(ctx, Object.fromEntries(Object.keys(config).map((key) => [key, ref(key)])))
  return {
    command: (id, rawInput) => handler({ agent: { id }, rawInput }),
    values: () => Object.fromEntries(Object.entries(config).map(([key, value]) => [key, value.get()])),
    events,
    dispose: () => cleanup.forEach((fn) => fn()),
  }
}

test('scope commands persist off, single chat, all chats and pause', async (t) => {
  const app = setup()
  t.after(app.dispose)
  assert.equal(app.values().allConversations, false)
  assert.equal(app.values().sessionId, '')
  assert.equal((await app.command('first', 'on')).kind, 'success')
  assert.equal(app.values().sessionId, 'first')
  assert.equal(app.values().allConversations, false)
  assert.equal((await app.command('first', 'all')).kind, 'success')
  assert.equal(app.values().allConversations, true)
  assert.match((await app.command('second', 'status')).text, /^全部对话已开启/)
  assert.equal((await app.command('second', 'off')).kind, 'success')
  assert.equal(app.values().paused, true)
  assert.equal((await app.command('second', 'on')).kind, 'success')
  assert.equal(app.values().paused, false)
  assert.equal(app.values().allConversations, false)
  assert.equal(app.values().sessionId, 'second')
})

test('Huayan is valid and approval observers delegate to existing answerers', async (t) => {
  const app = setup()
  t.after(app.dispose)
  assert.equal((await app.command('first', 'voice huayan')).kind, 'success')
  assert.equal(app.values().voice, 'huayan')
  for (const event of ['approval/request', 'user-questions/request']) {
    const result = await app.events.get(event)({ agent: { id: 'first' } }, async () => 'existing answer')
    assert.equal(result, 'existing answer')
  }
})
