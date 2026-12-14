import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { RenderResult } from 'mermaid';

const { mockMermaidRenderResult } = vi.hoisted(() => ({
  mockMermaidRenderResult: {
    svg: '<svg class="mermaid-svg">test</svg>',
    diagramType: 'flowchart',
  } satisfies RenderResult,
}));

// Mock mermaid for NodeView tests
vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn().mockResolvedValue(mockMermaidRenderResult),
  },
}));
import { Editor, type JSONContent } from '@tiptap/core';
import { Table } from '@tiptap/extension-table';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableRow } from '@tiptap/extension-table-row';
import StarterKit from '@tiptap/starter-kit';
import mermaid from 'mermaid';
import { MermaidCodeBlock, resetMermaidInitializedForTests } from './mermaidCodeBlock';
import { CodeBlockEnter, CodeBlockToolbar } from './codeBlockNodeView';

const mermaidEditorExtensions = [
  StarterKit,
  CodeBlockEnter,
  CodeBlockToolbar.configure({
    toolbar: { enabled: false },
    mermaid: { enabled: true },
  }),
];

function textNodeIncludes(node: JSONContent, fragment: string): boolean {
  if (node.type !== 'text' || !('text' in node)) {
    return false;
  }
  const { text } = node as JSONContent & { text?: unknown };
  return typeof text === 'string' && text.includes(fragment);
}

function contentIncludesText(content: JSONContent[] | undefined, fragment: string): boolean {
  return content?.some((node) => textNodeIncludes(node, fragment)) ?? false;
}

beforeEach(() => {
  resetMermaidInitializedForTests();
  vi.mocked(mermaid.render).mockResolvedValue(mockMermaidRenderResult);
});

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => queueMicrotask(resolve));
}

function pressArrow(editor: Editor, key: 'ArrowDown' | 'ArrowUp'): boolean {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
  });
  return Boolean(
    editor.view.someProp('handleKeyDown', (handler) => handler(editor.view, event)),
  );
}

function textPos(editor: Editor, text: string, edge: 'start' | 'end'): number {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found >= 0) {
      return false;
    }
    if (node.isText && node.text === text) {
      found = edge === 'start' ? pos : pos + text.length;
    }
    return true;
  });
  if (found < 0) {
    throw new Error(`missing text ${text}`);
  }
  return found;
}

const mermaidWithTableExtensions = [
  ...mermaidEditorExtensions,
  Table,
  TableRow,
  TableHeader,
  TableCell,
];

describe('MermaidCodeBlock extension', () => {
  it('extension has correct name', () => {
    expect(MermaidCodeBlock.name).toBe('mermaidCodeBlock');
  });

  it('can be configured with enabled: false', () => {
    const ext = MermaidCodeBlock.configure({ enabled: false });
    expect(ext.options.enabled).toBe(false);
  });

  it('is a compatibility extension without its own plugin', () => {
    const ext = MermaidCodeBlock.configure({ enabled: false });
    const editor = new Editor({
      extensions: [StarterKit, ext],
      element: null,
    });
    expect(editor).toBeDefined();
    editor.destroy();
  });
});

describe('Mermaid NodeView in editor', () => {
  it('renders mermaid code block without crashing', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
          },
        ],
      },
    });

    expect(editor).toBeDefined();

    const nodeview = div.querySelector('.mermaid-nodeview');
    expect(nodeview).not.toBeNull();

    editor.destroy();
    div.remove();
  });

  it('does not render mermaid nodeview for non-mermaid code blocks', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: 'console.log("hi")' }],
          },
        ],
      },
    });

    const mermaidNodeview = div.querySelector('.mermaid-nodeview');
    expect(mermaidNodeview).toBeNull();

    // 非 mermaid 代码块未启用 toolbar，应回退到默认 NodeView（pre > code）
    const pre = div.querySelector('pre');
    expect(pre).not.toBeNull();

    const codeBlockNodeview = div.querySelector('.code-block-nodeview');
    expect(codeBlockNodeview).toBeNull();

    editor.destroy();
    div.remove();
  });

  it('shows preview by default when block has content', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const nodeview = div.querySelector('.mermaid-nodeview') as HTMLElement | null;
    const previewButton = div.querySelector(
      '.mermaid-toolbar__button[aria-pressed="true"]',
    ) as HTMLButtonElement | null;

    expect(nodeview).not.toBeNull();
    expect(nodeview?.classList.contains('mermaid-nodeview--preview')).toBe(true);
    expect(previewButton?.textContent).toBe('图表');

    const { $from } = editor.state.selection;
    expect($from.parent.type.name).toBe('paragraph');
    const indexInParent = $from.index($from.depth - 1);
    const prev =
      indexInParent > 0
        ? $from.node($from.depth - 1).child(indexInParent - 1)
        : null;
    expect(prev?.type.name).toBe('codeBlock');
    expect(prev?.attrs.language).toBe('mermaid');

    editor.destroy();
    div.remove();
  });

  it('places caret after block when clicking preview while in preview mode', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
          },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'after' }],
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    // 先把光标放进源码区（切源码再切回预览后点预览）
    const buttons = Array.from(div.querySelectorAll('.mermaid-toolbar__button'));
    const sourceButton = buttons.find((button) => button.textContent === '源码');
    const previewButton = buttons.find((button) => button.textContent === '图表');
    sourceButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flushMicrotasks();
    previewButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flushMicrotasks();

    const preview = div.querySelector('.mermaid-preview') as HTMLElement;
    preview.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    const { $from } = editor.state.selection;
    expect($from.parent.type.name).toBe('paragraph');
    expect($from.parent.textContent).toBe('after');

    editor.destroy();
    div.remove();
  });

  it('defaults to code mode for empty mermaid block', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const nodeview = div.querySelector('.mermaid-nodeview') as HTMLElement | null;
    const codeButton = div.querySelector(
      '.mermaid-toolbar__button[aria-pressed="true"]',
    ) as HTMLButtonElement | null;

    expect(nodeview?.classList.contains('mermaid-nodeview--code')).toBe(true);
    expect(codeButton?.textContent).toBe('源码');

    editor.destroy();
    div.remove();
  });

  it('switches to code mode when code button is clicked', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const nodeview = div.querySelector('.mermaid-nodeview') as HTMLElement;
    const codeButton = Array.from(
      div.querySelectorAll('.mermaid-toolbar__button'),
    ).find((button) => button.textContent === '源码') as HTMLButtonElement;

    codeButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    expect(nodeview.classList.contains('mermaid-nodeview--code')).toBe(true);
    expect(codeButton.getAttribute('aria-pressed')).toBe('true');

    editor.destroy();
    div.remove();
  });

  it('preserves multiline content when editing in code mode', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD' }],
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const codeButton = Array.from(
      div.querySelectorAll('.mermaid-toolbar__button'),
    ).find((button) => button.textContent === '源码') as HTMLButtonElement;
    codeButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    const pos = editor.state.selection.from;
    editor.view.dispatch(editor.state.tr.insertText('\n  A --> B', pos));

    const json = editor.getJSON();
    const codeBlock = json.content?.find((n) => n.type === 'codeBlock');
    expect(codeBlock?.content?.[0]).toMatchObject({
      type: 'text',
      text: 'graph TD\n  A --> B',
    });
    expect(json.content?.filter((n) => n.type === 'codeBlock').length).toBe(1);

    editor.destroy();
    div.remove();
  });

  it('shows inline parse error and suppresses global mermaid error DOM', async () => {
    vi.mocked(mermaid.render).mockRejectedValueOnce(new Error('parse failed'));

    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'grahp LR\n  A --> B' }],
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const preview = div.querySelector('.mermaid-preview') as HTMLElement;
    expect(preview.textContent).toContain('(Mermaid 解析错误)');
    expect(document.body.textContent).not.toContain('Syntax error in text');

    expect(vi.mocked(mermaid.initialize)).toHaveBeenCalledWith(
      expect.objectContaining({ suppressErrorRendering: true }),
    );

    editor.destroy();
    div.remove();
  });

  it('switches back to preview when preview button is clicked', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const nodeview = div.querySelector('.mermaid-nodeview') as HTMLElement;
    const buttons = Array.from(div.querySelectorAll('.mermaid-toolbar__button'));
    const codeButton = buttons.find((button) => button.textContent === '源码') as HTMLButtonElement;
    const previewButton = buttons.find((button) => button.textContent === '图表') as HTMLButtonElement;

    codeButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    previewButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    expect(nodeview.classList.contains('mermaid-nodeview--preview')).toBe(true);
    expect(previewButton.getAttribute('aria-pressed')).toBe('true');

    editor.destroy();
    div.remove();
  });

  it('returns to the chart when the caret leaves the source', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
          },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'after mermaid' }],
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const nodeview = div.querySelector('.mermaid-nodeview') as HTMLElement;
    const codeButton = Array.from(
      div.querySelectorAll('.mermaid-toolbar__button'),
    ).find((button) => button.textContent === '源码') as HTMLButtonElement;

    codeButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    editor.commands.focus('end');
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await flushMicrotasks();

    expect(nodeview.classList.contains('mermaid-nodeview--preview')).toBe(true);
    expect(editor.state.selection.$from.parent.type.name).toBe('paragraph');

    editor.destroy();
    div.remove();
  });

  it('does not duplicate mermaid blocks in document JSON', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'codeBlock',
          attrs: { language: 'mermaid' },
          content: [{ type: 'text', text: 'graph TD\n  A --> C' }],
        },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const jsonAfter = editor.getJSON();
    const codeBlocks = jsonAfter.content?.filter((n) => n.type === 'codeBlock') ?? [];
    expect(codeBlocks.length).toBe(1);
    expect(contentIncludesText(codeBlocks[0]?.content, 'A --> C')).toBe(true);

    // 不应把 mermaid 源码泄漏为独立 paragraph
    const leaked = jsonAfter.content?.filter(
      (n) => n.type === 'paragraph' && contentIncludesText(n.content, 'graph TD'),
    );
    expect(leaked?.length ?? 0).toBe(0);

    editor.destroy();
    div.remove();
  });

  it('opens mermaid source when arrowing in from a paragraph or a table cell', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidWithTableExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableCell',
                    content: [
                      { type: 'paragraph', content: [{ type: 'text', text: 'cell' }] },
                    ],
                  },
                ],
              },
            ],
          },
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
          },
          { type: 'paragraph', content: [{ type: 'text', text: 'after' }] },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const nodeview = div.querySelector('.mermaid-nodeview') as HTMLElement;
    expect(nodeview.classList.contains('mermaid-nodeview--preview')).toBe(true);

    editor.commands.setTextSelection(textPos(editor, 'cell', 'end'));
    expect(pressArrow(editor, 'ArrowDown')).toBe(true);
    expect(div.querySelector('.mermaid-nodeview')?.classList.contains('mermaid-nodeview--code')).toBe(true);
    expect(editor.state.selection.$from.parent.type.name).toBe('codeBlock');
    expect(editor.state.selection.$from.parentOffset).toBe(0);

    const chartButton = Array.from(div.querySelectorAll('.mermaid-toolbar__button')).find(
      (button) => button.textContent === '图表',
    );
    chartButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(nodeview.classList.contains('mermaid-nodeview--preview')).toBe(true);

    editor.commands.setTextSelection(textPos(editor, 'after', 'start'));
    expect(pressArrow(editor, 'ArrowUp')).toBe(true);
    expect(nodeview.classList.contains('mermaid-nodeview--code')).toBe(true);
    expect(editor.state.selection.$from.parent.type.name).toBe('codeBlock');
    expect(editor.state.selection.$from.parentOffset).toBe('graph TD\n  A --> B'.length);

    editor.destroy();
    div.remove();
  });

  it('does not leave the table when another row is in the arrow direction', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidWithTableExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
          },
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableCell',
                    content: [
                      { type: 'paragraph', content: [{ type: 'text', text: 'top' }] },
                    ],
                  },
                ],
              },
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableCell',
                    content: [
                      { type: 'paragraph', content: [{ type: 'text', text: 'bottom' }] },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    editor.commands.setTextSelection(textPos(editor, 'top', 'end'));
    pressArrow(editor, 'ArrowDown');
    const { $from } = editor.state.selection;
    let inTable = false;
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      if ($from.node(depth).type.name === 'table') {
        inTable = true;
      }
    }
    expect(inTable).toBe(true);
    expect(div.querySelector('.mermaid-nodeview')?.classList.contains('mermaid-nodeview--preview')).toBe(true);

    editor.destroy();
    div.remove();
  });

  it('shows mermaid source while readonly without accepting edits', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: mermaidEditorExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
          },
        ],
      },
    });

    await flushMicrotasks();
    await flushMicrotasks();

    editor.setEditable(false);
    const nodeview = div.querySelector('.mermaid-nodeview') as HTMLElement;
    expect(nodeview.classList.contains('mermaid-nodeview--preview')).toBe(true);

    const sourceButton = Array.from(div.querySelectorAll('.mermaid-toolbar__button')).find(
      (button) => button.textContent === '源码',
    );
    const previewButton = Array.from(div.querySelectorAll('.mermaid-toolbar__button')).find(
      (button) => button.textContent === '图表',
    );

    sourceButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await new Promise((resolve) => {
      requestAnimationFrame(() => resolve(undefined));
    });

    expect(nodeview.classList.contains('mermaid-nodeview--code')).toBe(true);
    const code = div.querySelector('.mermaid-source code') as HTMLElement;
    expect(code.getAttribute('contenteditable')).toBe('false');
    expect(editor.getText()).toContain('A --> B');

    previewButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(nodeview.classList.contains('mermaid-nodeview--preview')).toBe(true);

    sourceButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(nodeview.classList.contains('mermaid-nodeview--code')).toBe(true);
    expect(editor.state.doc.firstChild?.textContent).toBe('graph TD\n  A --> B');

    editor.destroy();
    div.remove();
  });

  describe('copy button', () => {
    let writeText: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText },
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('renders copy button and copies mermaid source', async () => {
      const div = document.createElement('div');
      document.body.appendChild(div);

      const editor = new Editor({
        element: div,
        extensions: mermaidEditorExtensions,
        content: {
          type: 'doc',
          content: [
            {
              type: 'codeBlock',
              attrs: { language: 'mermaid' },
              content: [{ type: 'text', text: 'graph TD\n  A --> B' }],
            },
          ],
        },
      });

      await flushMicrotasks();
      await flushMicrotasks();

      const copyButton = div.querySelector('.mermaid-toolbar__copy') as HTMLButtonElement;
      expect(copyButton?.textContent).toBe('复制');

      copyButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

      await vi.waitFor(() => {
        expect(writeText).toHaveBeenCalledWith('graph TD\n  A --> B');
      });
      expect(copyButton.textContent).toBe('已复制');
      expect(editor.state.selection.$from.parent.type.name).toBe('codeBlock');

      editor.destroy();
      div.remove();
    });
  });
});
