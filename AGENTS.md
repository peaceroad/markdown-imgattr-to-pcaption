# AGENTS.md

## Purpose

This file documents the current implementation workflow so contributors can keep behavior consistent across `index.js` and `script/set-img-figure-caption.js`.

## Project map

- `index.js`: Markdown text transformer (markdown -> markdown)
- `script/caption-common.js`: shared caption-source, label/lang detection, and caption construction utilities
- `script/set-img-figure-caption.js`: Browser DOM helper (`img` -> `figure/figcaption`)
- `test/test.js`: fixture-based transformer tests + DOM helper tests
- `test/examples-*.txt`: input/output fixtures for markdown transformer

## Core workflow: `index.js`

### Entry point

- Function: `setMarkdownImgAttrToPCaption(markdown, option)`
- Output keeps original line-ending style (`\n` / `\r\n`).

### Processing steps

1. Normalize runtime options.
   - Defaults: `imgAltCaption: true`, `imgTitleCaption: false`, `labelLang: 'en'`, `autoLangDetection: true`.
   - Boolean flags accept boolean values only; non-boolean values are ignored.
   - If `imgTitleCaption` is enabled, `imgAltCaption` is disabled.
2. Split once on LF. Inspect logical lines without their CRLF terminators and keep each original ending when replacing a line. Use the first line ending for inserted separators.
3. Skip fenced code blocks.
   - backtick fences (\`\`\`)
   - tilde fences (~~~)
   - dollar math fences (`$$ ... $$`, `$$$$ ... $$$$`, etc.)
4. Treat a line as eligible only when:
   - line is a single-line image syntax, and
   - both previous/next lines are blank.
5. Check adjacent caption paragraphs before conversion. A preceding caption can seed the document language. Skip an image with a following caption. Resolve generated-label metadata once through `p-captions`.
   - With `autoLangDetection`, pass its caption text and `labelLang` as the preferred-language tie-break.
   - Without `autoLangDetection`, resolve the requested `labelLang` directly.
6. Apply either a single `labelSet` override or the selected language entry to a copy of the generated defaults.
7. Use `buildCaptionText` and keep existing labels. Preserve the image destination and attribute suffix. On repeat runs, check bare labels and configured prefixes too. Do not treat an already replaced line as a caption for the next image.
8. If no line changed, return original markdown as-is.
9. Otherwise join lines back with preserved line breaks.

### Supported single-line image forms

- `![alt](url "title")`
- `![alt](url 'title')`
- `![alt](url (title))`

### Detection and label rules

- Label detection source: `p7d-markdown-it-p-captions` via `analyzeCaptionStart`.
- Generated-label defaults source: `p7d-markdown-it-p-captions` via `getGeneratedLabelDefaults`.
- `autoLangDetection`:
  - delegates text inspection and sentence-boundary handling to `p-captions`;
  - uses `labelLang` as the preferred-language tie-break for ambiguous text;
  - keeps explicit custom-language `labelSet` entries as an override fallback.

## Core workflow: `script/set-img-figure-caption.js`

### Entry point

- Function: `setImgFigureCaption(option = {})`
- Purpose: mirror markdown-transformer caption behavior directly on DOM.

### Processing steps

1. Normalize options and merge optional frontmatter meta (`readMeta`).
   - Runtime flags are boolean-only (`imgAltCaption`, `imgTitleCaption`, `autoLangDetection`, `readMeta`, `observe`, `observeMetaContent`, `observeChildList`).
   - `observeAttributes` supports `alt` / `title` (array).
   - `observeDebounceMs` (`number`) controls quiet-period debounce for observer reprocess.
   - Treat normalized runtime options as seed options; on each reprocess, merge fresh meta values onto the seed (do not reuse already-merged options as new seeds).
   - Frontmatter flags are applied only when values are actual booleans.
2. If caption mode is disabled (`imgAltCaption` and `imgTitleCaption` both false), return.
   - If captions were previously applied by this helper, restore helper-managed DOM changes where possible.
3. Resolve runtime label options with `autoLangDetection` cache.
4. Collect target images by `scope`:
   - `all`: all images (default).
   - `standalone`: images without significant siblings + images already inside `figure`.
   - `figure-only`: only images already inside `figure`.
5. Process target images:
   - Use the same `buildCaptionText` helper as the Markdown transformer.
   - Apply image attribute updates.
   - Wrap/update `<figure><figcaption>`.
   - Skip disconnected image nodes (`img.isConnected === false`).

### Observe mode (`observe: true`)

- Maintains at most one active observer per `document` (`activeObserverByDocument`).
- Replacing behavior:
  - re-calling with `observe: true` disconnects previous observer.
  - calling with `observe: false` disconnects existing observer.
- `sourceStateByImage` records the source value and presence of attributes the helper changes, along with the managed DOM nodes. Preserve the difference between a missing attribute and an empty one when switching modes or restoring the image.
- Temporarily pauses the observer during helper-driven reprocessing, then reattaches it with the same configuration.
  - This prevents helper-owned attribute and child-list mutations from scheduling redundant passes.
  - Scheduled work verifies that its observer is still active before reprocessing.
- Supports observer granularity options:
  - `observeAttributes` (image attribute watch set)
  - `observeMetaContent` (frontmatter meta `content` watch toggle)
  - `observeChildList` (tree change watch toggle)
  - `observeDebounceMs` (quiet-period debounce)
- An external `alt` or `title` change invalidates the saved value for that attribute even when a full pass is pending. Read the live value during reprocessing. Recheck the document language if the first image changed.
- On image tree change (`childList`) and meta change:
  - may trigger full reprocess (`pendingAll`) and language cache reset.
  - for `scope: 'standalone'`, child-list sibling changes also queue affected sibling `img` nodes for reevaluation.
- If fresh meta disables both caption modes, restore previously helper-managed image attributes and captions.

## Behavior parity contract

Keep these aligned between `index.js` and DOM helper:

- Shared label/lang utilities from `script/caption-common.js`
- Shared caption-source selection, detection fallback, and final caption construction
- No-label prefix generation (`labelLang`, `autoLangDetection`, `labelSet`)
- `imgTitleCaption` precedence over `imgAltCaption`
- Any detected image label is treated as an existing caption label

## Compatibility notes

- This project depends on `p7d-markdown-it-p-captions@^0.26.1`.
- `script/caption-common.js` is the single place that talks to upstream helper APIs (`analyzeCaptionStart`, `getGeneratedLabelDefaults`, `getMarkRegStateForLanguages`).
- `script/caption-common.js` reuses the cached upstream mark-registry states and clones generated defaults only before applying `labelSet` overrides.
- Do not add a second local per-language cache; `p-captions` already owns that cache.
- Do not import removed legacy `markReg` export.
- Boolean-like strings are not treated as option flags.

## Out of scope (for now)

- Complex `alt` text forms that rely on raw `](` patterns are not supported.
- Multi-line image link syntax is not supported (`![alt]( ... )` split across lines).
- Non-inline image styles (for example some reference-style edge cases) are out of scope.

## Tests

Run:

```bash
npm test
```

Dependency-focused diagnostics can also be run separately:

```bash
npm run test:integration
```

Coverage currently includes:

- Markdown transformer fixtures (`test/examples*.txt`) and exact repeat conversions with mixed endings (`test/core-special-tests.js`)
- Source preservation and downstream rendering with one attrs plugin at a time (`test/test-attrs.js`)
- `p7d-markdown-it-p-captions` public API and generated-caption integration (`test/dependency-integration-tests.js`)
- DOM helper behavior
  - parity with Markdown output across caption option flows
  - wrapping/updating/removing captions
  - switching between `alt` and `title` caption sources
  - scope filtering (`all` / `standalone` / `figure-only`)
  - empty text-node handling in `standalone` scope
  - observer replacement and teardown
  - stale scheduled observer work after teardown
  - first-image language re-detection
  - source sync on external attribute edits

## Performance guardrails

- Avoid duplicate regex matches for the same image line.
- Prefer boolean `.test()` when full regex match data is not needed.
- Keep auto-language detection cached and reset only when needed.
- Cache resolved label metadata in both automatic and explicit-language modes within one DOM-helper invocation.
- Avoid global rescans during observe updates unless required (`pendingAll`).
- In `index.js`, short-circuit early when markdown has no inline image markers (`![` + `](`).
- Cache per-line blank checks in `index.js` to avoid repeated regex calls on neighbors.
- Replace eligible entries in the split line array and join it only after an edit. Test long space/tab runs before both valid and unclosed titles. The separator should be tried only at the start of a run.
- In shared helpers, reuse `p-captions` cached mark-registry state instead of adding a second per-language cache.
- In DOM helper, skip source-cache writes when stored values are unchanged.
- In DOM helper hot paths, avoid duplicate `alt` / `title` source lookups for the same image.
- In DOM helper, for `scope: 'figure-only'`, prefer `figure img` selector over scanning all images.
- In the DOM helper, exit one-shot mode before allocating observer queues, sets, and scheduler closures.
- In observe mode, complete the synchronous initial transform before attaching the observer so initialization does not queue a redundant self-triggered pass.
- Pause the observer around helper-driven reprocessing instead of maintaining parallel own-mutation marker state.
- Make scheduled observer work check active-observer identity before mutating, even when cancellation normally succeeds.
- In observe mode, inspect mutation node sets once per added/removed batch and schedule only when pending targets actually exist.
- In `readMeta` path, parse frontmatter JSON only when meta `content` actually changes (reuse parsed result for identical content).
