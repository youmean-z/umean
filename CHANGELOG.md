# Changelog

## Unreleased

## 0.5.2

### Changed

- Code blocks, math, Mermaid previews, and the code-language menu use a thin scrollbar with a transparent track, matching the slash menu. Light and dark themes use `--umean-slash-thumb`.

## 0.5.1

### Changed

- Editor and read-only images fill the column at 16:9. `object-fit: cover` crops from the center, so the picture is not stretched. Until the image loads, `--umean-image-bg` and a centered image icon hold that box. The TenTap image bridge uses the same rules.

## 0.5.0

### Added

- `umean/render` exports `renderDocument`. It turns editor JSON into read-only HTML that uses the same classes as `rich.css`, without loading the editor. Math is KaTeX, code uses the built-in common grammars, and task checkboxes are disabled. Mermaid is source text until `hydrateMermaid` from `umean/render/mermaid` draws it in the browser.

## 0.4.3

### Fixed

- Readonly no longer inserts a paragraph from a block gap, changes a code block language, drags a block, or pastes or drops an image. A code block is not a separate editing host while readonly.
- Mermaid and block math can still switch to source while readonly, but the source cannot be edited. Copy stays available.

## 0.4.2

### Added

- Built-in code-block grammars aligned with lowlight `common` (no `plaintext`; plain text still uses `text`).
- Exports `COMMON_CODE_BLOCK_LANGUAGES` and `COMMON_CODE_BLOCK_LANGUAGE_IDS` for host settings UIs.
- String ids such as `'python'` / `'py'` resolve and register the matching grammar so Web and TenTap only need to pass ids.

### Changed

- `resolveCodeBlockLanguageConfig([])` registers no highlight languages; only `null` / `undefined` fall back to the default five (js / ts / html / css / markdown).

## 0.4.1

### Added

- `createTenTapEditorHtml({ theme: 'light' | 'dark' })` stamps `data-theme` on the WebView document's `<html>` so the first frame is already light or dark. The bundled page background uses `--umean-surface`.

## 0.4.0

Lists, plain containers, and table editing. Blockquotes, callouts, table cells, and list items now hold paragraphs and lists only.

### Changed

- Blockquote, callout, and table cell content is `(paragraph | list)+`. A list item starts with a paragraph and may only continue with paragraphs or nested lists. Slash and insert commands refuse a block that does not fit, instead of splitting the container. Notes that already nest a code block, table, image, or math inside those containers may not match the new schema.
- `toggleBulletList` / `toggleOrderedList` / `toggleTaskList`: when the caret is already in a list, the command nests that list kind instead of converting the current list. Enter and Backspace share one path on desktop keys and mobile `beforeinput`: a non-empty item splits a sibling; an empty item lifts one level; an empty top-level item becomes a paragraph.
- TenTap list bridges use the same plain list nodes. `isBulletListActive` / `isOrderedListActive` / `isTaskListActive` follow the nearest list only.
- Code block: Backspace on an empty block unwraps it; Backspace at the start of a non-empty block does not. Enter inserts a newline.
- Block math: an empty block opens in source; Backspace at the start of empty source deletes the block. Arrow keys move into and out of the block.
- Mermaid: after the user opens source, leaving the caret or blurring the editor returns to the chart. Arrowing into a preview opens source first. `tentapMermaidPreview` is folded into `CodeBlockToolbar`; the old export remains as an empty shell.
- A trailing paragraph is restored after an image, table, horizontal rule, or block math. Clicking the gap between blocks, or the space under the last block, places the caret.
- Slash includes Mermaid. While the menu is open, Enter confirms the highlighted item (including mobile `beforeinput`) and does not insert an extra paragraph. Items that do not fit the current container are hidden.

### Added

- Web: right-click a table cell to insert or delete rows and columns, align the cell, center the row, center the column, or delete the table. Readonly and non-table content do not intercept the menu.
- Actions: `addRowBefore`, `addRowAfter`, `addColumnBefore`, `addColumnAfter`, `deleteRow`, `deleteColumn`, `deleteTable`, `setCellAlign`, `setRowAlign`, `setColumnAlign` (`{ align: 'left' | 'center' | 'right' }`), and `insertMermaid`.
- Mobile: while the caret is in a table, the plain bar keeps formatting and a 「表」 button opens the same table actions.
- `TableBridge`: insert a row or column before the current cell, plus `setRowAlign` / `setColumnAlign`. The bundled editor HTML includes these messages.
- `umean/tentap/toolbar` exports `UmeanTenTapToolbar` as source (not bundled into `dist`). `react` and `react-native` are optional peers. `tentap-demo` uses this bar.

## 0.3.2

### Fixed

- TenTap: `createTenTapBridges({ headingPolicy, codeBlockLanguages })` is injected into the WebView via `umeanConfig`, so `document` actually locks the first-line H1 and custom code-block languages apply (previously RN-only)

## 0.3.1

### Changed

- Reference theme `rich.css` defaults to light (`:root` / `data-theme="light"`); set `data-theme="dark"` for dark

### Fixed

- `document` heading policy: the note title (first H1) has no drag handle and cannot be reordered; other blocks cannot drop above it

## 0.3.0

TenTap can actually take notes on a phone: keyboard accessory bar, camera/library, math, Mermaid preview, callout, and horizontal rule. Web schema and host APIs are unchanged from 0.2.0.

### Changed

- TenTap supplemental extensions no longer register the block drag handle by default (pass `blockDragHandle: {}` to enable)
- TenTap `TableBridge` uses `resizable: false` (column drag is not usable on touch)
- `tentap-demo`: focus the editor to show the keyboard; note-like chrome; Android `softwareKeyboardLayoutMode: resize`
- `tentap-demo`: keyboard accessory toolbar; heading and insert switch in-bar (no system sheets, so the keyboard stays up); main bar includes undo/redo
- `tentap-demo`: heading control is 「正 / H2 / H3」(note title shows 「题」); camera/library sit on the main bar; link and lists move under +
- TenTap WebView: `.ProseMirror` uses `box-sizing: border-box` so an empty note no longer overscrolls
- TenTap tables draw cell borders; in-table toolbar can add/delete rows and columns, delete the table, or align the current cell (left by default)

### Fixed

- `tentap-demo`: shrink the editor above the keyboard on iOS and Android Expo (edge-to-edge does not resize the window); format bar sits in layout instead of overlaying the WebView
- TenTap image insert leaves the caret in a paragraph below the image
- TenTap links: typing a URL no longer drops the selection (so confirm wraps text instead of inserting a new URL); the caret leaves the link after confirm; 「关」 closes the link bar
- After deleting everything below an image, typing and Enter still work: a trailing paragraph is restored; Enter / mobile `insertParagraph` after an image is handled; inserting an image no longer adds an extra blank line

### Added

- `tentap-demo`: 「拍 / 图」 on the main bar opens the camera or photo library and inserts via `ImageBridge.setImage` (data URI); a paragraph is added after the image so typing can continue
- TenTap: link URL is typed in the format bar (selection is snapshotted first, confirm wraps it; empty selection inserts linked text); in a code block the bar picks JS/TS/HTML/CSS/MD/plain
- TenTap: insert bar 「线」 inserts a horizontal rule and leaves the caret in the paragraph below; the rule stays 1px visually with a taller tap target, and vertical spacing matches the original 1.5rem
- TenTap: insert bar 「示」 inserts a callout; the bar switches info/tip/warning/danger; 「解」 unwraps
- TenTap: insert bar 「行 / 块」 types LaTeX in the format bar (block uses a taller multiline field); tap a formula to edit; 「流」 inserts Mermaid and shows a chart preview; native bar 「图 / 码」 switches preview and source

## 0.2.0

Personal-notes editor core: slash/callout/i18n, find-replace, dirty state, TOC, block drag handles, and host-facing helpers (template, word count, readonly, shortcut list).

### Added

- **Slash command** menu with default items; image/file upload hooks (`upload` / `onImageUpload`)
- **Callout** blocks (`info` / `tip` / `warning` / `danger`) via Slash
- **i18n** (`locale`: `zh-CN` | `en` | partial overrides); action labels via `getActionLabel` / shortcut `label`
- **Find & replace**: `setFindQuery` / `clearFind` / `findNext` / `findPrevious` / `replaceCurrent` / `replaceAll` (decoration highlights)
- **Dirty state**: `isDirty()` / `markClean()` (`setJSON` / `setHTML` / `setMarkdown` auto-mark clean)
- **TOC**: `getHeadings()` / `scrollToHeading(pos)` (runtime ids, not persisted)
- **Block drag handle**: top-level sibling reorder only; native drag disabled on math / code / Mermaid; custom drop indicator
- **`insertTemplate(content)`**: insert JSON fragment (or `doc.content`) at selection
- **Word count**: `getWordCount` / `getCharCount` / `getSelectedWordCount` (+ `getSelectedCharCount`)
- **Readonly**: `setEditable(false)` / `isEditable()`; hide caret, placeholder, drag handles (layout-stable)
- **`getShortcutList()`**: export bindings with i18n labels for host UI
- **Heading policy**: `document` / `chunk` / `free`; hide/block H1 in document/chunk
- Code-block language config, shared toolbars (code / Mermaid / block math)
- Demo page controls for template / readonly / shortcuts / stats

### Changed

- Slash scrollbar styling (cross-platform thin scrollbar)
- Drag-handle gutter: host left/right padding; handles sit in left padding via negative margin

### Fixed

- Block drag no longer nests into blockquote / callout
- Readonly toggle no longer shifts content (handles use `visibility: hidden`, not `display: none`)

## 0.1.0

### Added
- KaTeX math support via `@tiptap/extension-mathematics` (enabled by default; configurable via `math` option)
- Mermaid diagram support via `MermaidCodeBlock` NodeView (edit/preview toggle on blur/focus)
- Demo page sample content for math and Mermaid (`test/main.ts`)
- CNB CI pipeline (`.cnb.yml`)
- `headingPolicyUtils` and `tableUtils` exported from `core/index.ts`
- `EditorPlaceholderOptions` type exported from `core/index.ts`
- `createEditorPlaceholder` and `createTenTapSupplementalExtensions` re-exported from `web/index.ts`
- `onDestroy` lifecycle callback on `EditorCoreOptions`
- `@tiptap/react` added to peer dependencies
- `typecheck` script (`tsc --noEmit`)
- vitest test framework with unit and integration tests
- LICENSE file (MIT)

### Breaking Change
- `mount()` and `unmount()` on `EditorCore` now throw an error (TipTap v3 removed these APIs; pass `element` in constructor options instead)

### Changed
- (none)

### Fixed
- `./tentap/editor-html` export now guaranteed to exist after `npm publish` (added `editor:build` to `prepublishOnly`)
- Removed all `as any` type casts in bridge files

## 0.0.1

- Initial release: TipTap v3 editor core with Web, Electron & TenTap support
