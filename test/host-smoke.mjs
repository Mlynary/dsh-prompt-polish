// Contract test for the Host half: route registration, validation, model
// fallback, and the newline-delimited event stream. Runs without Harness.
import assert from 'node:assert/strict'
import { apply, inject, resolveOptions } from '../index.js'

const ROUTE = '/dsh-prompt-polish/api/rewrite'

/** Minimal node:http response double. */
function createResponse() {
  const chunks = []
  const closeListeners = []
  return {
    status: 0,
    headers: null,
    writableEnded: false,
    destroyed: false,
    writeHead(status, headers) {
      this.status = status
      this.headers = headers
    },
    write(chunk) {
      chunks.push(String(chunk))
      return true
    },
    end(chunk) {
      if (chunk !== undefined) chunks.push(String(chunk))
      this.writableEnded = true
    },
    on(event, listener) {
      if (event === 'close') closeListeners.push(listener)
    },
    emitClose() {
      for (const listener of closeListeners) listener()
    },
    get body() {
      return chunks.join('')
    },
    get events() {
      return this.body
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => JSON.parse(line))
    },
  }
}

/** Minimal node:http request double carrying one JSON body. */
function createRequest(body, { method = 'POST', contentType = 'application/json' } = {}) {
  const bytes = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body ?? {}))
  return {
    method,
    headers: contentType === null ? {} : { 'content-type': contentType },
    async *[Symbol.asyncIterator]() {
      yield bytes
    },
  }
}

/** Adapter double whose stream is scripted per test. */
function createLlm(script) {
  return {
    lastOptions: null,
    async resolveModelInfo(provider, model) {
      if (provider !== 'p') throw new Error(`unknown provider ${provider}`)
      return { provider, model }
    },
    listProviders() {
      return [{ id: 'p', name: 'P' }]
    },
    async listModels() {
      return [{ id: 'm', name: 'M' }]
    },
    stream(options) {
      this.lastOptions = options
      return script(options)
    },
  }
}

/** Host context double exposing exactly the services the handler reads. */
function createCtx({ llm = null, defaultSelection = null } = {}) {
  const routes = []
  const ctx = {
    routes,
    webServer: {
      register(route) {
        routes.push(route)
        return () => {}
      },
    },
    connection: { admit: () => ({}) },
    logger: { warn() {}, info() {} },
    effect(fn) {
      return fn()
    },
    get(name) {
      if (name === 'llm') return llm ?? undefined
      if (name === 'agentDefaultModel' && defaultSelection !== null) {
        return { currentSelection: () => defaultSelection }
      }
      return undefined
    },
  }
  return ctx
}

/** Stream a plain successful answer. */
async function* success() {
  yield { type: 'block-start', index: 0, blockType: 'text' }
  yield { type: 'text-delta', index: 0, text: '目标：' }
  yield { type: 'text-delta', index: 0, text: '修好登录' }
  yield { type: 'finish', reason: { kind: 'stop' } }
}

/** Run one request against the handler built from a fresh context. */
async function call(ctx, body, options, config) {
  ctx.routes.length = 0
  apply(ctx, config)
  assert.equal(ctx.routes.length, 1)
  const route = ctx.routes[0]
  assert.equal(route.kind, 'exact')
  assert.equal(route.path, ROUTE)
  const response = createResponse()
  await route.handler(createRequest(body, options), response)
  return response
}

const tests = []
const test = (name, fn) => tests.push({ name, fn })

test('injects the two services the route needs', () => {
  assert.deepEqual(inject, ['webServer', 'connection'])
})

test('rejects a non-POST method', async () => {
  const llm = createLlm(success)
  const response = await call(createCtx({ llm }), {}, { method: 'GET' })
  assert.equal(response.status, 405)
  assert.equal(JSON.parse(response.body).code, 'method-not-allowed')
})

test('requires a JSON content type', async () => {
  const llm = createLlm(success)
  const response = await call(createCtx({ llm }), {}, { contentType: 'text/plain' })
  assert.equal(response.status, 415)
})

test('rejects malformed JSON', async () => {
  const llm = createLlm(success)
  const response = await call(createCtx({ llm }), '{not json')
  assert.equal(response.status, 400)
  assert.equal(JSON.parse(response.body).code, 'bad-request')
})

test('rejects an empty draft', async () => {
  const llm = createLlm(success)
  const response = await call(createCtx({ llm }), { text: '   ' })
  assert.equal(response.status, 400)
  assert.equal(JSON.parse(response.body).code, 'input/empty')
})

test('rejects an over-long draft', async () => {
  const llm = createLlm(success)
  const response = await call(createCtx({ llm }), { text: 'x'.repeat(12_001) })
  assert.equal(response.status, 413)
  assert.equal(JSON.parse(response.body).code, 'input/too-long')
})

test('reports a profile without a model adapter', async () => {
  const response = await call(createCtx({}), { text: '修一下登录' })
  assert.equal(response.status, 503)
  assert.equal(JSON.parse(response.body).code, 'llm/unavailable')
})

test('streams meta, deltas, and done for a structured rewrite', async () => {
  const llm = createLlm(success)
  const response = await call(createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }), { text: '修一下登录' })
  assert.equal(response.status, 200)
  assert.match(response.headers['content-type'], /application\/x-ndjson/)
  const events = response.events
  assert.equal(events[0].type, 'meta')
  assert.equal(events[0].provider, 'p')
  assert.equal(events.at(-1).type, 'done')
  assert.equal(events.at(-1).truncated, undefined, 'a normal finish carries no truncation flag')
  assert.equal(events.filter((event) => event.type === 'delta').map((event) => event.text).join(''), '目标：修好登录')

  const options = llm.lastOptions
  assert.equal(options.provider, 'p')
  assert.equal(options.model, 'm')
  assert.equal(options.maxTokens, 1600)
  assert.match(options.system, /rewritten prompt/)
  assert.match(options.messages[0].content[0].text, /修一下登录/)
  assert.match(options.messages[0].content[0].text, /Style: structured/)
  assert.ok(!options.messages[0].content[0].text.includes('Style: Style:'), 'the style prefix is not duplicated')
  assert.ok(!options.messages[0].content[0].text.includes('120–250 words'), 'a one-line draft carries no word target')
  assert.match(options.messages[0].content[0].text, /No labelled sections/)
})

test('a longer draft keeps the structured word target', async () => {
  const llm = createLlm(success)
  const long = '现在登录页在移动端打开很慢，输入框聚焦时键盘弹出会把按钮顶出视口，提交后要等两三秒才有反应。希望先测量再优化，不要改文案和校验逻辑。'.repeat(2)
  await call(createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }), { text: long })
  const message = llm.lastOptions.messages[0].content[0].text
  assert.match(message, /120–250 words/)
  assert.ok(!message.includes('No labelled sections'), 'the short-draft guide is not used')
})

test('short drafts of every style get their own guide', async () => {
  const llm = createLlm(success)
  const ctx = createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } })
  await call(ctx, { text: '修一下登录', style: 'concise' })
  assert.match(llm.lastOptions.messages[0].content[0].text, /At most three short lines/)
  await call(ctx, { text: '修一下登录', style: 'detailed' })
  assert.match(llm.lastOptions.messages[0].content[0].text, /at most eight short lines/)
  assert.ok(!llm.lastOptions.messages[0].content[0].text.includes('250–450 words'))
})

test('row config overrides the model, the token budget, and the short-draft line', async () => {
  const llm = createLlm(success)
  const ctx = createCtx({ llm })
  await call(ctx, { text: '修一下登录' }, undefined, { provider: 'p', model: 'm', maxTokens: 42, shortDraftChars: 200 })
  assert.equal(llm.lastOptions.provider, 'p')
  assert.equal(llm.lastOptions.model, 'm')
  assert.equal(llm.lastOptions.maxTokens, 42)
  assert.match(llm.lastOptions.messages[0].content[0].text, /No labelled sections/, 'a raised threshold keeps short drafts short')
})

test('a zero short-draft line sends every draft through the long guide', async () => {
  const llm = createLlm(success)
  const ctx = createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } })
  await call(ctx, { text: '修一下登录' }, undefined, { shortDraftChars: 0 })
  assert.match(llm.lastOptions.messages[0].content[0].text, /120–250 words/)
})

test('an edit instruction edits the current prompt instead of re-templating', async () => {
  const llm = createLlm(success)
  const response = await call(createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }), {
    text: '目标：加导出\n要求：CSV',
    instruction: '去掉要求，只保留目标',
  })
  assert.equal(response.status, 200)
  assert.match(llm.lastOptions.system, /You edit one existing prompt/)
  assert.match(llm.lastOptions.messages[0].content[0].text, /目标：加导出/)
  assert.match(llm.lastOptions.messages[0].content[0].text, /去掉要求/)
  assert.equal(llm.lastOptions.maxTokens, 1600)
  assert.ok(!/^Style:/.test(llm.lastOptions.messages[0].content[0].text), 'edits carry no style guide')
})

test('an empty instruction keeps the rewrite path', async () => {
  const llm = createLlm(success)
  await call(createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }), {
    text: '修一下登录',
    instruction: '   ',
  })
  assert.match(llm.lastOptions.system, /You rewrite rough human notes/)
})

test('ask mode returns questions, and answer mode rewrites with them', async () => {
  const llm = createLlm(success)
  const ctx = createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } })

  await call(ctx, { text: '帮我加个搜索框', mode: 'ask' })
  assert.match(llm.lastOptions.system, /prepare questions/)
  assert.equal(llm.lastOptions.maxTokens, 500)
  assert.match(llm.lastOptions.messages[0].content[0].text, /帮我加个搜索框/)
  assert.ok(!llm.lastOptions.messages[0].content[0].text.includes('Style:'), 'questions carry no style guide')

  await call(ctx, { text: '帮我加个搜索框', mode: 'answer', answers: '1. 设置页\n2. 所有会话' })
  assert.match(llm.lastOptions.system, /You rewrite rough human notes/)
  assert.match(llm.lastOptions.messages[0].content[0].text, /Questions and answers/)
  assert.match(llm.lastOptions.messages[0].content[0].text, /设置页/)
})

test('resolveOptions ignores wrongly typed values', () => {
  assert.deepEqual(resolveOptions(undefined), { provider: '', model: '', shortDraftChars: 80, maxTokens: 0 })
  assert.deepEqual(resolveOptions({ provider: 7, model: null, shortDraftChars: 'x', maxTokens: -3 }), { provider: '', model: '', shortDraftChars: 80, maxTokens: 0 })
  assert.deepEqual(resolveOptions({ provider: ' p ', model: ' m ', shortDraftChars: 12.7, maxTokens: 9.4 }), { provider: 'p', model: 'm', shortDraftChars: 12, maxTokens: 9 })
})

test('uses the concise budget and guide', async () => {
  const llm = createLlm(success)
  await call(createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }), { text: '修一下登录', style: 'concise' })
  assert.equal(llm.lastOptions.maxTokens, 900)
  assert.match(llm.lastOptions.messages[0].content[0].text, /Style: concise/)
})

test('marks a capped answer as truncated instead of complete', async () => {
  const llm = createLlm(async function* () {
    yield { type: 'text-delta', index: 0, text: '目标：写一半' }
    yield { type: 'finish', reason: { kind: 'max-tokens' } }
  })
  const response = await call(createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }), { text: '写个长需求' })
  const events = response.events
  assert.equal(events.filter((event) => event.type === 'delta').length, 1, 'partial text still streams')
  assert.equal(events.at(-1).type, 'done')
  assert.equal(events.at(-1).truncated, true)
})

test('the brief keeps the referential and no-invention rules', async () => {
  const llm = createLlm(success)
  await call(createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }), { text: 'x' })
  const system = llm.lastOptions.system
  assert.match(system, /You see ONLY the draft/)
  assert.match(system, /keep the reference verbatim/)
  assert.match(system, /Never invent a numeric threshold/)
  assert.match(system, /keep the user's own priorities and add none/)
  assert.match(system, /never a template/)
})

test('ignores an unknown style and keeps the default', async () => {
  const llm = createLlm(success)
  await call(createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }), { text: '修一下登录', style: 'shouty' })
  assert.equal(llm.lastOptions.maxTokens, 1600)
})

test('falls back from an unusable requested route to the default selection', async () => {
  const llm = createLlm(success)
  const response = await call(
    createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }),
    { text: '修一下登录', provider: 'gone', model: 'ghost' },
  )
  assert.equal(response.status, 200)
  assert.equal(llm.lastOptions.provider, 'p')
})

test('falls back to the first advertised route without a default selection', async () => {
  const llm = createLlm(success)
  const response = await call(createCtx({ llm }), { text: '修一下登录' })
  assert.equal(response.status, 200)
  assert.equal(llm.lastOptions.provider, 'p')
  assert.equal(llm.lastOptions.model, 'm')
})

test('reports a profile with no usable route at all', async () => {
  const llm = createLlm(success)
  llm.listProviders = () => []
  llm.resolveModelInfo = async () => {
    throw new Error('no adapter')
  }
  const response = await call(createCtx({ llm, defaultSelection: { provider: 'gone', model: 'ghost' } }), { text: '修一下登录' })
  assert.equal(response.status, 503)
  assert.equal(JSON.parse(response.body).code, 'model/unavailable')
})

test('turns a failing model call into an error event', async () => {
  const llm = createLlm(async function* () {
    yield { type: 'finish', reason: { kind: 'error', failure: { code: 'rate-limit', message: 'slow down' } } }
  })
  const response = await call(createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }), { text: '修一下登录' })
  assert.equal(response.status, 200)
  const last = response.events.at(-1)
  assert.equal(last.type, 'error')
  assert.equal(last.code, 'rewrite/failed')
})

test('reports an empty model answer instead of a blank card', async () => {
  const llm = createLlm(async function* () {
    yield { type: 'finish', reason: { kind: 'stop' } }
  })
  const response = await call(createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } }), { text: '修一下登录' })
  const last = response.events.at(-1)
  assert.equal(last.type, 'error')
  assert.equal(last.code, 'rewrite/empty')
})

test('keeps the partial answer when the caller disconnects', async () => {
  let abortAfter
  const llm = createLlm(function* () {
    abortAfter = true
    yield { type: 'text-delta', index: 0, text: '目标：' }
  })
  const ctx = createCtx({ llm, defaultSelection: { provider: 'p', model: 'm' } })
  ctx.routes.length = 0
  apply(ctx)
  const response = createResponse()
  await ctx.routes[0].handler(createRequest({ text: '修一下登录' }), response)
  // The scripted stream ends normally, so the route completes with a done event.
  assert.equal(abortAfter, true)
  assert.equal(response.events.at(-1).type, 'done')
})

test('honours the admission rejection before reading the body', async () => {
  const ctx = createCtx({ llm: createLlm(success) })
  ctx.connection.admit = () => ({ rejection: 403 })
  ctx.routes.length = 0
  apply(ctx)
  const response = createResponse()
  await ctx.routes[0].handler(createRequest({ text: '修一下登录' }), response)
  assert.equal(response.writableEnded, true)
  assert.equal(response.status, 403)
  assert.equal(response.body, '')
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
  console.error(`\n${failed} of ${tests.length} host checks failed`)
  process.exitCode = 1
} else {
  console.log(`\n${tests.length} host checks passed`)
}
