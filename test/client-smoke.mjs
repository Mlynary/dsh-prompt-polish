// Contract test for the Client half: module shape, slot registration, the
// per-session streaming store, and its result handling. Runs without a browser.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

/** Evaluate client.js against the module loader and DOM doubles it expects. */
function boot() {
  let entry = null
  const styleNodes = []
  const document = {
    createElement() {
      return {
        dataset: {},
        textContent: '',
        remove() {},
      }
    },
    head: { appendChild(node) { styleNodes.push(node) } },
  }
  const window = {
    __ModuleLoader__: {
      load(loaded) {
        entry = loaded
      },
    },
  }
  new Function('window', 'document', 'setTimeout', 'clearTimeout', 'fetch', source)(
    window,
    document,
    setTimeout,
    clearTimeout,
    (...args) => globalThis.fetch(...args),
  )
  assert.ok(entry !== null, 'the module registers with the loader')
  return { entry, styleNodes }
}

/** The subset of React the plugin touches at registration time. */
const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  useSyncExternalStore: () => null,
  useEffect() {},
  useState(initial) {
    return [typeof initial === 'function' ? initial() : initial, () => {}]
  },
}

/** Capture what apply() registers on the Client slot service. */
function createCtx() {
  const injected = []
  const registrations = []
  const effects = []
  return {
    injected,
    registrations,
    effects,
    get(name) {
      if (name === 'sessions') return { binding: () => undefined }
      return undefined
    },
    effect(fn) {
      const dispose = fn()
      effects.push(dispose)
      return dispose
    },
    locale: {
      register() {
        return () => {}
      },
    },
    slots: {
      inject(name, callback) {
        injected.push(name)
        return callback()
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
}

/** Boot the module and return the shared polisher face. */
function createPolisher() {
  const { entry } = boot()
  const module = entry.factory(() => React)
  const ctx = createCtx()
  module.apply(ctx)
  return { ctx, polish: ctx.registrations[0].options.inject().polish }
}

const tests = []
const test = (name, fn) => tests.push({ name, fn })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Wait until one Session reaches a terminal status. */
async function settled(polish, sessionId, expected) {
  for (let i = 0; i < 200; i += 1) {
    const state = polish.get(sessionId)
    if (state !== null && state.status === expected) return state
    await sleep(10)
  }
  throw new Error(`session ${sessionId} never reached "${expected}"; last state: ${JSON.stringify(polish.get(sessionId))}`)
}

/** One NDJSON response carrying the given events. */
function ndjsonBody(events) {
  return new Response(events.map((event) => `${JSON.stringify(event)}\n`).join(''), {
    status: 200,
    headers: { 'content-type': 'application/x-ndjson' },
  })
}

/** A scripted successful answer. */
function answer(text, extra = []) {
  return async () => ndjsonBody([
    { type: 'meta', provider: 'p', model: 'm' },
    { type: 'delta', text },
    { type: 'done' },
    ...extra,
  ])
}

test('registers the trigger and the panel with their own ids', () => {
  const { entry, styleNodes } = boot()
  assert.equal(entry.id, 'dsh-prompt-polish')
  const module = entry.factory(() => React)
  assert.deepEqual(module.inject, ['slots', 'locale'])
  const ctx = createCtx()
  module.apply(ctx)

  assert.deepEqual(ctx.injected, ['conversation.input.left', 'conversation.input.dock'])
  assert.equal(ctx.registrations.length, 2)
  const [trigger, panel] = ctx.registrations
  assert.equal(trigger.options.name, 'conversation.input.left')
  assert.equal(trigger.options.id, 'prompt-polish')
  assert.equal(panel.options.name, 'conversation.input.dock')
  assert.equal(panel.options.id, 'prompt-polish-panel')
  for (const registration of ctx.registrations) {
    assert.equal(registration.options.locale, 'prompt-polish')
    assert.equal(typeof registration.component, 'function')
  }
  assert.equal(styleNodes.length, 1, 'one stylesheet is installed')
  assert.match(styleNodes[0].textContent, /--dsw-alias-brand-primary/)
  assert.ok(!styleNodes[0].textContent.includes('--dsh-'), 'only theme tokens, no private variables')

  const props = trigger.options.inject()
  assert.equal(typeof props.polish.run, 'function')
  assert.equal(props.polish, panel.options.inject().polish, 'both slots share one store')
})

test('streams deltas into one result and hides a wrapping fence', async () => {
  const { polish } = createPolisher()
  let requested = null
  globalThis.fetch = async (url, init) => {
    requested = { url, init }
    return ndjsonBody([
      { type: 'meta', provider: 'p', model: 'm' },
      { type: 'delta', text: '```markdown\n目标：' },
      { type: 'delta', text: '修好登录\n```' },
      { type: 'done' },
    ])
  }
  await polish.run({ sessionId: 's1', text: '修一下登录', style: 'structured' })
  const state = await settled(polish, 's1', 'done')
  assert.equal(requested.url, '/dsh-prompt-polish/api/rewrite')
  assert.equal(requested.init.method, 'POST')
  assert.deepEqual(JSON.parse(requested.init.body), { text: '修一下登录', style: 'structured' })
  assert.equal(state.text, '目标：修好登录')
  assert.equal(state.generated, '目标：修好登录')
  assert.equal(state.model, 'm')
  assert.equal(state.original, '修一下登录')
  assert.equal(state.truncated, false)
  assert.equal(state.stopped, false)
})

test('drops a leading meta line before unwrapping the fence', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = answer('以下是改写后的提示词：\n\n```\n目标：X\n```')
  await polish.run({ sessionId: 's1', text: 'x', style: 'structured' })
  const state = await settled(polish, 's1', 'done')
  assert.equal(state.text, '目标：X')
})

test('keeps a first line the user may want, and an inner fence', async () => {
  const { polish } = createPolisher()
  const body = '需求：\n```ts\nconst a = 1\n```'
  globalThis.fetch = answer(body)
  await polish.run({ sessionId: 's1', text: 'x', style: 'structured' })
  const state = await settled(polish, 's1', 'done')
  assert.equal(state.text, body)
})

test('maps an HTTP failure to a localized-able code', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: false, code: 'input/too-long' }), { status: 413 })
  await polish.run({ sessionId: 's1', text: 'x', style: 'structured' })
  const state = await settled(polish, 's1', 'error')
  assert.equal(state.error.code, 'input/too-long')
})

test('a network failure reports "network" rather than throwing', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = async () => {
    throw new TypeError('failed to fetch')
  }
  await polish.run({ sessionId: 's1', text: 'x', style: 'structured' })
  const state = await settled(polish, 's1', 'error')
  assert.equal(state.error.code, 'network')
})

test('stopping keeps the text that already arrived and marks it stopped', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = async (url, init) => {
    const body = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder()
        controller.enqueue(encoder.encode(`${JSON.stringify({ type: 'delta', text: '目标：' })}\n`))
        init.signal.addEventListener('abort', () => controller.error(new Error('aborted')))
      },
    })
    return new Response(body, { status: 200 })
  }
  const running = polish.run({ sessionId: 's1', text: '修一下登录', style: 'structured' })
  await sleep(20)
  polish.stop('s1')
  await running
  const state = await settled(polish, 's1', 'done')
  assert.equal(state.text, '目标：')
  assert.equal(state.stopped, true)
  assert.equal(state.truncated, false)
})

test('a capped answer is kept but flagged as truncated', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = async () => ndjsonBody([
    { type: 'delta', text: '目标：写一半' },
    { type: 'done', truncated: true },
  ])
  await polish.run({ sessionId: 's1', text: 'x', style: 'concise' })
  const state = await settled(polish, 's1', 'done')
  assert.equal(state.text, '目标：写一半')
  assert.equal(state.truncated, true)
})

test('flags facts the rewrite dropped', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = answer('目标：修好登录超时')
  await polish.run({ sessionId: 's1', text: '修一下 `src/auth.ts` 里 500ms 的超时', style: 'structured' })
  const state = await settled(polish, 's1', 'done')
  assert.deepEqual(state.missing.map((fact) => fact.text), ['src/auth.ts', '500ms'])
})

test('accepts a rewrite that keeps every fact', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = answer('目标：修好 `src/auth.ts` 里 500ms 的超时。')
  await polish.run({ sessionId: 's1', text: '修一下 `src/auth.ts` 里 500ms 的超时', style: 'structured' })
  const state = await settled(polish, 's1', 'done')
  assert.deepEqual(state.missing, [])
})

test('an empty stream becomes an error, not a blank card', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = async () => ndjsonBody([{ type: 'done' }])
  await polish.run({ sessionId: 's1', text: 'x', style: 'structured' })
  const state = await settled(polish, 's1', 'error')
  assert.equal(state.error.code, 'rewrite/empty')
})

test('an over-long draft fails fast without a request', async () => {
  const { polish } = createPolisher()
  let called = false
  globalThis.fetch = async () => {
    called = true
    return ndjsonBody([{ type: 'done' }])
  }
  await polish.run({ sessionId: 's1', text: 'x'.repeat(12_001), style: 'structured' })
  const state = await settled(polish, 's1', 'error')
  assert.equal(state.error.code, 'input/too-long')
  assert.equal(called, false, 'no round trip for a draft the Host would reject')
})

test('close clears one Session only', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = answer('结果')
  await polish.run({ sessionId: 's1', text: 'a', style: 'structured' })
  await settled(polish, 's1', 'done')
  await polish.run({ sessionId: 's2', text: 'b', style: 'structured' })
  await settled(polish, 's2', 'done')
  polish.close('s1')
  assert.equal(polish.get('s1'), null)
  assert.equal(polish.get('s2').status, 'done')
})

test('a second Session no longer discards the first result', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = answer('结果')
  await polish.run({ sessionId: 's1', text: 'a', style: 'structured' })
  await settled(polish, 's1', 'done')
  await polish.run({ sessionId: 's2', text: 'b', style: 'concise' })
  const second = await settled(polish, 's2', 'done')
  assert.equal(second.sessionId, 's2')
  assert.equal(second.style, 'concise')
  assert.equal(polish.get('s1').status, 'done', 'the first Session keeps its result')
})

test('setText keeps an edit while the generated baseline stays', async () => {
  const { polish } = createPolisher()
  globalThis.fetch = answer('目标：修好登录')
  await polish.run({ sessionId: 's1', text: '修一下登录', style: 'structured' })
  await settled(polish, 's1', 'done')
  polish.setText('s1', '目标：修好登录（已编辑）')
  const state = polish.get('s1')
  assert.equal(state.text, '目标：修好登录（已编辑）')
  assert.equal(state.generated, '目标：修好登录')
  assert.notEqual(state.text, state.generated)
})

test('starting over from the toolbar asks first when the result was edited', async () => {
  const { polish } = createPolisher()
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return ndjsonBody([{ type: 'delta', text: '第一版' }, { type: 'done' }])
  }
  await polish.run({ sessionId: 's1', text: 'a', style: 'structured' })
  await settled(polish, 's1', 'done')
  polish.setText('s1', '第一版（改过）')

  await polish.run({ sessionId: 's1', text: 'b', style: 'structured' })
  const blocked = polish.get('s1')
  assert.equal(blocked.status, 'done')
  assert.equal(blocked.text, '第一版（改过）', 'the edited result is untouched')
  assert.equal(blocked.pending.text, 'b', 'the new draft is held back')
  assert.equal(calls, 1, 'no request while the confirmation is pending')

  await polish.startPending('s1')
  const after = await settled(polish, 's1', 'done')
  assert.equal(calls, 2)
  assert.equal(after.text, '第一版')
  assert.equal(after.pending, null)
})

test('cancelling the held-back request keeps the edited result', async () => {
  const { polish } = createPolisher()
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return ndjsonBody([{ type: 'delta', text: '第一版' }, { type: 'done' }])
  }
  await polish.run({ sessionId: 's1', text: 'a', style: 'structured' })
  await settled(polish, 's1', 'done')
  polish.setText('s1', '第一版（改过）')
  await polish.run({ sessionId: 's1', text: 'b', style: 'structured' })
  polish.cancelPending('s1')
  const state = polish.get('s1')
  assert.equal(state.pending, null)
  assert.equal(state.text, '第一版（改过）')
  assert.equal(calls, 1)
})

test('starting over without edits does not ask', async () => {
  const { polish } = createPolisher()
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return ndjsonBody([{ type: 'delta', text: `第${calls}版` }, { type: 'done' }])
  }
  await polish.run({ sessionId: 's1', text: 'a', style: 'structured' })
  await settled(polish, 's1', 'done')
  await polish.run({ sessionId: 's1', text: 'b', style: 'structured' })
  const state = await settled(polish, 's1', 'done')
  assert.equal(calls, 2, 'an untouched result is simply replaced')
  assert.equal(state.text, '第2版')
  assert.equal(state.pending, null)
})

test('refining edits the current result and keeps the draft as original', async () => {
  const { polish } = createPolisher()
  const bodies = []
  globalThis.fetch = async (url, init) => {
    bodies.push(JSON.parse(init.body))
    return ndjsonBody([{ type: 'delta', text: bodies.length === 1 ? '第一版' : '第二版' }, { type: 'done' }])
  }
  await polish.run({ sessionId: 's1', text: '原始草稿', style: 'structured' })
  await settled(polish, 's1', 'done')
  await polish.refine('s1', '再短一点')
  const state = await settled(polish, 's1', 'done')
  assert.equal(bodies[1].text, '第一版', 'the edit receives the current result')
  assert.equal(bodies[1].instruction, '再短一点')
  assert.equal(state.text, '第二版')
  assert.equal(state.original, '原始草稿', 'the original draft stays the comparison base')
  assert.equal(state.mode, 'edit')

  await polish.retry('s1')
  await settled(polish, 's1', 'done')
  assert.equal(bodies[2].text, '第一版', 'retry re-applies the edit to the same source')
  assert.equal(bodies[2].instruction, '再短一点')

  const before = bodies.length
  polish.restyle('s1', 'concise')
  assert.equal(bodies.length, before, 'a refined result is not re-templated by a style change')
})

test('ask produces a question card, and the answers drive the rewrite', async () => {
  const { polish } = createPolisher()
  const bodies = []
  globalThis.fetch = async (url, init) => {
    bodies.push(JSON.parse(init.body))
    const text = bodies.length === 1 ? '1. 放哪个页面？\n2. 搜什么？' : '加一个设置页搜索框…'
    return ndjsonBody([{ type: 'delta', text }, { type: 'done' }])
  }

  await polish.ask({ sessionId: 's1', text: '帮我加个搜索框', style: 'structured' })
  const asked = await settled(polish, 's1', 'questions')
  assert.equal(bodies[0].mode, 'ask')
  assert.match(asked.text, /放哪个页面/)

  await polish.answer('s1', '1. 设置页\n2. 所有会话')
  const done = await settled(polish, 's1', 'done')
  assert.equal(bodies[1].mode, 'answer')
  assert.equal(bodies[1].answers, '1. 设置页\n2. 所有会话')
  assert.equal(done.original, '帮我加个搜索框')

  await polish.retry('s1')
  await settled(polish, 's1', 'done')
  assert.equal(bodies[2].mode, 'answer', 'retry keeps the answered flow')
  assert.equal(bodies[2].answers, '1. 设置页\n2. 所有会话')
})

test('fire sends through the session without touching the composer', async () => {
  const { entry } = boot()
  const module = entry.factory(() => React)
  const { firePrompt } = module.helpers
  const calls = []
  const handle = { requestId: 'req-1', abandon: () => calls.push(['abandon']) }
  const sessions = {
    binding(sessionId) {
      return {
        session: {
          beginSubmission(input) {
            calls.push(['begin', sessionId, input])
            return handle
          },
          async prompt(content, mode, signal, requestId) {
            calls.push(['prompt', content, mode, requestId])
            return { ok: true, value: { accepted: true } }
          },
        },
      }
    },
  }

  await firePrompt(sessions, 's1', '目标：X')
  assert.deepEqual(calls[0], ['begin', 's1', { mode: 'queue', text: '目标：X', attachments: [] }])
  assert.deepEqual(calls[1], ['prompt', [{ type: 'text', text: '目标：X' }], 'queue', 'req-1'])
  assert.equal(calls.length, 2, 'nothing is abandoned on success')
})

test('fire abandons the echo when the Host rejects the prompt', async () => {
  const { entry } = boot()
  const module = entry.factory(() => React)
  const { firePrompt } = module.helpers
  let abandoned = 0
  const sessions = {
    binding: () => ({
      session: {
        beginSubmission: () => ({ requestId: 'r', abandon: () => { abandoned += 1 } }),
        prompt: async () => ({ ok: false, error: { code: 'session/read-only', message: 'read only' } }),
      },
    }),
  }
  await assert.rejects(
    () => firePrompt(sessions, 's1', 'x'),
    (error) => error.rejected === true && error.code === 'session/read-only',
  )
  assert.equal(abandoned, 1)
})

test('fire reports an unavailable session instead of failing opaquely', async () => {
  const { entry } = boot()
  const module = entry.factory(() => React)
  const { firePrompt } = module.helpers
  await assert.rejects(() => firePrompt(undefined, 's1', 'x'), (error) => error.code === 'fire/unavailable')
  await assert.rejects(() => firePrompt({ binding: () => undefined }, 's1', 'x'), (error) => error.code === 'fire/unavailable')
})

test('firing with attachments hands the result to the composer and submits', () => {
  const { entry } = boot()
  const module = entry.factory(() => React)
  const { fireViaComposer } = module.helpers
  const calls = []
  fireViaComposer({
    setDraft: (value) => calls.push(['setDraft', value]),
    submit: () => calls.push(['submit']),
  }, '目标：X', [])
  assert.deepEqual(calls, [['setDraft', '目标：X'], ['submit']])
  assert.throws(() => fireViaComposer({}, 'x', []), (error) => error.code === 'fire/unavailable')
})

test('clearing the draft goes through the composer and tolerates a missing action', () => {
  const { entry } = boot()
  const module = entry.factory(() => React)
  const { clearDraft } = module.helpers
  const calls = []
  assert.equal(clearDraft({ setDraft: (text) => calls.push(text) }), true)
  assert.deepEqual(calls, [''])
  assert.equal(clearDraft(undefined), false)
  assert.equal(clearDraft({}), false)
})

test('buildDraft re-attaches only the references the rewrite kept', () => {
  const { entry } = boot()
  const module = entry.factory(() => React)
  const { buildDraft } = module.helpers
  const occurrences = [
    { source: 'file', ref: 'src/auth.ts', offset: 3, length: 12, label: 'auth.ts', clipboardText: '@src/auth.ts' },
    { source: 'file', ref: 'src/api.ts', offset: 20, length: 11, label: 'api.ts', clipboardText: '@src/api.ts' },
  ]

  const kept = buildDraft('目标：@src/auth.ts 的 401', occurrences)
  assert.deepEqual(kept.references, [{
    source: 'file',
    ref: 'src/auth.ts',
    offset: 3,
    length: 12,
    label: 'auth.ts',
    clipboardText: '@src/auth.ts',
  }])

  assert.equal(buildDraft('目标：无关内容', occurrences), '目标：无关内容')
})

let failed = 0
for (const { name, fn } of tests) {
  try {
    await fn()
    console.log(`ok   ${name}`)
  } catch (error) {
    failed += 1
    console.error(`FAIL ${name}`)
    console.error(error)
  }
}
if (failed > 0) {
  console.error(`\n${failed} of ${tests.length} client checks failed`)
  process.exitCode = 1
} else {
  console.log(`\n${tests.length} client checks passed`)
}
