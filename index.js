/**
 * Host half of `dsh-prompt-polish`.
 *
 * The browser sends one composer draft to a single authenticated exact route.
 * This module asks the Host `llm` service to rewrite it into a prompt an agent
 * can act on, and streams the answer back as newline-delimited JSON events:
 *
 *   {"type":"meta","provider":…,"model":…}
 *   {"type":"delta","text":…}
 *   {"type":"done"}
 *   {"type":"error","code":…,"message":…}
 *
 * The model route is resolved in this order: the caller's optional
 * provider/model, the profile's default model selection, then the first route
 * an adapter advertises. Nothing about the draft is logged; it exists only in
 * the request body and the model call.
 */

const ROUTE = '/dsh-prompt-polish/api/rewrite'
const MAX_BODY_BYTES = 96 * 1024
const MAX_INPUT_CHARS = 12_000

/** Output budget per rewrite style. Vocabulary, never a guarantee. */
const STYLE_MAX_TOKENS = {
  structured: 1600,
  concise: 900,
  detailed: 2400,
}

const STYLE_GUIDE = {
  structured: 'Style: structured. Target 120–250 words; drop any section that would be empty.',
  concise: 'Style: concise. At most six short lines; one numbered list; no background section unless the user supplied background.',
  detailed: 'Style: thorough. Include edge cases worth handling and a short verification checklist; target 250–450 words. Invent no facts.',
}

/**
 * A draft this short cannot fill five sections, and the word target above would
 * make the model pad it. Short drafts get a guide without a word count instead.
 */
const SHORT_DRAFT_CHARS = 80

const SHORT_STYLE_GUIDE = {
  structured: 'Style: structured, but this draft is one short request. No labelled sections: one goal line, one line per decision that truly must be surfaced, and the closing line — at most six short lines in total.',
  concise: 'Style: concise, and this draft is one short request. At most three short lines, no sections, no background.',
  detailed: 'Style: thorough, but this draft is one short request. No labelled sections and no checklist: the goal, any decision that must be surfaced, the boundaries the draft implies, and the closing line — at most eight short lines.',
}

const SYSTEM_PROMPT = `You rewrite rough human notes into prompts for an autonomous coding agent.

That agent can read and edit the user's workspace, run commands, and search the web. It also sees the conversation so far. You see ONLY the draft below: no history, no files, no attachments.

Turn the draft into the prompt that gives the agent the best chance of doing exactly what the user wants on the first attempt.

Rules
1. Keep every fact, name, path, number, version, quoted error, and stated preference. Never invent facts, files, APIs, requirements, thresholds, priorities, or acceptance criteria. Never change what the user is asking for.
2. When the draft points at earlier conversation ("as we discussed", "continue", "that bug", "刚才那个"), keep the reference verbatim and tell the agent to use the conversation history. Do not guess, summarize, or describe what it refers to.
3. When a decision is genuinely missing and changes the outcome, name it and list the two or three plausible options. If the options differ in user-visible behaviour or scope, tell the agent to ask the user before starting. If they are implementation details, tell it to take the simplest reasonable one and say which it took.
4. Match scale to the draft. A one-sentence request with no context stays a short paragraph or list, never a template: the goal, any decision that must be surfaced, and the closing line. Labelled sections belong to drafts that already carry context, several requirements, or a multi-step task.
5. Write in the language of the draft.
6. Output only the rewritten prompt. No preamble, no commentary, no questions back to the user, no code fence around the whole answer.

What the rewrite usually makes explicit, but only from what the draft supports:
- Outcome: what must be true when the work is done.
- Context: only what the draft states; never describe a file, module, plan, or past attempt the user did not mention.
- Requirements: numbered and concrete, in the order the user gave them; keep the user's own priorities and add none.
- Boundaries: what the user said must not change, plus limits the draft implies.
- Verification: how the agent can check its own work with the project's existing tests, build, or a before/after reproduction. Never invent a numeric threshold the user did not state.

Shape: one sentence stating the goal, then only the labelled sections this request needs (背景 / 要求 / 约束 / 验收, or Context / Requirements / Constraints / Acceptance) — a one-line draft may need none. Plain text or light Markdown. End with one short line telling the agent to restate its understanding and assumptions before changing anything, and to ask only when a wrong guess would be costly.`

const SYSTEM_PROMPT_EDIT = `You edit one existing prompt written for an autonomous coding agent.

Apply only the change the user asks for. Keep every other line, fact, ordering, and section exactly as it is.

Do not re-template, do not add sections, do not impose a style, do not invent facts, and do not improve unrelated wording.

Output only the edited prompt: no preamble, no commentary, no questions, no code fence around the whole answer.`

const SYSTEM_PROMPT_ASK = `You prepare questions for a user who is about to send a rough request to an autonomous coding agent.

You see only the draft. Ask the two or three questions whose answers would most change what the agent does: scope, what the result should look like, where it lives, or which of several plausible readings the user means.

Rules
1. Ask only about what is genuinely missing and changes the outcome; skip anything the draft already answers.
2. Each question is one short sentence, in the language of the draft.
3. No preamble, no commentary, no answers, no code fence. Output only the numbered questions.`

/**
 * A failure with the HTTP status and stable code the Client localizes.
 */
class RewriteError extends Error {
  /**
   * @param status HTTP status.
   * @param code stable failure code.
   * @param message English diagnostic.
   */
  constructor(status, code, message) {
    super(message)
    this.name = 'PromptPolishError'
    this.status = status
    this.code = code
  }
}

export const inject = ['webServer', 'connection']

/** Defaults for the row config this plugin reads from `cordis.patch.yml`. */
const DEFAULT_OPTIONS = {
  provider: '',
  model: '',
  shortDraftChars: SHORT_DRAFT_CHARS,
  maxTokens: 0,
}

/**
 * Read the row config defensively: a missing, partial, or wrongly typed config
 * must never stop the route from serving.
 * @param config raw row config from the Loader.
 * @returns resolved options with defaults applied.
 */
export function resolveOptions(config) {
  const raw = config !== null && typeof config === 'object' ? config : {}
  const provider = typeof raw.provider === 'string' ? raw.provider.trim() : ''
  const model = typeof raw.model === 'string' ? raw.model.trim() : ''
  const shortDraftChars = Number.isFinite(raw.shortDraftChars) && raw.shortDraftChars >= 0
    ? Math.floor(raw.shortDraftChars)
    : DEFAULT_OPTIONS.shortDraftChars
  const maxTokens = Number.isFinite(raw.maxTokens) && raw.maxTokens > 0
    ? Math.floor(raw.maxTokens)
    : DEFAULT_OPTIONS.maxTokens
  return { provider, model, shortDraftChars, maxTokens }
}

/**
 * Register the rewrite route.
 * @param ctx Host context providing the web server and Connection services.
 * @param config row config; see {@link resolveOptions}.
 */
export function apply(ctx, config) {
  const options = resolveOptions(config)
  const handler = createRewriteHandler(ctx, options)
  ctx.effect(
    () => ctx.webServer.register({ kind: 'exact', path: ROUTE, handler }),
    'prompt-polish: rewrite route',
  )
}

/**
 * Build the request handler.
 * @param ctx Host context.
 * @param options resolved row config.
 * @returns an async node request handler.
 */
export function createRewriteHandler(ctx, options = DEFAULT_OPTIONS) {
  return async function rewrite(req, res) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, code: 'method-not-allowed', error: 'POST is required' })
      return
    }
    // Same Host/Origin fence and browser-cookie admission as the /api bridge.
    const admission = ctx.connection.admit(req)
    if (admission.rejection !== undefined) {
      res.writeHead(admission.rejection)
      res.end()
      return
    }
    const mediaType = String(req.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
    if (mediaType !== 'application/json') {
      sendJson(res, 415, { ok: false, code: 'unsupported-media-type', error: 'content-type must be application/json' })
      return
    }

    let body
    try {
      body = await readJsonBody(req)
    } catch (error) {
      sendJson(res, error.status ?? 400, { ok: false, code: error.code ?? 'bad-request', error: error.message })
      return
    }

    const text = typeof body.text === 'string' ? body.text.trim() : ''
    if (text === '') {
      sendJson(res, 400, { ok: false, code: 'input/empty', error: 'text must be a non-empty string' })
      return
    }
    if (text.length > MAX_INPUT_CHARS) {
      sendJson(res, 413, { ok: false, code: 'input/too-long', error: `text must stay under ${MAX_INPUT_CHARS} characters` })
      return
    }
    const style = Object.hasOwn(STYLE_MAX_TOKENS, body.style) ? body.style : 'structured'
    const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : ''
    const answers = typeof body.answers === 'string' ? body.answers.trim() : ''
    const requested = typeof body.mode === 'string' ? body.mode : ''
    const mode = requested === 'ask' || requested === 'answer'
      ? requested
      : instruction !== '' ? 'edit' : 'rewrite'
    // Short drafts get a guide without a word target, so the length rule cannot
    // be outvoted by a numeric one sitting next to the draft.
    const guide = text.length <= options.shortDraftChars ? SHORT_STYLE_GUIDE[style] : STYLE_GUIDE[style]

    const llm = ctx.get('llm')
    if (llm === undefined) {
      sendJson(res, 503, { ok: false, code: 'llm/unavailable', error: 'no model adapter is mounted in this profile' })
      return
    }

    const abort = new AbortController()
    res.on('close', () => abort.abort())

    let route
    try {
      route = await resolveRoute(ctx, llm, body.provider || options.provider, body.model || options.model, abort.signal)
    } catch (error) {
      sendJson(res, 503, {
        ok: false,
        code: 'model/unavailable',
        error: error instanceof Error ? error.message : String(error),
      })
      return
    }

    res.writeHead(200, {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
    })
    writeEvent(res, { type: 'meta', provider: route.provider, model: route.model })

    try {
      let wrote = false
      let truncated = false
      const stream = llm.stream({
        provider: route.provider,
        model: route.model,
        system: mode === 'ask'
          ? SYSTEM_PROMPT_ASK
          : mode === 'edit' ? SYSTEM_PROMPT_EDIT : SYSTEM_PROMPT,
        messages: [{
          role: 'user',
          content: [{
            type: 'text',
            // The style guide already opens with "Style: "; prefixing it again
            // produced "Style: Style: structured" in every request.
            text: modeMessage(mode, { guide, text, instruction, answers }),
          }],
        }],
        maxTokens: options.maxTokens > 0
          ? options.maxTokens
          : mode === 'ask' ? 500 : mode === 'edit' ? 1600 : STYLE_MAX_TOKENS[style],
        signal: abort.signal,
      })
      for await (const chunk of stream) {
        if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
          wrote = true
          writeEvent(res, { type: 'delta', text: chunk.text })
        } else if (chunk?.type === 'finish') {
          const reason = chunk.reason
          if (reason?.kind === 'error') {
            throw new RewriteError(502, 'rewrite/failed', reason.failure?.message ?? 'model call failed')
          }
          if (reason?.kind === 'aborted' && !abort.signal.aborted) {
            throw new RewriteError(502, 'rewrite/failed', reason.failure?.message ?? 'model call aborted')
          }
          // A capped answer is still worth reviewing, but the Client must not
          // present it as complete: say so instead of dropping the signal.
          if (reason?.kind === 'max-tokens') truncated = true
        }
      }
      if (!wrote) {
        writeEvent(res, { type: 'error', code: 'rewrite/empty', message: 'the model returned no text' })
      } else {
        writeEvent(res, { type: 'done', ...(truncated ? { truncated: true } : {}) })
      }
    } catch (error) {
      if (!abort.signal.aborted) {
        const failure = error instanceof RewriteError
          ? error
          : new RewriteError(502, 'rewrite/failed', error instanceof Error ? error.message : String(error))
        ctx.logger?.warn?.(`prompt-polish: ${failure.code}: ${failure.message}`)
        writeEvent(res, { type: 'error', code: failure.code, message: failure.message })
      }
    } finally {
      if (!res.writableEnded && !res.destroyed) res.end()
    }
  }
}

/**
 * Build the user message for one mode.
 * @param mode rewrite, edit, ask, or answer.
 * @param input the draft, the style guide, and the mode's own payload.
 * @returns the user message text.
 */
function modeMessage(mode, { guide, text, instruction, answers }) {
  if (mode === 'ask') return `Draft:\n"""\n${text}\n"""`
  if (mode === 'answer') {
    return `${guide}\n\nDraft:\n"""\n${text}\n"""\n\nQuestions and answers:\n"""\n${answers}\n"""`
  }
  if (mode === 'edit') return `Current prompt:\n"""\n${text}\n"""\n\nChange to apply:\n${instruction}`
  return `${guide}\n\nDraft:\n"""\n${text}\n"""`
}

/**
 * Pick the model route for one rewrite.
 * @param ctx Host context.
 * @param llm the Host `llm` service.
 * @param provider caller's optional provider route.
 * @param model caller's optional model id.
 * @param signal cancellation.
 * @returns a validated `{ provider, model }` route.
 */
async function resolveRoute(ctx, llm, provider, model, signal) {
  const candidates = []
  if (typeof provider === 'string' && provider !== '' && typeof model === 'string' && model !== '') {
    candidates.push({ provider, model })
  }
  try {
    const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
    if (typeof selection?.provider === 'string' && typeof selection?.model === 'string') {
      candidates.push({ provider: selection.provider, model: selection.model })
    }
  } catch {
    // A profile without the default-model service still has adapters to list.
  }
  for (const candidate of candidates) {
    try {
      await llm.resolveModelInfo(candidate.provider, candidate.model, signal)
      return candidate
    } catch {
      // Try the next candidate; the last resort below reports the failure.
    }
  }
  for (const info of llm.listProviders()) {
    try {
      const models = await llm.listModels(info.id)
      const first = models[0]
      if (first === undefined) continue
      await llm.resolveModelInfo(info.id, first.id, signal)
      return { provider: info.id, model: first.id }
    } catch {
      // Keep looking for any adapter that can answer.
    }
  }
  throw new Error('no registered model route can serve a rewrite')
}

/**
 * Write one newline-delimited JSON event.
 * @param res node:http response.
 * @param event JSON-serializable event.
 */
function writeEvent(res, event) {
  if (res.writableEnded || res.destroyed) return
  res.write(`${JSON.stringify(event)}\n`)
}

/**
 * Read one bounded JSON request body.
 * @param req node:http request.
 * @returns the parsed body, or an empty object for an empty body.
 */
async function readJsonBody(req) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += bytes.length
    if (total > MAX_BODY_BYTES) {
      throw new RewriteError(413, 'payload-too-large', 'request body is too large')
    }
    chunks.push(bytes)
  }
  if (total === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new RewriteError(400, 'bad-request', 'request body is not valid JSON')
  }
}

/**
 * Write one JSON response.
 * @param res node:http response.
 * @param status HTTP status.
 * @param value JSON-serializable value.
 */
function sendJson(res, status, value) {
  if (res.writableEnded || res.destroyed) return
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(value))
}
