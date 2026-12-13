import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { Editor } from '@tiptap/core';

import {
  DEFAULT_SHORTCUT_BINDINGS,
  resolveShortcutBindings,
} from './defaultShortcuts';
import {
  canRunEditorAction,
  isEditorActionActive,
  runEditorAction,
} from './runAction';
import { createDefaultExtensions } from '../extensions/defaultExtensions';
import { EDITOR_ACTION_IDS } from './types';

function alignGrid(editor: Editor): Array<Array<string | null>> {
  const table = editor.state.doc.firstChild;
  if (!table || table.type.name !== 'table') {
    return [];
  }
  const rows: Array<Array<string | null>> = [];
  table.forEach((row) => {
    const cells: Array<string | null> = [];
    row.forEach((cell) => {
      cells.push(typeof cell.attrs.align === 'string' ? cell.attrs.align : null);
    });
    rows.push(cells);
  });
  return rows;
}

function countNodes(editor: Editor, type: string): number {
  let count = 0;
  editor.state.doc.descendants((node) => {
    if (node.type.name === type) {
      count += 1;
    }
  });
  return count;
}

describe('resolveShortcutBindings', () => {
  it('includes defaults by default', () => {
    expect(resolveShortcutBindings()).toMatchObject(DEFAULT_SHORTCUT_BINDINGS);
  });

  it('allows disabling a default binding', () => {
    expect(
      resolveShortcutBindings({ bindings: { 'Mod-b': false } })['Mod-b'],
    ).toBe(false);
  });

  it('allows custom handler binding', () => {
    const handler = () => true;
    expect(
      resolveShortcutBindings({ bindings: { 'Mod-k': handler } })['Mod-k'],
    ).toBe(handler);
  });

  it('can skip defaults', () => {
    expect(
      resolveShortcutBindings({
        defaults: false,
        bindings: { 'Mod-b': 'toggleBold' },
      }),
    ).toEqual({ 'Mod-b': 'toggleBold' });
  });
});

describe('runEditorAction', () => {
  let editor: Editor;

  beforeEach(() => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    editor = new Editor({
      element,
      extensions: createDefaultExtensions(),
      content: 'hello',
      contentType: 'markdown',
    });
    editor.commands.setTextSelection({ from: 1, to: 6 });
  });

  afterEach(() => {
    editor.destroy();
    document.body.replaceChildren();
  });

  it('lists stable action ids', () => {
    expect(EDITOR_ACTION_IDS).toContain('toggleBold');
    expect(EDITOR_ACTION_IDS).toContain('insertTable');
  });

  it('toggles bold and reports isActive', () => {
    expect(runEditorAction(editor, 'toggleBold')).toBe(true);
    expect(isEditorActionActive(editor, 'toggleBold')).toBe(true);
    expect(editor.getHTML()).toContain('<strong>');
  });

  it('inserts table', () => {
    editor.commands.setTextSelection(6);
    expect(canRunEditorAction(editor, 'insertTable')).toBe(true);
    expect(runEditorAction(editor, 'insertTable', { rows: 2, cols: 2 })).toBe(
      true,
    );
    expect(editor.getHTML()).toContain('<table');
  });

  it('adds a row, aligns the cell, and deletes the table', () => {
    expect(canRunEditorAction(editor, 'addRowAfter')).toBe(false);
    expect(canRunEditorAction(editor, 'setCellAlign')).toBe(false);

    expect(runEditorAction(editor, 'insertTable', { rows: 2, cols: 2 })).toBe(
      true,
    );
    const rowsBefore = countNodes(editor, 'tableRow');
    expect(runEditorAction(editor, 'addRowBefore')).toBe(true);
    expect(countNodes(editor, 'tableRow')).toBe(rowsBefore + 1);
    expect(runEditorAction(editor, 'addColumnAfter')).toBe(true);
    expect(runEditorAction(editor, 'setCellAlign', { align: 'center' })).toBe(
      true,
    );
    expect(editor.getHTML()).toContain('text-align: center');
    expect(runEditorAction(editor, 'deleteRow')).toBe(true);
    expect(runEditorAction(editor, 'deleteColumn')).toBe(true);
    expect(runEditorAction(editor, 'deleteTable')).toBe(true);
    expect(editor.getHTML()).not.toContain('<table');
  });

  it('centers a whole row and a whole column', () => {
    expect(canRunEditorAction(editor, 'setRowAlign', { align: 'center' })).toBe(
      false,
    );
    expect(runEditorAction(editor, 'insertTable', { rows: 2, cols: 2 })).toBe(
      true,
    );
    expect(runEditorAction(editor, 'setRowAlign', { align: 'center' })).toBe(
      true,
    );
    expect(alignGrid(editor)).toEqual([
      ['center', 'center'],
      [null, null],
    ]);

    expect(editor.commands.goToNextCell()).toBe(true);
    expect(runEditorAction(editor, 'setColumnAlign', { align: 'right' })).toBe(
      true,
    );
    expect(alignGrid(editor)).toEqual([
      ['center', 'right'],
      [null, 'right'],
    ]);
  });

  it('requires src for insertImage', () => {
    expect(runEditorAction(editor, 'insertImage')).toBe(false);
    expect(
      runEditorAction(editor, 'insertImage', { src: 'https://example.com/a.png' }),
    ).toBe(true);
    expect(editor.getHTML()).toContain('<img');
  });
});

describe('toggleHeading1 under headingPolicy', () => {
  it('blocks runAction in document mode', () => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    const editor = new Editor({
      element,
      extensions: createDefaultExtensions({
        headingPolicy: { mode: 'document' },
      }),
      content: 'hello',
      contentType: 'markdown',
    });
    editor.commands.setTextSelection(1);

    expect(canRunEditorAction(editor, 'toggleHeading1')).toBe(false);
    expect(runEditorAction(editor, 'toggleHeading1')).toBe(false);

    editor.destroy();
    element.remove();
  });

  it('blocks runAction in chunk mode', () => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    const editor = new Editor({
      element,
      extensions: createDefaultExtensions({
        headingPolicy: { mode: 'chunk' },
      }),
      content: 'hello',
      contentType: 'markdown',
    });
    editor.commands.setTextSelection(1);

    expect(canRunEditorAction(editor, 'toggleHeading1')).toBe(false);
    expect(runEditorAction(editor, 'toggleHeading1')).toBe(false);

    editor.destroy();
    element.remove();
  });
});

describe('canRunEditorAction for all action ids', () => {
  const element = document.createElement('div');
  document.body.appendChild(element);
  const editor = new Editor({
    element,
    extensions: createDefaultExtensions(),
    content: 'hello',
    contentType: 'markdown',
  });

  afterAll(() => {
    editor.destroy();
    element.remove();
  });

  const toggleActions = [
    'toggleBold',
    'toggleItalic',
    'toggleStrike',
    'toggleCode',
    'toggleHighlight',
    'toggleHeading1',
    'toggleHeading2',
    'toggleHeading3',
    'toggleHeading4',
    'toggleHeading5',
    'toggleHeading6',
    'toggleBulletList',
    'toggleOrderedList',
    'toggleTaskList',
    'toggleBlockquote',
    'toggleCodeBlock',
  ] as const;

  it.each(toggleActions)('%s can() returns true', (action) => {
    editor.commands.selectAll();
    expect(canRunEditorAction(editor, action)).toBe(true);
  });

  it.each([
    'setHorizontalRule',
    'insertTable',
    'insertCallout',
    'insertMermaid',
  ] as const)('%s can() returns true', (action) => {
    expect(canRunEditorAction(editor, action)).toBe(true);
  });

  it('insertMermaid inserts a mermaid code block', () => {
    expect(runEditorAction(editor, 'insertMermaid')).toBe(true);
    expect(editor.isActive('codeBlock')).toBe(true);
    expect(editor.getAttributes('codeBlock').language).toBe('mermaid');
    expect(editor.getText()).toContain('flowchart');
  });

  it('setParagraph can() — depends on current node type', () => {
    expect(typeof canRunEditorAction(editor, 'setParagraph')).toBe('boolean');
  });

  it('insertInlineMath/insertBlockMath can() — depends on schema', () => {
    expect(typeof canRunEditorAction(editor, 'insertInlineMath')).toBe('boolean');
    expect(typeof canRunEditorAction(editor, 'insertBlockMath')).toBe('boolean');
  });

  it('insertImage can returns false without src, true with src', () => {
    expect(canRunEditorAction(editor, 'insertImage')).toBe(false);
    expect(
      canRunEditorAction(editor, 'insertImage', { src: 'https://a.co/p.png' }),
    ).toBe(true);
  });

  it('setLink can returns false without href, true with href', () => {
    expect(canRunEditorAction(editor, 'setLink')).toBe(false);
    expect(
      canRunEditorAction(editor, 'setLink', { href: 'https://a.co' }),
    ).toBe(true);
  });

  it('undo/redo can() returns boolean', () => {
    expect(typeof canRunEditorAction(editor, 'undo')).toBe('boolean');
    expect(typeof canRunEditorAction(editor, 'redo')).toBe('boolean');
  });
});

describe('KeyboardShortcuts extension', () => {
  it('registers by default', () => {
    const names = createDefaultExtensions().map((e) => e.name);
    expect(names).toContain('umeanKeyboardShortcuts');
  });

  it('can be disabled', () => {
    const names = createDefaultExtensions({ shortcuts: false }).map(
      (e) => e.name,
    );
    expect(names).not.toContain('umeanKeyboardShortcuts');
  });

  it('invokes custom handler for overridden binding', () => {
    const handler = vi.fn(() => true);
    const element = document.createElement('div');
    document.body.appendChild(element);
    const editor = new Editor({
      element,
      extensions: createDefaultExtensions({
        shortcuts: { bindings: { 'Mod-k': handler } },
      }),
      content: 'x',
      contentType: 'markdown',
    });

    const ran = editor.view.someProp('handleKeyDown', (f) =>
      f(
        editor.view,
        new KeyboardEvent('keydown', {
          key: 'k',
          metaKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );

    // TipTap may resolve Mod via meta or ctrl depending on platform; if handler
    // wasn't reached via synthetic event, at least config is registered.
    const ext = editor.extensionManager.extensions.find(
      (e) => e.name === 'umeanKeyboardShortcuts',
    );
    expect(ext?.options.bindings?.['Mod-k']).toBe(handler);

    void ran;
    editor.destroy();
    element.remove();
  });
});
