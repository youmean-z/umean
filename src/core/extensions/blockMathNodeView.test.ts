import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Editor, type JSONContent } from '@tiptap/core';
import { InlineMath } from '@tiptap/extension-mathematics';
import { NodeSelection } from '@tiptap/pm/state';
import { Table } from '@tiptap/extension-table';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableRow } from '@tiptap/extension-table-row';
import StarterKit from '@tiptap/starter-kit';

import {
  BlockMathWithNodeView,
  resizeBlockMathSourceArea,
  resetBlockMathNodeViewsForTests,
} from './blockMathNodeView';
import { InlineMathUnwrap } from './inlineMathUnwrap';

vi.mock('katex', () => ({
  default: {
    render: vi.fn((_latex: string, el: HTMLElement) => {
      el.textContent = 'katex-rendered';
    }),
  },
}));

function createMathEditor(content: JSONContent) {
  const div = document.createElement('div');
  document.body.appendChild(div);

  const editor = new Editor({
    element: div,
    extensions: [
      StarterKit,
      InlineMath.configure({ katexOptions: { throwOnError: false } }),
      InlineMathUnwrap,
      BlockMathWithNodeView.configure({
        katexOptions: { throwOnError: false, displayMode: true },
      }),
    ],
    content,
  });

  return { editor, div };
}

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

const tableExtensions = [
  Table,
  TableRow,
  TableHeader,
  TableCell,
];

function createTableMathEditor(content: JSONContent) {
  const div = document.createElement('div');
  document.body.appendChild(div);

  const editor = new Editor({
    element: div,
    extensions: [
      StarterKit,
      ...tableExtensions,
      InlineMath.configure({ katexOptions: { throwOnError: false } }),
      InlineMathUnwrap,
      BlockMathWithNodeView.configure({
        katexOptions: { throwOnError: false, displayMode: true },
      }),
    ],
    content,
  });

  return { editor, div };
}

function tableWithCell(text: string): JSONContent {
  return {
    type: 'table',
    content: [
      {
        type: 'tableRow',
        content: [
          {
            type: 'tableCell',
            content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
          },
        ],
      },
    ],
  };
}

beforeEach(() => {
  resetBlockMathNodeViewsForTests();
});

describe('BlockMathNodeView', () => {
  it('renders block math with toolbar', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        {
          type: 'blockMath',
          attrs: { latex: '\\sum_{i=1}^{n} i' },
        },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    expect(div.querySelector('.block-math-nodeview')).not.toBeNull();
    expect(div.querySelector('.block-math-toolbar')).not.toBeNull();
    expect(div.querySelector('.block-math-toolbar__copy')?.textContent).toBe('复制');

    const sourceButton = Array.from(
      div.querySelectorAll('.block-math-toolbar__button'),
    ).find((button) => button.textContent === '源码');
    expect(sourceButton).toBeDefined();

    editor.destroy();
    div.remove();
  });

  it('shows preview by default when block has latex', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        {
          type: 'blockMath',
          attrs: { latex: 'E=mc^2' },
        },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const nodeview = div.querySelector('.block-math-nodeview') as HTMLElement;
    expect(nodeview.classList.contains('block-math-nodeview--preview')).toBe(true);

    const { $from } = editor.state.selection;
    expect($from.parent.type.name).toBe('paragraph');
    const indexInParent = $from.index($from.depth - 1);
    const prev =
      indexInParent > 0
        ? $from.node($from.depth - 1).child(indexInParent - 1)
        : null;
    expect(prev?.type.name).toBe('blockMath');

    editor.destroy();
    div.remove();
  });

  it('places caret after block when switching back to preview', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        {
          type: 'blockMath',
          attrs: { latex: 'E=mc^2' },
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'after math' }],
        },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const sourceButton = Array.from(
      div.querySelectorAll('.block-math-toolbar__button'),
    ).find((button) => button.textContent === '源码');
    const previewButton = Array.from(
      div.querySelectorAll('.block-math-toolbar__button'),
    ).find((button) => button.textContent === '公式');

    sourceButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flushMicrotasks();

    const nodeview = div.querySelector('.block-math-nodeview') as HTMLElement;
    expect(nodeview.classList.contains('block-math-nodeview--edit')).toBe(true);

    previewButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flushMicrotasks();

    expect(nodeview.classList.contains('block-math-nodeview--preview')).toBe(true);
    const { $from } = editor.state.selection;
    expect($from.parent.type.name).toBe('paragraph');
    expect($from.parent.textContent).toBe('after math');

    editor.destroy();
    div.remove();
  });

  it('shows the formula graphic when the source caret goes away', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        { type: 'blockMath', attrs: { latex: 'E=mc^2' } },
        { type: 'paragraph', content: [{ type: 'text', text: 'after math' }] },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const sourceButton = Array.from(
      div.querySelectorAll('.block-math-toolbar__button'),
    ).find((button) => button.textContent === '源码');
    sourceButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await new Promise((resolve) => requestAnimationFrame(resolve));

    const nodeview = div.querySelector('.block-math-nodeview') as HTMLElement;
    const source = div.querySelector('.block-math-source') as HTMLTextAreaElement;
    expect(nodeview.classList.contains('block-math-nodeview--edit')).toBe(true);

    editor.commands.focus('end');
    source.blur();
    await flushMicrotasks();

    expect(nodeview.classList.contains('block-math-nodeview--preview')).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe('after math');

    editor.destroy();
    div.remove();
  });

  it('defaults to edit mode for empty block math', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [{ type: 'blockMath', attrs: { latex: '' } }],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const nodeview = div.querySelector('.block-math-nodeview') as HTMLElement;
    expect(nodeview.classList.contains('block-math-nodeview--edit')).toBe(true);

    editor.destroy();
    div.remove();
  });

  it('deletes block when empty source Backspace at start', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        { type: 'blockMath', attrs: { latex: '' } },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'after' }],
        },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const source = div.querySelector('.block-math-source') as HTMLTextAreaElement;
    expect(source).not.toBeNull();
    source.focus();
    source.setSelectionRange(0, 0);
    source.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Backspace',
        bubbles: true,
        cancelable: true,
      }),
    );

    expect(editor.state.doc.content.childCount).toBe(2);
    expect(editor.state.doc.firstChild?.type.name).toBe('paragraph');
    expect(editor.state.doc.firstChild?.textContent).toBe('');
    expect(editor.state.doc.child(1).textContent).toBe('after');
    expect(editor.state.selection.$from.parent.textContent).toBe('');

    editor.destroy();
    div.remove();
  });

  it('does not delete block on Backspace when source has content', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [{ type: 'blockMath', attrs: { latex: '' } }],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const source = div.querySelector('.block-math-source') as HTMLTextAreaElement;
    source.value = 'x';
    source.dispatchEvent(new Event('input', { bubbles: true }));
    source.setSelectionRange(1, 1);
    source.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Backspace',
        bubbles: true,
        cancelable: true,
      }),
    );

    expect(editor.state.doc.firstChild?.type.name).toBe('blockMath');
    expect(editor.state.doc.firstChild?.attrs.latex).toBe('x');

    editor.destroy();
    div.remove();
  });

  it('deletes selected blockMath via deleteSelection', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        { type: 'blockMath', attrs: { latex: 'E=mc^2' } },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'after' }],
        },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    editor.view.dom.blur();
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)),
    );
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.commands.deleteSelection()).toBe(true);

    expect(editor.state.doc.firstChild?.type.name).toBe('paragraph');
    expect(editor.state.doc.firstChild?.textContent).toBe('after');

    editor.destroy();
    div.remove();
  });

  it('creates empty block math from $$$ input rule', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: '$$$' }],
        },
      ],
    });

    editor.commands.focus('end');
    const from = editor.state.selection.from;
    const defaultInsert = () => editor.state.tr.insertText(' ');
    const handled = editor.view.someProp(
      'handleTextInput',
      (handler) => handler(editor.view, from, from, ' ', defaultInsert),
    );
    expect(handled).toBe(true);

    await flushMicrotasks();
    await flushMicrotasks();

    expect(editor.state.doc.firstChild?.type.name).toBe('blockMath');

    editor.destroy();
    div.remove();
  });

  it('auto-resizes source textarea based on content', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [{ type: 'blockMath', attrs: { latex: '' } }],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const sourceArea = div.querySelector('.block-math-source') as HTMLTextAreaElement;
    const emptyHeight = Number.parseFloat(sourceArea.style.height);

    sourceArea.value = 'E=mc^2\n\\sum_{i=1}^{n} i\n\\int_0^1 x^2 dx';
    sourceArea.dispatchEvent(new Event('input', { bubbles: true }));

    const expandedHeight = Number.parseFloat(sourceArea.style.height);
    expect(expandedHeight).toBeGreaterThan(emptyHeight);
    expect(sourceArea.style.overflow).not.toBe('scroll');

    editor.destroy();
    div.remove();
  });

  it('resizeBlockMathSourceArea sets inline height from scrollHeight', () => {
    const sourceArea = document.createElement('textarea');
    sourceArea.className = 'block-math-source';
    sourceArea.style.width = '480px';
    sourceArea.value = 'line1\nline2\nline3';
    document.body.appendChild(sourceArea);

    resizeBlockMathSourceArea(sourceArea);

    expect(sourceArea.style.height).not.toBe('');
    expect(Number.parseFloat(sourceArea.style.height)).toBeGreaterThan(0);

    resizeBlockMathSourceArea(sourceArea);
    const singleLineHeight = Number.parseFloat(sourceArea.style.height);
    sourceArea.value = 'line1\nline2\nline3\nline4\nline5';
    resizeBlockMathSourceArea(sourceArea);
    expect(Number.parseFloat(sourceArea.style.height)).toBeGreaterThan(singleLineHeight);

    sourceArea.remove();
  });

  it('enters formula source from the neighboring paragraphs with arrow keys', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'before' }] },
        { type: 'blockMath', attrs: { latex: 'E=mc^2' } },
        { type: 'paragraph', content: [{ type: 'text', text: 'after' }] },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const beforeEnd = editor.state.doc.firstChild!.nodeSize - 1;
    editor.commands.setTextSelection(beforeEnd);
    const down = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    const handledDown =
      editor.view.someProp('handleKeyDown', (handler) =>
        handler(editor.view, down),
      ) ?? false;

    const source = div.querySelector('.block-math-source') as HTMLTextAreaElement;
    expect(handledDown).toBe(true);
    expect(down.defaultPrevented).toBe(true);
    expect(
      div.querySelector('.block-math-nodeview')?.classList.contains(
        'block-math-nodeview--edit',
      ),
    ).toBe(true);
    expect(document.activeElement).toBe(source);
    expect(source.selectionStart).toBe(0);

    const afterStart =
      editor.state.doc.firstChild!.nodeSize +
      editor.state.doc.child(1).nodeSize +
      1;
    editor.view.dom.focus();
    editor.commands.setTextSelection(afterStart);
    const up = new KeyboardEvent('keydown', {
      key: 'ArrowUp',
      bubbles: true,
      cancelable: true,
    });
    const handledUp =
      editor.view.someProp('handleKeyDown', (handler) =>
        handler(editor.view, up),
      ) ?? false;

    expect(handledUp).toBe(true);
    expect(source.selectionStart).toBe('E=mc^2'.length);

    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.activeElement).toBe(source);
    expect(source.selectionStart).toBe('E=mc^2'.length);

    editor.destroy();
    div.remove();
  });

  it('enters formula source from the last table cell and from a list item', async () => {
    const down = createTableMathEditor({
      type: 'doc',
      content: [
        tableWithCell('below'),
        { type: 'blockMath', attrs: { latex: 'a+b' } },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    down.editor.commands.setTextSelection(textPos(down.editor, 'below', 'end'));
    expect(pressArrow(down.editor, 'ArrowDown')).toBe(true);
    const lower = down.div.querySelector('.block-math-source') as HTMLTextAreaElement;
    expect(lower.closest('.block-math-nodeview')?.classList.contains('block-math-nodeview--edit')).toBe(true);
    expect(document.activeElement).toBe(lower);
    expect(lower.selectionStart).toBe(0);
    down.editor.destroy();
    down.div.remove();

    const up = createTableMathEditor({
      type: 'doc',
      content: [
        { type: 'blockMath', attrs: { latex: 'E=mc^2' } },
        tableWithCell('above'),
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();
    const inserted = up.editor.state.doc.child(1);
    if (inserted.type.name === 'paragraph') {
      const from = up.editor.state.doc.firstChild!.nodeSize;
      up.editor.view.dispatch(
        up.editor.state.tr.delete(from, from + inserted.nodeSize),
      );
    }

    up.editor.commands.setTextSelection(textPos(up.editor, 'above', 'start'));
    expect(pressArrow(up.editor, 'ArrowUp')).toBe(true);
    const upper = up.div.querySelector('.block-math-source') as HTMLTextAreaElement;
    expect(upper.closest('.block-math-nodeview')?.classList.contains('block-math-nodeview--edit')).toBe(true);
    expect(document.activeElement).toBe(upper);
    expect(upper.selectionStart).toBe('E=mc^2'.length);
    up.editor.destroy();
    up.div.remove();

    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'item' }] },
              ],
            },
          ],
        },
        { type: 'blockMath', attrs: { latex: 'a+b' } },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    editor.commands.setTextSelection(textPos(editor, 'item', 'end'));
    expect(pressArrow(editor, 'ArrowDown')).toBe(true);
    const source = div.querySelector('.block-math-source') as HTMLTextAreaElement;
    expect(document.activeElement).toBe(source);
    expect(source.selectionStart).toBe(0);

    editor.destroy();
    div.remove();
  });

  it('does not leave the table when another row is in the arrow direction', async () => {
    const { editor, div } = createTableMathEditor({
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
        { type: 'blockMath', attrs: { latex: 'E=mc^2' } },
      ],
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
    expect(
      div.querySelector('.block-math-nodeview')?.classList.contains('block-math-nodeview--preview'),
    ).toBe(true);

    editor.destroy();
    div.remove();
  });

  it('leaves formula source to the neighboring paragraphs with arrow keys', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'before' }] },
        { type: 'blockMath', attrs: { latex: 'E=mc^2' } },
        { type: 'paragraph', content: [{ type: 'text', text: 'after' }] },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const source = div.querySelector('.block-math-source') as HTMLTextAreaElement;
    source.focus();
    source.setSelectionRange(0, 0);
    source.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowUp',
        bubbles: true,
        cancelable: true,
      }),
    );

    expect(editor.state.selection.$from.parent.textContent).toBe('before');
    expect(editor.state.selection.$from.parentOffset).toBe('before'.length);

    source.focus();
    source.setSelectionRange(source.value.length, source.value.length);
    source.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      }),
    );

    expect(editor.state.selection.$from.parent.textContent).toBe('after');
    expect(editor.state.selection.$from.parentOffset).toBe(0);

    editor.destroy();
    div.remove();
  });

  it('inserts a paragraph under the formula on the third enter', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        { type: 'blockMath', attrs: { latex: 'E=mc^2' } },
        { type: 'paragraph', content: [{ type: 'text', text: 'after' }] },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const sourceButton = Array.from(
      div.querySelectorAll('.block-math-toolbar__button'),
    ).find((button) => button.textContent === '源码');
    sourceButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    const source = div.querySelector('.block-math-source') as HTMLTextAreaElement;
    source.value = 'E=mc^2\n\n';
    source.focus();
    source.setSelectionRange(source.value.length, source.value.length);
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    source.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(editor.state.doc.firstChild?.attrs.latex).toBe('E=mc^2');
    expect(editor.state.doc.child(1).type.name).toBe('paragraph');
    expect(editor.state.doc.child(1).textContent).toBe('');
    expect(editor.state.doc.child(2).textContent).toBe('after');
    expect(editor.state.selection.$from.parent.textContent).toBe('');

    editor.destroy();
    div.remove();
  });

  it('exits the formula on mobile beforeinput when the source ends with two newlines', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [{ type: 'blockMath', attrs: { latex: 'E=mc^2\n\n' } }],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    const sourceButton = Array.from(
      div.querySelectorAll('.block-math-toolbar__button'),
    ).find((button) => button.textContent === '源码');
    sourceButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    const source = div.querySelector('.block-math-source') as HTMLTextAreaElement;
    source.focus();
    source.setSelectionRange(source.value.length, source.value.length);
    const event = new InputEvent('beforeinput', {
      inputType: 'insertParagraph',
      bubbles: true,
      cancelable: true,
    });
    source.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(editor.state.doc.firstChild?.attrs.latex).toBe('E=mc^2');
    expect(editor.state.selection.$from.parent.type.name).toBe('paragraph');

    editor.destroy();
    div.remove();
  });

  it('shows block math source while readonly without writing latex', async () => {
    const { editor, div } = createMathEditor({
      type: 'doc',
      content: [
        {
          type: 'blockMath',
          attrs: { latex: 'E=mc^2' },
        },
      ],
    });

    await flushMicrotasks();
    await flushMicrotasks();

    editor.setEditable(false);
    const nodeview = div.querySelector('.block-math-nodeview') as HTMLElement;
    expect(nodeview.classList.contains('block-math-nodeview--preview')).toBe(true);

    const sourceButton = Array.from(
      div.querySelectorAll('.block-math-toolbar__button'),
    ).find((button) => button.textContent === '源码');
    const previewButton = Array.from(
      div.querySelectorAll('.block-math-toolbar__button'),
    ).find((button) => button.textContent === '公式');

    sourceButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await new Promise((resolve) => {
      requestAnimationFrame(() => resolve(undefined));
    });

    expect(nodeview.classList.contains('block-math-nodeview--edit')).toBe(true);
    const source = div.querySelector('.block-math-source') as HTMLTextAreaElement;
    expect(source.readOnly).toBe(true);

    source.value = 'x^2';
    source.dispatchEvent(new Event('input', { bubbles: true }));
    expect(editor.state.doc.firstChild?.attrs.latex).toBe('E=mc^2');

    previewButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(nodeview.classList.contains('block-math-nodeview--preview')).toBe(true);
    expect(editor.state.doc.firstChild?.attrs.latex).toBe('E=mc^2');

    editor.setEditable(true);
    sourceButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flushMicrotasks();
    expect(source.readOnly).toBe(false);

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

    it('copies block math source and focuses source editor', async () => {
      const { editor, div } = createMathEditor({
        type: 'doc',
        content: [{ type: 'blockMath', attrs: { latex: 'E=mc^2' } }],
      });

      await flushMicrotasks();
      await flushMicrotasks();

      const copyButton = div.querySelector('.block-math-toolbar__copy') as HTMLButtonElement;
      copyButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

      await vi.waitFor(() => {
        expect(writeText).toHaveBeenCalledWith('E=mc^2');
      });
      expect(copyButton.textContent).toBe('已复制');

      const nodeview = div.querySelector('.block-math-nodeview') as HTMLElement;
      expect(nodeview.classList.contains('block-math-nodeview--edit')).toBe(true);

      const sourceArea = div.querySelector('.block-math-source') as HTMLTextAreaElement;
      expect(document.activeElement).toBe(sourceArea);

      editor.destroy();
      div.remove();
    });
  });
});
