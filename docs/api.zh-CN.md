# umean 公开接口

宿主应优先使用 `createEditor` 返回的 `EditorCore`。需要无头转换或自组扩展时再用 `umean/core`。底层 TipTap 实例在 `core.editor`，能用但不是稳定封装面。

操作约定（Slash、引用出处、主题）见 [使用说明](./usage.zh-CN.md)。

## 包入口

| 入口 | 用途 |
|------|------|
| `umean` / `umean/web` | `createEditor`、`EditorCore` |
| `umean/core` | 无头转换、扩展、动作 ID、类型 |
| `umean/render` | `renderDocument`：只读 HTML，不加载编辑器 |
| `umean/tentap` | `createTenTapBridges` |
| `umean/tentap/toolbar` | `UmeanTenTapToolbar`（源码，需 `react` / `react-native`） |
| `umean/tentap/editor-html` | `editorHtml`、`createTenTapEditorHtml({ theme })` |
| `umean/styles/rich.css` | 参考主题（含亮/暗变量） |
| `umean/styles/rich-minimal.css` | 仅布局，无主题色 |

```ts
import { createEditor } from 'umean/web';
import { markdownToJSON, jsonToMarkdown } from 'umean/core';
import { renderDocument } from 'umean/render';
import 'umean/styles/rich.css';
import 'katex/dist/katex.min.css';

const html = renderDocument({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }],
});
```

`renderDocument` 外层是 `div.umean-editor > div.ProseMirror`。公式已经是 KaTeX HTML，代码块带 `hljs-*` class（配色另引 highlight.js 主题）。任务勾选框带 `disabled`。`language: mermaid` 先是源码；浏览器里再调用 `hydrateMermaid`（从 `umean/render/mermaid` 引入）才会动态加载 mermaid 并画成 SVG。`locale: 'en'` 切换提示块标签。

## `createEditor(options): EditorCore`

```ts
const core = createEditor({
  element: document.querySelector('#editor')!,
  content: '# Hello',
  contentType: 'markdown', // 默认 'json'
  extensionOptions: { locale: 'zh-CN' },
  onUpdate: ({ json, html, markdown, editor }) => {},
  onSelectionUpdate: ({ from, to, empty, isActive, can }) => {},
  onDestroy: () => {},
});
```

| 选项 | 说明 |
|------|------|
| `element` | 挂载节点（必填，构造时传入；没有 `mount()`） |
| `content` | 初始内容，默认空 `doc` |
| `contentType` | `'json'` \| `'markdown'` \| `'html'` |
| `extensionOptions` | 默认扩展配置，见下文 |
| `extensions` | 完全自定义扩展列表；传入后**忽略** `extensionOptions` |
| `shortcuts` | 与 `extensionOptions.shortcuts` 合并，顶层优先；`false` 关闭 umean 快捷键表 |
| `onUpdate` | 文档变更；payload 含 `json` / `html` / `markdown` |
| `onSelectionUpdate` | 选区变更，供工具栏 / Bubble |
| `onDestroy` | `destroy()` 时先于内部销毁调用 |
| 其余 | 透传 TipTap `EditorOptions`（不含 `extensions` / `content` / `onUpdate`） |

## `EditorCore`

### 内容

| 方法 | 说明 |
|------|------|
| `getJSON()` / `setJSON(json)` | 读写 TipTap JSON。`set*` 后自动 `markClean()` |
| `getHTML()` / `setHTML(html)` | HTML |
| `getMarkdown()` / `setMarkdown(md)` | Markdown |
| `insertTemplate(content)` | 在选区插入 JSON 节点，或 `doc` 的 `content` |

存库用 JSON。Markdown 适合导入导出。

### 状态与统计

| 方法 | 说明 |
|------|------|
| `isDirty()` / `markClean()` | 未保存变更。`setJSON` 等会 markClean；保存成功后再调一次 |
| `setEditable(false)` / `isEditable()` | 只读 / 预览 |
| `getWordCount()` | 全文词数（CJK 按字，拉丁按词） |
| `getCharCount({ excludeWhitespace? })` | 全文字符数 |
| `getSelectedWordCount()` / `getSelectedCharCount()` | 选区；空选区为 0 |
| `getHeadings()` | 标题树：`{ id, level, text, pos, children }`。`id` 如 `h-{pos}`，**不写入文档** |
| `scrollToHeading(pos)` | 跳到标题位置 |
| `getShortcutList()` | `{ keys, action, label, disabled, custom }[]`，供渲染快捷键表 |
| `focus()` / `destroy()` | 聚焦；销毁（会调 `onDestroy`） |

`mount()` / `unmount()` 已废弃，调用会抛错。

### 动作（工具栏）

Slash、快捷键、宿主按钮共用同一套 ID：

```ts
core.run('toggleBold');
core.run('insertTable', { rows: 3, cols: 3, withHeaderRow: true });
core.run('insertCallout', { type: 'warning' });
core.run('insertImage', { src: 'https://…', alt: '图' });
core.run('setLink', { href: 'https://example.com' });

core.can('toggleBold');
core.isActive('toggleBold');
```

| ID | payload（可选） |
|----|-----------------|
| `undo` / `redo` | — |
| `toggleBold` / `toggleItalic` / `toggleStrike` / `toggleCode` / `toggleHighlight` | — |
| `setParagraph` | — |
| `toggleHeading1` … `toggleHeading6` | — |
| `toggleBulletList` / `toggleOrderedList` / `toggleTaskList` / `toggleBlockquote` | — |
| `insertCallout` | `{ type?: 'info' \| 'tip' \| 'warning' \| 'danger' }` |
| `toggleCodeBlock` / `setHorizontalRule` | — |
| `insertMermaid` | — |
| `insertTable` | `{ rows?, cols?, withHeaderRow? }` |
| `addRowBefore` / `addRowAfter` / `addColumnBefore` / `addColumnAfter` | — |
| `deleteRow` / `deleteColumn` / `deleteTable` | — |
| `setCellAlign` / `setRowAlign` / `setColumnAlign` | `{ align: 'left' \| 'center' \| 'right' }` |
| `insertImage` | `{ src, alt?, title? }`（无上传钩子时直接插 URL） |
| `insertInlineMath` / `insertBlockMath` | `{ latex? }` |
| `setLink` | `{ href, target?, rel?, class? }` |
| `unsetLink` / `exitLink` | — |

链接另有快捷方法：`setLink(href)`、`unsetLink()`、`exitLink()`、`isLinkActive()`、`getLinkHref()`。链末按 `→` 也会 `exitLink`。

`toggleBulletList` / `toggleOrderedList` / `toggleTaskList`：光标已在列表中时嵌套该种列表，而不是把当前列表换成另一种。引用、Callout、表格单元格只接受段落或列表；列表项以段落开头，后面只能再跟段落或嵌套列表。放不下的块，斜杠不列出，插入命令返回失败。

`onSelectionUpdate` 里的 `isActive` / `can` 与上面相同。

## `extensionOptions`

`createEditor({ extensionOptions })` 或无头转换的第二参数。值为 `false` 表示关闭该项。

| 字段 | 默认 | 说明 |
|------|------|------|
| `locale` | `'zh-CN'` | `'zh-CN'` \| `'en'` \| 部分文案覆盖。切换需**重建**编辑器 |
| `headingPolicy` | `{ mode: 'free' }` | `free` / `document` / `chunk` |
| `slash` | 启用 | `false` 关闭；可自定义 `items` / `onRequest` |
| `upload` | 无 | `onImageUpload` / `onFileUpload`，见使用说明 |
| `shortcuts` | 启用默认表 | `false` 关闭；`bindings` 覆盖键 |
| `link` | 启用 | 自动 URL、粘贴成链、外链新窗口 |
| `findReplace` | 启用 | 仅命令 + 高亮，无面板 |
| `dirtyState` | 启用 | |
| `blockDragHandle` | Web 启用；TenTap 默认关 | 仅顶层兄弟 |
| `rich` | 全开 | 见下表 |
| `starterKit` / `markdown` | 启用 | 透传 TipTap |

`rich`（均可 `false` 关闭）：

| 字段 | 说明 |
|------|------|
| `image` / `highlight` / `callout` / `taskList` / `table` | 对应块 |
| `math` | `{ katexOptions? }` |
| `mermaid` | `{ enabled?, theme? }`，`theme` 默认 `'dark'` |
| `codeBlockLanguages` | `'js'` 或 `{ id, grammar, aliases, label }` |
| `codeBlockToolbar` | 语言下拉 + 复制 |
| `codeBlockLowlight` | 透传 lowlight |

快捷键覆盖示例：

```ts
shortcuts: {
  bindings: {
    'Mod-k': ({ editor }) => {
      // 打开宿主链接面板
      return true;
    },
    'Mod-b': false, // 禁用加粗键
  },
}
```

## 查找替换

无 UI。宿主面板调用：

```ts
import { getFindReplaceState } from 'umean/web';

core.editor.commands.setFindQuery('foo', {
  caseSensitive: false,
  select: false, // 输入时只高亮，不抢焦点
  focus: false,
});
core.editor.commands.findNext();
core.editor.commands.findPrevious();
core.editor.commands.replaceCurrent('bar');
core.editor.commands.replaceAll('bar');
core.editor.commands.clearFind();

const state = getFindReplaceState(core.editor);
// state.query / matches / activeIndex
```

## 无头转换（`umean/core`）

不挂 DOM，用于导入导出或服务端：

```ts
import { markdownToJSON, jsonToMarkdown, jsonToHTML } from 'umean/core';

const json = markdownToJSON('# Hello');
const md = jsonToMarkdown(json);
const html = jsonToHTML(json);
```

可选第二参数 `{ extensionOptions, extensions }`，需与编辑器同一套扩展，Callout / 公式等才能往返。

`createHeadlessEditor()` 返回临时 TipTap `Editor`，用完请 `destroy()`。

## TenTap

```ts
import { createTenTapBridges } from 'umean/tentap';
import { createTenTapEditorHtml, editorHtml } from 'umean/tentap/editor-html';

const source = createTenTapEditorHtml({ theme: 'dark' }); // 或 editorHtml（亮色）

createTenTapBridges({
  headingPolicy: { mode: 'document' }, // free | document | chunk
  codeBlockLanguages: ['js', 'ts'],
});
```

`headingPolicy` / `codeBlockLanguages` 经 `umeanConfig` bridge 注入 WebView（`bridgeExtensionConfigMap`），与 `createTenTapTiptapOptions` 对齐；只改 RN 侧即可，不必拼 `?mode=`（DEV 仍可用 URL 覆盖 mode）。

WebView 侧用 `createTenTapTiptapOptions()`。默认不挂块拖拽手柄（`blockDragHandle: {}` 才启用）；表格 `resizable: false`，`TableBridge` 提供插入/删表、当前格前后插入行列（`addRowBefore` / `addRowAfter` / `addColumnBefore` / `addColumnAfter`）、删除行列、当前格对齐（`setCellAlign`）、整行/整列对齐（`setRowAlign` / `setColumnAlign`）。三种列表的 active 只认离光标最近的一层。Web 在单元格上右键调用同一组表格命令；手机用 `umean/tentap/toolbar` 的 `UmeanTenTapToolbar`，精简栏点「表」进入子栏，加粗等格式按钮仍留在主栏。图片由 umean `ImageBridge`（`setImage`）提供：插入后补空段落，光标在图下；手机端主栏「拍 / 图」走系统相机或相册（data URI）。文末若停在图片/表格/分割线/块级公式上会自动再补一段，图后空段回车（含手机 `beforeinput`）也能新起一行。分割线用 `HorizontalRuleBridge.setHorizontalRule`（插入栏「线」）。提示块用 `CalloutBridge.insertCallout` / `updateCalloutType` / `unsetCallout`（插入栏「示」，栏内选信/示/警/危）。链接用 `LinkBridge.setLink(href, range?)`（栏内填 URL；原生侧会先记下选区，避免输入框抢焦点后变成新插一条链）。代码块 `setCodeBlockLanguage` 在栏内选语言。公式用 `MathBridge.applyMath(latex, kind, range?)`（插入栏「行 / 块」，栏内填 LaTeX）。Mermaid 用 `insertMermaid` / `setMermaidPreview`（插入栏「流」，栏内「图 / 码」切预览与源码）。能力少于 Web，见使用说明。

## 进阶

`umean/core` 还导出扩展类（`Callout`、`FindReplace`、`SlashCommand`…）和 `EDITOR_ACTION_IDS`、`DEFAULT_SHORTCUT_BINDINGS`。自组 `extensions` 时用这些；常规宿主不必直接引用。

`core.editor` 是 TipTap `Editor`，可调尚未收进 `run()` 的 commands。升级 TipTap 时这里最容易变。
