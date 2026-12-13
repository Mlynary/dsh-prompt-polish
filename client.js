window.__ModuleLoader__.load({
  id: 'dsh-prompt-polish',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'prompt-polish'
    const ROUTE = '/dsh-prompt-polish/api/rewrite'
    const STYLES = ['structured', 'concise', 'detailed']
    const FLUSH_MS = 50
    // Mirrors MAX_INPUT_CHARS in index.js: a draft this long is refused there,
    // so the Client fails fast instead of spending a round trip to learn it.
    const MAX_INPUT_CHARS = 12_000

    // The Client locale service looks keys up FLAT in the active language's
    // dictionary, so every entry is one dotted key here.
    const zh = {
      'trigger.label': '优化提示词',
      'trigger.hint': '先把想法写进输入框，再点这里让 agent 更容易理解',
      'panel.title': '提示词优化',
      'panel.close': '关闭',
      'panel.style': '改写风格',
      'panel.result': '优化后的提示词',
      'panel.original': '原文',
      'style.structured': '结构化',
      'style.concise': '精简',
      'style.detailed': '详细',
      'action.replace': '替换到输入框',
      'action.fire': '发射',
      'action.firing': '发射中…',
      'action.copy': '复制',
      'action.copied': '已复制',
      'action.regenerate': '重新生成',
      'action.retry': '重试',
      'action.stop': '停止',
      'ask.label': '先问我',
      'ask.hint': '草稿太笼统时，先让插件问你几个问题',
      'ask.submit': '根据回答改写',
      'ask.again': '重新问',
      'ask.answers': '你的回答（可逐条写）',
      'refine.placeholder': '再短一点 / 去掉验收…',
      'refine.label': '继续修改的指令',
      'refine.action': '继续改',
      'status.generating': '正在梳理你的意图…',
      'note.stopped': '已停止：结果可能不完整。',
      'note.truncated': '达到长度上限：结果可能不完整，可换更长风格或重新生成。',
      'note.refs': '原文含 {n} 个引用；替换时会尽量按原文保留对得上的引用，对不上的变成纯文本。',
      'note.atts': '原文含 {n} 个附件；改写看不到附件内容，替换后附件仍保留。',
      'note.missing': '结果里没找到原文中的：{items}（可能被改写或遗漏，替换前请确认）',
      'confirm.replace': '输入框内容已经变化，替换会覆盖你现在的内容。',
      'confirm.regenerate': '你在结果里的修改会被丢弃。',
      'confirm.restart': '重新优化会替换当前结果，你在结果里的修改会丢弃。',
      'confirm.okReplace': '仍然替换',
      'confirm.okRegenerate': '仍然重新生成',
      'confirm.okRestart': '仍然重新优化',
      'confirm.cancel': '取消',
      'fire.hint': '直接发给 agent，不覆盖输入框',
      'fire.attachments': '会连同输入框里的附件一起发送',
      'fire.attachmentsBlocked': '输入框当前不可发送，带附件时无法发射',
      'fire.unavailable': '会话还没准备好，稍后再试。',
      'fire.rejected': '发送被拒绝（{code}）。',
      'fire.failed': '发射失败（{code}）。',
      'error.empty': '输入框是空的，先写一两句想法。',
      'error.tooLong': '提示词太长了，请控制在 12000 字符以内。',
      'error.llmUnavailable': '当前没有可用的模型，无法生成优化建议。',
      'error.modelUnavailable': '没有找到可用的模型配置，请在设置里检查模型。',
      'error.rejected': '登录状态已失效，请刷新页面后重试。',
      'error.network': '请求没有到达 Harness，请检查连接后重试。',
      'error.emptyResult': '模型这次没有返回内容，请重试。',
      'error.generic': '优化失败了，请稍后重试。',
      'error.detail': '（错误码：{code}）',
    }

    const en = {
      'trigger.label': 'Improve prompt',
      'trigger.hint': 'Write your idea in the composer first, then let the agent understand it better',
      'panel.title': 'Prompt polish',
      'panel.close': 'Close',
      'panel.style': 'Rewrite style',
      'panel.result': 'Improved prompt',
      'panel.original': 'Original draft',
      'style.structured': 'Structured',
      'style.concise': 'Concise',
      'style.detailed': 'Detailed',
      'action.replace': 'Replace draft',
      'action.fire': 'Fire',
      'action.firing': 'Firing…',
      'action.copy': 'Copy',
      'action.copied': 'Copied',
      'action.regenerate': 'Regenerate',
      'action.retry': 'Try again',
      'action.stop': 'Stop',
      'ask.label': 'Ask me first',
      'ask.hint': 'Too vague? Have the plugin ask you a few questions first',
      'ask.submit': 'Rewrite with answers',
      'ask.again': 'Ask again',
      'ask.answers': 'Your answers (one per line is fine)',
      'refine.placeholder': 'Shorter / drop the acceptance section…',
      'refine.label': 'Refinement instruction',
      'refine.action': 'Apply',
      'status.generating': 'Reading your intent…',
      'note.stopped': 'Stopped: the result may be incomplete.',
      'note.truncated': 'Length limit reached: the result may be incomplete. Try a longer style or regenerate.',
      'note.refs': 'The draft had {n} reference(s); replacing keeps the ones it can match and turns the rest into plain text.',
      'note.atts': 'The draft had {n} attachment(s); the rewrite cannot see them, and they stay attached after replacing.',
      'note.missing': 'Not found in the result: {items} (possibly reworded or dropped — check before replacing)',
      'confirm.replace': 'The composer changed since this rewrite started. Replacing overwrites what is there now.',
      'confirm.regenerate': 'Your edits to the result will be discarded.',
      'confirm.restart': 'Starting over replaces this result and discards your edits.',
      'confirm.okReplace': 'Replace anyway',
      'confirm.okRegenerate': 'Regenerate anyway',
      'confirm.okRestart': 'Start over anyway',
      'confirm.cancel': 'Cancel',
      'fire.hint': 'Send to the agent without touching the composer',
      'fire.attachments': 'The result is sent together with the composer attachments',
      'fire.attachmentsBlocked': 'The composer cannot send right now, so firing with attachments is unavailable',
      'fire.unavailable': 'The session is not ready yet. Try again in a moment.',
      'fire.rejected': 'The prompt was rejected ({code}).',
      'fire.failed': 'Fire failed ({code}).',
      'error.empty': 'The composer is empty. Write a sentence or two first.',
      'error.tooLong': 'That draft is too long. Keep it under 12000 characters.',
      'error.llmUnavailable': 'No model is available, so no rewrite can be generated.',
      'error.modelUnavailable': 'No usable model route was found. Check the model settings.',
      'error.rejected': 'Your session has expired. Refresh the page and try again.',
      'error.network': 'The request did not reach Harness. Check the connection and try again.',
      'error.emptyResult': 'The model returned nothing this time. Try again.',
      'error.generic': 'The rewrite failed. Try again later.',
      'error.detail': ' (code: {code})',
    }

    const css = `
.pp-trigger {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.pp-trigger:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.pp-trigger:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #4d6bfe));
  outline-offset: 1px;
}
.pp-trigger:disabled { opacity: .35; cursor: default; }
.pp-trigger[data-busy="true"] { color: var(--dsw-alias-brand-primary); opacity: 1; }
.pp-qmark { font-size: 13px; font-weight: 600; line-height: 1; }

.pp-panel {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  margin: 0 0 6px;
  padding: 12px 14px 12px;
  border: .5px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-panel, 14px);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}

.pp-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.pp-mark { display: inline-flex; flex: none; color: var(--dsw-alias-brand-primary); }
.pp-title { flex: none; font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.pp-model {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  font-size: 11px;
  line-height: 16px;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dsw-alias-label-secondary);
  opacity: .8;
}
.pp-icon {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin-left: auto;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.pp-icon:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }

.pp-styles { display: flex; flex-wrap: wrap; gap: 6px; }
.pp-chip {
  height: 24px;
  padding: 0 10px;
  border: .5px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 22px;
  cursor: pointer;
}
.pp-chip:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.pp-chip[data-active="true"] {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
  color: var(--dsw-alias-brand-primary);
}
.pp-chip:disabled { opacity: .5; cursor: default; }

.pp-output {
  box-sizing: border-box;
  width: 100%;
  max-height: 40vh;
  min-height: 84px;
  overflow: auto;
  padding: 10px 12px;
  border: .5px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 21px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
textarea.pp-output { resize: vertical; outline: none; }
textarea.pp-output:focus { border-color: var(--dsw-alias-border-l2); }
textarea.pp-answers { min-height: 64px; }
.pp-caret {
  display: inline-block;
  width: 2px;
  height: 14px;
  margin-left: 1px;
  vertical-align: -2px;
  background: var(--dsw-alias-brand-primary);
  animation: pp-blink 1s steps(2, start) infinite;
}
@keyframes pp-blink { to { visibility: hidden; } }

.pp-error { margin: 0; padding: 10px 12px; border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-state-error-primary); font-size: 13px; line-height: 20px; }

.pp-notes { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }
.pp-note { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.pp-note--warn { color: var(--dsw-alias-state-warn-primary); }

.pp-original { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.pp-original > summary { cursor: pointer; }
.pp-original:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #4d6bfe)); outline-offset: 2px; }
.pp-original-text {
  margin: 6px 0 0;
  max-height: 24vh;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-primary);
}

.pp-confirm {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 10px;
  border: .5px solid var(--dsw-alias-state-warn-primary);
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-base);
}
.pp-confirm-text { flex: 1 1 220px; min-width: 0; margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-primary); }

.pp-refine { display: flex; gap: 8px; }
.pp-refine-input {
  flex: 1 1 auto;
  min-width: 0;
  box-sizing: border-box;
  height: 28px;
  padding: 0 10px;
  border: .5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
}
.pp-refine-input:focus { outline: none; border-color: var(--dsw-alias-brand-primary); }

.pp-actions { display: flex; align-items: center; gap: 8px; min-width: 0; }
.pp-spacer { flex: 1 1 auto; }
.pp-status { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.pp-btn {
  box-sizing: border-box;
  height: 28px;
  padding: 0 12px;
  border: .5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 26px;
  cursor: pointer;
}
.pp-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.pp-btn:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #4d6bfe));
  outline-offset: 1px;
}
.pp-btn:disabled { opacity: .4; cursor: default; }
.pp-btn--primary {
  border-color: transparent;
  background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-bg-base);
  font-weight: 500;
}
.pp-btn--primary:hover:not(:disabled) { background: var(--dsw-alias-brand-primary); opacity: .9; }

/* The card's send control: the composer's own primary treatment, at the right
   edge of the action row. */
.pp-send {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  box-sizing: border-box;
  height: 32px;
  padding: 0 16px 0 12px;
  border: none;
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-bg-base);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 30px;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(0, 0, 0, .10);
}
.pp-send:hover:not(:disabled) { filter: brightness(1.06); }
.pp-send:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #4d6bfe));
  outline-offset: 2px;
}
.pp-send:disabled { opacity: .45; cursor: default; box-shadow: none; }
.pp-send svg { flex: none; }
@media (prefers-reduced-motion: reduce) { .pp-caret { animation: none; } }
`

    /** Patterns for one leading meta line the model was told not to write. */
    const META_LINE_ZH = /^(?:以下是|下面是|这是)[^\n]{0,40}(?:提示词|改写|版本)[^\n]{0,10}[:：]\s*$/i
    const META_LINE_EN = /^(?:here(?:'s| is)|below is)[^\n]{0,80}(?:prompt|rewrite)[^\n]{0,10}:\s*$/i

    /**
     * Normalize a finished answer: drop one leading meta line and unwrap an
     * answer that is entirely one fenced block.
     *
     * Deliberately narrow: a first line the user might want ("需求：") is kept,
     * and a fence that is not the whole answer is left alone.
     * @param raw streamed answer.
     * @returns the text offered to the user.
     */
    function normalizeRewrite(raw) {
      let text = raw.trim()
      for (;;) {
        const newline = text.indexOf('\n')
        const first = newline < 0 ? text : text.slice(0, newline)
        if (!META_LINE_ZH.test(first) && !META_LINE_EN.test(first)) break
        if (newline < 0) {
          text = ''
          break
        }
        text = text.slice(newline + 1).trim()
      }
      const fenced = /^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```$/.exec(text)
      return (fenced === null ? text : fenced[1]).trim()
    }

    /**
     * Tokens worth re-checking in the result: things a rewrite must not silently
     * drop. Deliberately narrow — every entry is visible noise when it is wrong,
     * so plain words and bare numbers stay out.
     */
    const FACT_PATTERNS = [
      { kind: 'code', re: /`([^`\n]{1,80})`/g },
      { kind: 'quote', re: /[“"「『]([^”"」』\n]{2,80})[”"」』]/g },
      { kind: 'ref', re: /@[\w./-]{2,}/g },
      { kind: 'path', re: /(?:[A-Za-z]:\\[^\s"'`<>]+|(?:[\w.@-]+\/){1,}[\w.@-]+|[\w.-]+\.(?:ts|tsx|js|jsx|mjs|cjs|json|md|css|scss|html|py|go|rs|java|rb|php|yml|yaml|toml|sql|sh|ps1|svg|png|jpe?g|txt))(?![:\w])/g },
      { kind: 'number', re: /\b\d+(?:\.\d+)?\s?(?:ms|s|秒|分钟|小时|天|px|kb|mb|gb|%|倍|行|次)(?![\w])/gi },
    ]

    /**
     * Collect the durable tokens one draft carries.
     * @param text the user's draft.
     * @returns unique `{ text, kind }` facts in discovery order.
     */
    function collectFacts(text) {
      const facts = new Map()
      for (const { kind, re } of FACT_PATTERNS) {
        re.lastIndex = 0
        let match
        while ((match = re.exec(text)) !== null) {
          const value = (match[1] ?? match[0]).trim()
          if (value.length < 2) continue
          if (!facts.has(value)) facts.set(value, kind)
        }
      }
      return [...facts.entries()].map(([value, kind]) => ({ text: value, kind }))
    }

    /**
     * Facts present in the draft but absent from the rewrite.
     *
     * Whitespace is ignored on both sides because a model may reflow "3 秒" as
     * "3秒"; everything else must survive verbatim.
     * @param original the user's draft.
     * @param result the generated prompt.
     * @returns facts the user should check before replacing.
     */
    function missingFacts(original, result) {
      const compact = result.replace(/\s+/g, '')
      return collectFacts(original).filter((fact) => {
        if (result.includes(fact.text)) return false
        return !compact.includes(fact.text.replace(/\s+/g, ''))
      })
    }

    /**
     * Re-attach reference chips the rewrite kept verbatim.
     *
     * The composer accepts `{ text, references }` where every reference must
     * claim the exact span its clipboard text occupies, in order and without
     * overlap. Anything the rewrite moved, reworded, or dropped cannot be
     * re-attached and stays plain text.
     * @param text the generated draft.
     * @param occurrences the original draft's reference occurrences.
     * @returns a semantic draft document, or the plain text when nothing matched.
     */
    function buildDraft(text, occurrences) {
      const references = []
      let cursor = 0
      for (const occurrence of Array.isArray(occurrences) ? occurrences : []) {
        const token = occurrence?.clipboardText
        if (typeof token !== 'string' || token === '') continue
        const index = text.indexOf(token, cursor)
        if (index < 0) continue
        references.push({
          source: occurrence.source,
          ref: occurrence.ref,
          offset: index,
          length: token.length,
          label: occurrence.label,
          clipboardText: token,
          ...(occurrence.appearance === undefined ? {} : { appearance: occurrence.appearance }),
        })
        cursor = index + token.length
      }
      return references.length === 0 ? text : { text, references }
    }

    /**
     * Create the per-session store that owns one rewrite per Session.
     *
     * Keys are Session ids, so a rewrite in one Session never discards another
     * Session's result. Every value is replaced rather than mutated so
     * `useSyncExternalStore` sees a stable snapshot between notifications.
     * @returns the polisher face shared by the trigger and the panel.
     */
    function createPolisher() {
      const states = new Map()
      const generations = new Map()
      const controllers = new Map()
      const listeners = new Set()

      const notify = () => {
        for (const listener of [...listeners]) listener()
      }
      const writeState = (sessionId, next) => {
        if (next === null) states.delete(sessionId)
        else states.set(sessionId, next)
        notify()
      }
      const bump = (sessionId) => {
        const next = (generations.get(sessionId) ?? 0) + 1
        generations.set(sessionId, next)
        return next
      }

      const start = async (request) => {
        const { sessionId } = request
        const mine = bump(sessionId)
        controllers.get(sessionId)?.abort()
        const abort = new AbortController()
        controllers.set(sessionId, abort)

        let buffer = ''
        let flushTimer = 0
        const current = () => (generations.get(sessionId) === mine ? states.get(sessionId) : undefined)
        const write = (patch) => {
          const snapshot = current()
          if (snapshot === undefined) return
          writeState(sessionId, { ...snapshot, ...patch })
        }
        /** Append everything received since the last paint as one state update. */
        const flush = () => {
          if (flushTimer !== 0) {
            clearTimeout(flushTimer)
            flushTimer = 0
          }
          if (buffer === '') return
          const chunk = buffer
          buffer = ''
          write({ text: (current()?.text ?? '') + chunk })
        }
        const push = (text) => {
          buffer += text
          if (flushTimer === 0) flushTimer = setTimeout(flush, FLUSH_MS)
        }

        writeState(sessionId, {
          sessionId,
          status: 'streaming',
          text: '',
          generated: '',
          original: request.original ?? request.text,
          source: request.text,
          style: request.style,
          mode: request.mode ?? 'rewrite',
          instruction: request.instruction ?? '',
          answers: request.answers ?? '',
          model: '',
          truncated: false,
          stopped: false,
          occurrences: request.occurrences ?? [],
          attachments: request.attachments ?? 0,
          missing: [],
          // A request held back until the user confirms replacing edited work.
          pending: null,
        })

        // Fail fast on the limit index.js enforces; no round trip needed.
        if (request.text.length > MAX_INPUT_CHARS) {
          write({ status: 'error', error: { code: 'input/too-long' } })
          if (controllers.get(sessionId) === abort) controllers.delete(sessionId)
          return
        }

        let serverTruncated = false
        const handleEvent = (line) => {
          let event
          try {
            event = JSON.parse(line)
          } catch {
            return
          }
          if (event.type === 'meta') {
            if (typeof event.model === 'string') write({ model: event.model })
          } else if (event.type === 'delta' && typeof event.text === 'string') {
            push(event.text)
          } else if (event.type === 'done') {
            if (event.truncated === true) serverTruncated = true
          } else if (event.type === 'error') {
            const error = new Error(typeof event.message === 'string' ? event.message : 'rewrite failed')
            error.code = typeof event.code === 'string' ? event.code : 'rewrite/failed'
            throw error
          }
        }

        const finish = () => {
          flush()
          const snapshot = current()
          if (snapshot === undefined) return
          const text = normalizeRewrite(snapshot.text)
          if (text === '') {
            write({ status: 'error', error: { code: 'rewrite/empty' } })
            return
          }
          // An ask is not a prompt: it becomes a question card the user answers.
          if (snapshot.mode === 'ask') {
            write({ status: 'questions', text })
            return
          }
          write({ status: 'done', text, generated: text, truncated: serverTruncated, missing: missingFacts(snapshot.original, text) })
        }

        try {
          let response
          try {
            response = await fetch(ROUTE, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                text: request.text,
                style: request.style,
                ...(request.mode === undefined || request.mode === 'rewrite' ? {} : { mode: request.mode }),
                ...(request.instruction === undefined || request.instruction === ''
                  ? {}
                  : { instruction: request.instruction }),
                ...(request.answers === undefined || request.answers === ''
                  ? {}
                  : { answers: request.answers }),
              }),
              credentials: 'same-origin',
              signal: abort.signal,
            })
          } catch (cause) {
            if (abort.signal.aborted) throw cause
            const error = new Error(cause instanceof Error ? cause.message : String(cause))
            error.code = 'network'
            throw error
          }

          if (!response.ok) {
            let data = null
            try {
              data = await response.json()
            } catch {
              data = null
            }
            const error = new Error(typeof data?.error === 'string' ? data.error : `HTTP ${response.status}`)
            error.code = typeof data?.code === 'string'
              ? data.code
              : response.status === 401 || response.status === 403 ? 'unauthorized' : 'http'
            throw error
          }
          if (response.body === null) {
            const error = new Error('streaming is unavailable')
            error.code = 'rewrite/failed'
            throw error
          }

          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let pending = ''
          try {
            for (;;) {
              const { value, done } = await reader.read()
              if (done) break
              pending += decoder.decode(value, { stream: true })
              let index = pending.indexOf('\n')
              while (index >= 0) {
                const line = pending.slice(0, index).trim()
                pending = pending.slice(index + 1)
                if (line !== '') handleEvent(line)
                index = pending.indexOf('\n')
              }
            }
            pending += decoder.decode()
            if (pending.trim() !== '') handleEvent(pending.trim())
          } finally {
            reader.cancel().catch(() => {})
          }
          finish()
        } catch (error) {
          if (generations.get(sessionId) !== mine) return
          flush()
          const snapshot = current()
          if (snapshot === undefined) return
          if (abort.signal.aborted) {
            // The user stopped the stream: keep what already arrived, but mark
            // it so the panel never offers a half answer as complete.
            const text = normalizeRewrite(snapshot.text)
            if (text === '') writeState(sessionId, null)
            else write({ status: 'done', text, generated: text, stopped: true, missing: missingFacts(snapshot.original, text) })
            return
          }
          write({
            status: 'error',
            error: {
              code: typeof error?.code === 'string' ? error.code : 'rewrite/failed',
              detail: error instanceof Error ? error.message : String(error),
            },
          })
        } finally {
          if (flushTimer !== 0) {
            clearTimeout(flushTimer)
            flushTimer = 0
          }
          if (controllers.get(sessionId) === abort) controllers.delete(sessionId)
        }
      }

      return {
        /** The snapshot for one Session, or null when it owns no rewrite. */
        get(sessionId) {
          return states.get(sessionId) ?? null
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        /** Start one rewrite for the given Session draft. */
        run(request) {
          const snapshot = states.get(request.sessionId)
          // A finished result the user edited is real work: starting over asks
          // first instead of replacing it behind their back.
          if (snapshot !== undefined && snapshot.status === 'done' && snapshot.generated !== '' && snapshot.text !== snapshot.generated) {
            writeState(request.sessionId, { ...snapshot, pending: request })
            return
          }
          return start(request)
        },
        /** Ask clarifying questions instead of rewriting. */
        ask(request) {
          const snapshot = states.get(request.sessionId)
          if (snapshot !== undefined && snapshot.status === 'done' && snapshot.generated !== '' && snapshot.text !== snapshot.generated) {
            writeState(request.sessionId, { ...snapshot, pending: { ...request, mode: 'ask' } })
            return
          }
          return start({ ...request, mode: 'ask' })
        },
        /** Answer the questions and produce the final prompt. */
        answer(sessionId, answers) {
          const snapshot = states.get(sessionId)
          const trimmed = typeof answers === 'string' ? answers.trim() : ''
          if (snapshot === undefined || snapshot.status !== 'questions' || trimmed === '') return
          return start({
            sessionId,
            text: snapshot.original,
            style: snapshot.style,
            mode: 'answer',
            answers: trimmed,
            original: snapshot.original,
            occurrences: snapshot.occurrences,
            attachments: snapshot.attachments,
          })
        },
        /** Run the request the trigger held back, after the user confirmed. */
        startPending(sessionId) {
          const snapshot = states.get(sessionId)
          if (snapshot === undefined || snapshot.pending == null) return
          return start(snapshot.pending)
        },
        /** Drop the held-back request. */
        cancelPending(sessionId) {
          const snapshot = states.get(sessionId)
          if (snapshot === undefined || snapshot.pending == null) return
          writeState(sessionId, { ...snapshot, pending: null })
        },
        /** Re-run the stored draft with a different style. */
        restyle(sessionId, style) {
          const snapshot = states.get(sessionId)
          if (snapshot === undefined || snapshot.status === 'streaming') return
          // A refined result belongs to its edit chain; changing the rewrite
          // style would silently discard it, so only a fresh rewrite may.
          if (snapshot.mode === 'edit') return
          const base = {
            sessionId,
            text: snapshot.original,
            style,
            original: snapshot.original,
            occurrences: snapshot.occurrences,
            attachments: snapshot.attachments,
          }
          if (snapshot.mode === 'answer' && snapshot.answers !== '') {
            return start({ ...base, mode: 'answer', answers: snapshot.answers })
          }
          return start(base)
        },
        /** Re-run the stored request unchanged. */
        retry(sessionId) {
          const snapshot = states.get(sessionId)
          if (snapshot === undefined || snapshot.status === 'streaming') return
          const base = {
            sessionId,
            style: snapshot.style,
            original: snapshot.original,
            occurrences: snapshot.occurrences,
            attachments: snapshot.attachments,
          }
          if (snapshot.mode === 'ask') return start({ ...base, text: snapshot.original, mode: 'ask' })
          if (snapshot.mode === 'answer' && snapshot.answers !== '') {
            return start({ ...base, text: snapshot.original, mode: 'answer', answers: snapshot.answers })
          }
          if (snapshot.instruction !== '') {
            return start({ ...base, text: snapshot.source, mode: 'edit', instruction: snapshot.instruction })
          }
          return start({ ...base, text: snapshot.original })
        },
        /** Refine the current result with one plain-language instruction. */
        refine(sessionId, instruction) {
          const snapshot = states.get(sessionId)
          const trimmed = typeof instruction === 'string' ? instruction.trim() : ''
          if (snapshot === undefined || snapshot.status !== 'done' || trimmed === '') return
          return start({
            sessionId,
            text: snapshot.text,
            style: snapshot.style,
            mode: 'edit',
            instruction: trimmed,
            original: snapshot.original,
            occurrences: snapshot.occurrences,
            attachments: snapshot.attachments,
          })
        },
        /** Keep the user's edit of the generated prompt. */
        setText(sessionId, text) {
          const snapshot = states.get(sessionId)
          if (snapshot === undefined) return
          writeState(sessionId, { ...snapshot, text })
        },
        /** Abort the stream; whatever arrived stays available. */
        stop(sessionId) {
          controllers.get(sessionId)?.abort()
        },
        /** Drop one Session's panel and abort its request. */
        close(sessionId) {
          bump(sessionId)
          controllers.get(sessionId)?.abort()
          controllers.delete(sessionId)
          if (states.delete(sessionId)) notify()
        },
      }
    }

    /** Four-point sparkle, the plugin's own mark. */
    function SparkIcon({ size = 15 }) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.2,
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
        h('path', { d: 'M8 1.6c.5 2.9 2 4.4 4.9 4.9-2.9.5-4.4 2-4.9 4.9-.5-2.9-2-4.4-4.9-4.9C6 6 7.5 4.5 8 1.6Z' }),
        h('path', { d: 'M12.4 10.4c.2 1.2.9 1.9 2.1 2.1-1.2.2-1.9.9-2.1 2.1-.2-1.2-.9-1.9-2.1-2.1 1.2-.2 1.9-.9 2.1-2.1Z', opacity: .75 }),
      )
    }

    /** Up arrow, the composer's send affordance, for the card's send control. */
    function SendIcon({ size = 14 }) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
        h('path', { d: 'M8 13V3.4' }),
        h('path', { d: 'M3.8 7.4 8 3.2l4.2 4.2' }),
      )
    }

    /** Stroked close glyph matching the host's 14px close control. */
    function CloseIcon({ size = 13 }) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        'aria-hidden': true,
      }, h('path', { d: 'M4 4l8 8M12 4l-8 8' }))
    }

    /** Rotating arc used while a rewrite is in flight. */
    function Spinner({ size = 15 }) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        'aria-hidden': true,
        style: { animation: 'pp-spin .9s linear infinite' },
      },
        h('circle', { cx: 8, cy: 8, r: 5.6, opacity: .25 }),
        h('path', { d: 'M8 2.4A5.6 5.6 0 0 1 13.6 8' }),
      )
    }

    /** Map a failure code onto the user's locale. */
    function localizeError(error, t) {
      const code = error?.code
      if (code === 'rewrite/empty') return t('error.emptyResult')
      if (code === 'empty-result') return t('error.emptyResult')
      if (code === 'input/too-long') return t('error.tooLong')
      if (code === 'input/empty') return t('error.empty')
      if (code === 'llm/unavailable') return t('error.llmUnavailable')
      if (code === 'model/unavailable') return t('error.modelUnavailable')
      if (code === 'unauthorized') return t('error.rejected')
      if (code === 'network') return t('error.network')
      if (typeof code === 'string' && code !== '' && code !== 'rewrite/failed') {
        return t('error.generic') + t('error.detail', { code })
      }
      return t('error.generic')
    }

    /** The composer tool-row button that starts one rewrite. */
    function PolishTrigger({ sessionId, useInput, t, polish }) {
      const draft = useInput((s) => s.draft)
      const phase = useInput((s) => s.phase)
      const references = useInput((s) => s.occurrences)
      const attachments = useInput((s) => s.attachmentIds)
      const state = React.useSyncExternalStore(polish.subscribe, () => polish.get(sessionId))
      const running = state !== null && state.status === 'streaming'
      const text = typeof draft === 'string' ? draft : ''
      const trimmed = text.trim()
      const disabled = running || phase === 'inert' || trimmed === '' || trimmed.startsWith('/')
      const hint = trimmed === '' || phase === 'inert' ? t('trigger.hint') : t('trigger.label')
      const request = () => ({
        sessionId,
        text,
        style: 'structured',
        occurrences: Array.isArray(references) ? references : [],
        attachments: Array.isArray(attachments) ? attachments.length : 0,
      })
      return h(React.Fragment, null,
        h('button', {
          type: 'button',
          className: 'pp-trigger',
          'data-busy': running ? 'true' : 'false',
          disabled,
          'aria-label': t('trigger.label'),
          title: hint,
          onClick: () => {
            if (disabled) return
            polish.run(request())
          },
        }, running ? h(Spinner) : h(SparkIcon)),
        h('button', {
          type: 'button',
          className: 'pp-trigger',
          disabled,
          'aria-label': t('ask.label'),
          title: t('ask.hint'),
          onClick: () => {
            if (disabled) return
            polish.ask(request())
          },
        }, h('span', { className: 'pp-qmark', 'aria-hidden': true }, '?')),
      )
    }

    /**
     * Send one prompt through the Session's own submission path.
     *
     * `beginSubmission` registers the optimistic echo the composer normally
     * creates, and `prompt` reuses its requestId, so a fired prompt looks and
     * retires exactly like a typed one. The composer draft is never touched.
     * @param sessions the Client sessions service.
     * @param sessionId target Session.
     * @param text prompt text.
     * @returns resolution after the Host accepts the prompt.
     */
    async function firePrompt(sessions, sessionId, text) {
      if (sessions === undefined || typeof sessions.binding !== 'function') {
        const error = new Error('the sessions service is unavailable')
        error.code = 'fire/unavailable'
        throw error
      }
      const binding = sessions.binding(sessionId)
      if (binding === undefined) {
        const error = new Error('the Session is not retained yet')
        error.code = 'fire/unavailable'
        throw error
      }
      const session = binding.session
      const handle = session.beginSubmission({ mode: 'queue', text, attachments: [] })
      let result
      try {
        result = await session.prompt([{ type: 'text', text }], 'queue', undefined, handle.requestId)
      } catch (error) {
        handle.abandon()
        throw error
      }
      if (result === undefined || result.ok !== true) {
        handle.abandon()
        const remote = result?.error
        const error = new Error(remote?.message ?? 'the prompt was rejected')
        error.rejected = true
        error.code = typeof remote?.code === 'string' && remote.code !== '' ? remote.code : 'fire/rejected'
        throw error
      }
      return result.value
    }

    /** Map a fire failure onto the user's locale. */
    function localizeFireError(error, t) {
      if (error?.code === 'fire/unavailable') return t('fire.unavailable')
      const code = typeof error?.code === 'string' && error.code !== '' ? error.code : 'unknown'
      return error?.rejected === true ? t('fire.rejected', { code }) : t('fire.failed', { code })
    }

    /**
     * Send through the composer itself.
     *
     * Only the composer can turn draft attachments into prompt parts (images are
     * encoded from local Files, files cite their upload receipt), so a result
     * that must travel with attachments is written into the draft and submitted
     * exactly like pressing Send. The draft is consumed by that submission.
     * @param inputActions the composer's standard action face.
     * @param text result text.
     * @param occurrences reference chips to re-attach when the text kept them.
     */
    function fireViaComposer(inputActions, text, occurrences) {
      if (typeof inputActions?.setDraft !== 'function' || typeof inputActions?.submit !== 'function') {
        const error = new Error('the composer cannot submit programmatically')
        error.code = 'fire/unavailable'
        throw error
      }
      inputActions.setDraft(buildDraft(text, occurrences))
      inputActions.submit()
    }

    /** Clear the composer draft, if the composer exposes that action. */
    function clearDraft(inputActions) {
      if (typeof inputActions?.setDraft !== 'function') return false
      try {
        inputActions.setDraft('')
        return true
      } catch (error) {
        console.warn('prompt-polish: could not clear the draft:', error)
        return false
      }
    }

    /** Renders exactly while this Session owns a rewrite. */
    function PolishPanel({ sessionId, useInput, useSession, inputActions, t, polish, sessions }) {
      const state = React.useSyncExternalStore(polish.subscribe, () => polish.get(sessionId))
      if (state === null) return null
      return h(PolishBody, { state, sessionId, useInput, useSession, inputActions, t, polish, sessions })
    }

    /** The review card: streamed output, editable result, and its actions. */
    function PolishBody({ state, sessionId, useInput, useSession, inputActions, t, polish, sessions }) {
      const draft = useInput((s) => s.draft)
      const phase = useInput((s) => s.phase)
      const pendingSubmissions = useSession((s) => s.pendingSubmissions.length)
      const lastPending = React.useRef(pendingSubmissions)
      const pending = state.pending ?? null
      const [copied, setCopied] = React.useState(false)
      const [confirm, setConfirm] = React.useState(null)
      const [refineText, setRefineText] = React.useState('')
      const [answersText, setAnswersText] = React.useState('')
      const [firing, setFiring] = React.useState(false)
      const [fireError, setFireError] = React.useState(null)
      React.useEffect(() => {
        if (!copied) return undefined
        const timer = setTimeout(() => setCopied(false), 1600)
        return () => clearTimeout(timer)
      }, [copied])
      // A new run, a new result, or a held-back request invalidates a pending
      // confirmation; only one intent is ever on screen.
      React.useEffect(() => {
        setConfirm(null)
      }, [state.status, state.generated, state.pending])
      // Sending the composer's content means the draft moved on without the
      // card: close it, so a stale result cannot be fired afterwards. Our own
      // fire registers a submission too, but that path closes itself.
      React.useEffect(() => {
        const grew = pendingSubmissions > lastPending.current
        lastPending.current = pendingSubmissions
        if (grew && !firing) polish.close(sessionId)
      }, [pendingSubmissions, firing, polish, sessionId])

      const streaming = state.status === 'streaming'
      const done = state.status === 'done'
      const edited = state.generated !== '' && state.text !== state.generated
      const draftChanged = typeof draft === 'string' && draft !== state.original
      // The composer path needs a composer that can actually submit.
      const attachBlocked = state.attachments > 0 && phase === 'inert'

      const canReplace = typeof inputActions?.setDraft === 'function'

      const doReplace = () => {
        if (!canReplace) {
          console.warn('prompt-polish: this composer exposes no setDraft action; keep the panel open')
          return
        }
        try {
          inputActions.setDraft(buildDraft(state.text, state.occurrences))
        } catch (error) {
          console.warn('prompt-polish: could not replace the draft:', error)
          return
        }
        polish.close(sessionId)
      }

      const requestReplace = () => {
        if (!canReplace) {
          console.warn('prompt-polish: this composer exposes no setDraft action; keep the panel open')
          return
        }
        if (pending !== null) polish.cancelPending(sessionId)
        // Typing after the rewrite started is common; replacing now would
        // silently throw that text away, so ask first.
        if (draftChanged) {
          setConfirm({ kind: 'replace' })
          return
        }
        doReplace()
      }

      const requestRestyle = (style) => {
        if (pending !== null) polish.cancelPending(sessionId)
        if (edited) {
          setConfirm({ kind: 'regenerate', style })
          return
        }
        polish.restyle(sessionId, style)
      }

      const requestRetry = () => {
        if (pending !== null) polish.cancelPending(sessionId)
        if (edited) {
          setConfirm({ kind: 'regenerate', style: state.style })
          return
        }
        polish.retry(sessionId)
      }

      const submitRefine = () => {
        const instruction = refineText.trim()
        if (instruction === '') return
        setRefineText('')
        polish.refine(sessionId, instruction)
      }

      const submitAnswer = () => {
        const answers = answersText.trim()
        if (answers === '') return
        setAnswersText('')
        polish.answer(sessionId, answers)
      }

      const askAgain = () => {
        polish.ask({
          sessionId,
          text: state.original,
          style: state.style,
          occurrences: state.occurrences,
          attachments: state.attachments,
        })
      }

      const copy = () => {
        if (typeof navigator === 'undefined' || navigator.clipboard === undefined) return
        navigator.clipboard.writeText(state.text).then(() => setCopied(true), () => setCopied(false))
      }

      const fire = async () => {
        if (firing || !done) return
        setFiring(true)
        setFireError(null)
        // Attachments can only be serialized by the composer, so that case is
        // handed to its own submit path; the panel closes when the submission
        // registers, and a refused submit leaves the card open.
        if (state.attachments > 0) {
          try {
            fireViaComposer(inputActions, state.text, state.occurrences)
          } catch (error) {
            setFireError(error)
          } finally {
            setFiring(false)
          }
          return
        }
        try {
          await firePrompt(sessions, sessionId, state.text)
          // Firing consumes the result: clear the draft, then close the card.
          clearDraft(inputActions)
          polish.close(sessionId)
        } catch (error) {
          setFireError(error)
          setFiring(false)
        }
      }

      const notes = []
      if (state.stopped) notes.push({ key: 'stopped', warn: true, text: t('note.stopped') })
      if (state.truncated) notes.push({ key: 'truncated', warn: true, text: t('note.truncated') })
      if ((state.missing ?? []).length > 0) {
        const items = state.missing.slice(0, 5).map((fact) => fact.text).join('、')
        notes.push({ key: 'missing', warn: true, text: t('note.missing', { items }) })
      }
      if ((state.occurrences ?? []).length > 0) {
        notes.push({ key: 'refs', warn: false, text: t('note.refs', { n: state.occurrences.length }) })
      }
      if (state.attachments > 0) notes.push({ key: 'atts', warn: false, text: t('note.atts', { n: state.attachments }) })

      const close = () => polish.close(sessionId)

      return h('section', {
        className: 'pp-panel',
        'aria-label': t('panel.title'),
        onKeyDown: (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          if (pending !== null) polish.cancelPending(sessionId)
          else if (confirm !== null) setConfirm(null)
          else close()
        },
      },
        h('header', { className: 'pp-head' },
          h('span', { className: 'pp-mark' }, h(SparkIcon, { size: 14 })),
          h('span', { className: 'pp-title' }, t('panel.title')),
          state.model !== '' && h('span', { className: 'pp-model', title: state.model }, state.model),
          h('button', {
            type: 'button',
            className: 'pp-icon',
            'aria-label': t('panel.close'),
            title: t('panel.close'),
            onClick: close,
          }, h(CloseIcon)),
        ),
        h('div', { className: 'pp-styles', role: 'group', 'aria-label': t('panel.style') },
          ...STYLES.map((style) => h('button', {
            key: style,
            type: 'button',
            className: 'pp-chip',
            'data-active': state.style === style ? 'true' : 'false',
            'aria-pressed': state.style === style,
            disabled: !done || state.mode === 'edit',
            onClick: () => requestRestyle(style),
          }, t(`style.${style}`))),
        ),
        notes.length > 0 && h('ul', { className: 'pp-notes' },
          ...notes.map((note) => h('li', {
            key: note.key,
            className: note.warn ? 'pp-note pp-note--warn' : 'pp-note',
          }, note.text)),
        ),
        h('details', { className: 'pp-original' },
          h('summary', null, t('panel.original')),
          h('p', { className: 'pp-original-text' }, state.original),
        ),
        streaming
          ? h('div', { className: 'pp-output', 'aria-live': 'polite', 'aria-busy': 'true' },
              state.text,
              h('span', { className: 'pp-caret', 'aria-hidden': true }),
            )
          : done
            ? h('textarea', {
                className: 'pp-output',
                value: state.text,
                spellCheck: false,
                rows: 6,
                'aria-label': t('panel.result'),
                onChange: (event) => polish.setText(sessionId, event.target.value),
              })
            : state.status === 'questions'
              ? h('div', { className: 'pp-output', 'aria-live': 'polite' }, state.text)
              : h('p', { className: 'pp-error', role: 'alert' }, localizeError(state.error, t)),
        state.status === 'questions' && h('textarea', {
          className: 'pp-output pp-answers',
          value: answersText,
          rows: 3,
          spellCheck: false,
          placeholder: t('ask.answers'),
          'aria-label': t('ask.answers'),
          onChange: (event) => setAnswersText(event.target.value),
        }),
        done && h('div', { className: 'pp-refine' },
          h('input', {
            type: 'text',
            className: 'pp-refine-input',
            value: refineText,
            placeholder: t('refine.placeholder'),
            'aria-label': t('refine.label'),
            onChange: (event) => setRefineText(event.target.value),
            onKeyDown: (event) => {
              if (event.key !== 'Enter' || refineText.trim() === '') return
              event.preventDefault()
              submitRefine()
            },
          }),
          h('button', {
            type: 'button',
            className: 'pp-btn',
            disabled: refineText.trim() === '',
            onClick: submitRefine,
          }, t('refine.action')),
        ),
        (confirm !== null || pending !== null) && h('div', { className: 'pp-confirm' },
          h('p', { className: 'pp-confirm-text' },
            pending !== null
              ? t('confirm.restart')
              : confirm.kind === 'replace' ? t('confirm.replace') : t('confirm.regenerate'),
          ),
          h('button', {
            type: 'button',
            className: 'pp-btn',
            onClick: () => {
              if (pending !== null) polish.cancelPending(sessionId)
              else setConfirm(null)
            },
          }, t('confirm.cancel')),
          h('button', {
            type: 'button',
            className: 'pp-btn pp-btn--primary',
            onClick: () => {
              if (pending !== null) {
                polish.startPending(sessionId)
                return
              }
              const action = confirm
              setConfirm(null)
              if (action.kind === 'replace') doReplace()
              else polish.restyle(sessionId, action.style)
            },
          }, pending !== null
            ? t('confirm.okRestart')
            : confirm.kind === 'replace' ? t('confirm.okReplace') : t('confirm.okRegenerate')),
        ),
        fireError !== null && h('p', { className: 'pp-error', role: 'alert' }, localizeFireError(fireError, t)),
        h('div', { className: 'pp-actions' },
          streaming
            ? h('button', { type: 'button', className: 'pp-btn', onClick: () => polish.stop(sessionId) }, t('action.stop'))
            : done
              ? [
                  h('button', { key: 'replace', type: 'button', className: 'pp-btn pp-btn--primary', onClick: requestReplace }, t('action.replace')),
                  h('button', { key: 'copy', type: 'button', className: 'pp-btn', onClick: copy }, copied ? t('action.copied') : t('action.copy')),
                  h('button', { key: 'again', type: 'button', className: 'pp-btn', onClick: requestRetry }, t('action.regenerate')),
                ]
              : state.status === 'questions'
                ? [
                    h('button', {
                      key: 'answer',
                      type: 'button',
                      className: 'pp-btn pp-btn--primary',
                      disabled: answersText.trim() === '',
                      onClick: submitAnswer,
                    }, t('ask.submit')),
                    h('button', { key: 'ask-again', type: 'button', className: 'pp-btn', onClick: askAgain }, t('ask.again')),
                  ]
                : h('button', { type: 'button', className: 'pp-btn pp-btn--primary', onClick: () => polish.retry(sessionId) }, t('action.retry')),
          h('span', { className: 'pp-spacer' }),
          streaming && h('span', { className: 'pp-status', role: 'status' }, t('status.generating')),
          // The send control sits at the bottom-right, like the composer's own
          // primary action, and stays the loudest control in the card.
          done && h('button', {
            type: 'button',
            className: 'pp-send',
            disabled: firing || attachBlocked,
            title: attachBlocked
              ? t('fire.attachmentsBlocked')
              : state.attachments > 0 ? t('fire.attachments') : t('fire.hint'),
            'aria-label': t('action.fire'),
            onClick: fire,
          },
            h(SendIcon, { size: 14 }),
            h('span', null, firing ? t('action.firing') : t('action.fire')),
          ),
        ),
      )
    }

    /**
     * Register this plugin's dictionaries for every shipped language.
     *
     * A second activation in the same page (module hot reload) must not lose
     * the active language: `register(namespace, dicts)` refuses the whole batch
     * when any locale is already owned, so fall back to the locales this
     * activation can still add.
     * @param locale the Client locale service.
     * @returns the effect disposer.
     */
    function registerDictionaries(locale) {
      try {
        return locale.register(NS, { zh, en })
      } catch {
        const disposers = []
        for (const [id, dictionary] of [['zh', zh], ['en', en]]) {
          try {
            disposers.push(locale.register(NS, id, dictionary))
          } catch {
            // That locale stays owned by the earlier activation.
          }
        }
        return () => {
          for (const dispose of disposers) dispose()
        }
      }
    }

    const inject = ['slots', 'locale']

    /**
     * Register the trigger, the review panel, their styles, and dictionaries.
     * @param ctx Client root context.
     */
    function apply(ctx) {
      const polish = createPolisher()

      ctx.effect(() => {
        const style = document.createElement('style')
        style.dataset.dshPromptPolish = ''
        style.textContent = css + '\n@keyframes pp-spin { to { transform: rotate(360deg); } }'
        document.head.appendChild(style)
        return () => style.remove()
      }, 'prompt-polish: styles')

      ctx.effect(() => registerDictionaries(ctx.locale), 'prompt-polish: dictionaries')

      ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
        name: 'conversation.input.left',
        id: 'prompt-polish',
        order: 40,
        locale: NS,
        inject: () => ({ polish }),
      }, PolishTrigger))

      ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
        name: 'conversation.input.dock',
        id: 'prompt-polish-panel',
        order: 12,
        locale: NS,
        // Resolved at mount time: the sessions service is guaranteed by then.
        inject: () => ({ polish, sessions: ctx.get('sessions') }),
      }, PolishPanel))
    }

    // `helpers` is a test surface: the contract test drives the pure decisions
    // directly because a rendered component needs a browser.
    return { inject, apply, dictionaries: { zh, en }, helpers: { buildDraft, collectFacts, missingFacts, firePrompt, fireViaComposer, clearDraft } }
  },
})
