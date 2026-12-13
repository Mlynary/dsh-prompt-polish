# Prompt Polish

A composer-side prompt editor for DeepSeek Harness. Write a rough idea, press the sparkle button, and read back a prompt that states the goal, the context that matters, the requirements, the boundaries, and how to verify the result — then edit it and replace the draft.

The rewrite is a suggestion, never an automatic send: nothing enters the conversation until you press **替换到输入框** (replace draft) and send it yourself.

## Use

1. Type your idea in the composer.
2. Press the sparkle button at the left of the composer tool row.
3. The review card opens above the composer and streams the rewrite.
4. Edit the result if needed, pick a different style, refine it, regenerate, or copy it.
5. **替换到输入框** puts the text into the draft; send when you are ready.

Two buttons sit in that tool row: **✨** rewrites immediately, **?** asks first. With **?** the card shows two or three questions whose answers would change the result; fill them in and press **根据回答改写**, and the rewrite is produced from the draft plus your answers.

After a result appears, **继续改** refines it in place: type "shorter, drop the acceptance section" and the prompt is edited instead of being re-templated from the draft. Regenerating repeats the same edit.

**发射 / Fire** sends the result straight to the agent — no replace step. Without attachments it goes through the Session's own submission path (`beginSubmission` + `prompt`); with attachments it is written into the composer and submitted through the composer itself, because only the composer can serialize images and file receipts. Either way the result lands in the conversation exactly like a typed message, the draft is cleared once it is accepted, and the card closes.

The two surfaces dismiss each other: firing clears the draft, and sending the composer's own content closes the card, so a stale result cannot be fired afterwards.

The buttons are disabled for an empty draft and for slash commands.

Styles: **结构化** (goal / context / requirements / boundaries / verification), **精简** (six short lines at most), **详细** (adds edge cases and a verification checklist). A one-sentence draft never gets a template: it stays a goal line, any decision that must be surfaced, and the closing line.

### What it will not do silently

- **Replace a draft you kept typing.** If the composer changed after the rewrite started, replacing asks first.
- **Throw away your edits.** If you edited the result, regenerating, switching style, or pressing the toolbar button again asks first.
- **Pass off an unfinished answer.** A result cut by the stop button or by the output limit is labelled, never presented as complete.
- **Hide what it cannot read.** A draft with references or attachments says so before you replace: the rewrite sees text only. Replacing re-attaches the reference chips it can still match verbatim and leaves the rest as plain text.
- **Let a fact vanish.** Before you replace, the panel compares the draft with the result and lists anything missing — file paths, `@references`, backticked names, quoted text, and numbers with units. It is a heuristic, not a proof: it only catches tokens, never a reworded requirement.

The panel also keeps the original draft one click away under **原文 / Original draft**, so a dropped constraint is visible instead of remembered.

Each Session keeps its own rewrite; starting one in another Session no longer discards this one.

## Configuration

Optional row config in `cordis.patch.yml`:

```yaml
- id: prompt-polish
  name: dsh-prompt-polish
  config:
    provider: deepseek-official   # empty: the profile's default model selection
    model: deepseek-flash         # then any registered adapter
    shortDraftChars: 80           # 0 sends every draft through the long guide
    maxTokens: 1200               # 0 keeps the per-style budgets (900–2400)
```

Values are read when the row activates; changing them reloads the plugin. Wrong types fall back to the defaults instead of failing the route.

## How it works

- `client.js` registers one compact button in `conversation.input.left` and one review card in `conversation.input.dock`. It reads the draft through the `useInput` standard prop and writes it back through `inputActions.setDraft()`, so its edit is the same undoable edit a user's typing produces.
- `index.js` serves `POST /dsh-prompt-polish/api/rewrite` on the existing web server, behind the Harness Connection admission fence. The response is newline-delimited JSON (`meta`, `delta`, `done`, `error`), so the card renders tokens as they arrive.
- The Host resolves the model route from the caller's optional route, then the profile's default model selection, then the first route an adapter advertises, and calls `ctx.llm.stream()` with a fixed rewriting brief. No conversation history is read or written.

The rewriting brief is deliberately conservative: it must keep every fact the user supplied, never invent paths, thresholds, priorities, or requirements, and surface genuinely missing decisions instead of guessing — asking the user first when the choice changes what they will see. A one-sentence request with no context is allowed to stay four short lines rather than becoming a template.

## Requirements

A profile with a mounted `llm` adapter. Without one the route answers `llm/unavailable` and the card shows a localized message instead of failing silently.

## Limits

- The draft is sent to the model selected for the rewrite; it is not logged by this plugin.
- Input is capped at 12000 characters and output at 900–2400 tokens depending on style.
- One rewrite is tracked per Session; starting another in the same Session replaces the previous result (after a confirmation when it was edited).
