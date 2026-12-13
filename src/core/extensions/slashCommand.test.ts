import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Editor } from '@tiptap/core';

import { filterSlashItems, getDefaultSlashItems } from '../commands/slashItems';
import { createDefaultExtensions } from './defaultExtensions';
import { findSlashMatch, slashPluginKey } from './slashCommand';

function pressKey(editor: Editor, key: string): boolean {
  return (
    editor.view.someProp('handleKeyDown', (handler) =>
      handler(editor.view, new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })),
    ) ?? false
  );
}

function cell(type: 'tableHeader' | 'tableCell', text: string) {
  return {
    type,
    content: [
      text
        ? { type: 'paragraph', content: [{ type: 'text', text }] }
        : { type: 'paragraph' },
    ],
  };
}

describe('filterSlashItems', () => {
  it('filters by chinese keyword', () => {
    const items = [
      {
        id: 'toggleHeading1',
        action: 'toggleHeading1' as const,
        title: '一级标题',
        keywords: ['标题', 'h1'],
      },
      {
        id: 'insertTable',
        action: 'insertTable' as const,
        title: '表格',
        keywords: ['table'],
      },
    ];
    expect(filterSlashItems(items, '标题').map((i) => i.id)).toEqual([
      'toggleHeading1',
    ]);
    expect(filterSlashItems(items, 'table').map((i) => i.id)).toEqual([
      'insertTable',
    ]);
  });
});

describe('SlashCommand', () => {
  let editor: Editor;
  let element: HTMLElement;

  beforeEach(() => {
    element = document.createElement('div');
    element.className = 'umean-editor';
    document.body.appendChild(element);
    editor = new Editor({
      element,
      extensions: createDefaultExtensions({
        slash: {
          onRequest: ({ item, apply }) => {
            if (item.action === 'insertImage') {
              apply({ src: 'https://example.com/a.png' });
              return true;
            }
          },
        },
      }),
      content: '',
      contentType: 'markdown',
    });
  });

  afterEach(() => {
    editor.destroy();
    element.remove();
    document.querySelectorAll('.umean-slash').forEach((node) => node.remove());
  });

  it('registers slash extension by default', () => {
    const names = createDefaultExtensions().map((e) => e.name);
    expect(names).toContain('umeanSlashCommand');
  });

  it('can be disabled', () => {
    const names = createDefaultExtensions({ slash: false }).map((e) => e.name);
    expect(names).not.toContain('umeanSlashCommand');
  });

  it('findSlashMatch detects /query after whitespace', () => {
    editor.commands.setContent('hello /tab');
    editor.commands.focus('end');
    const match = findSlashMatch(editor.state, '/');
    expect(match).toMatchObject({ query: 'tab' });
  });

  it('activates plugin state when typing slash', () => {
    editor.commands.setContent('<p></p>');
    editor.commands.setTextSelection(1);
    editor.commands.insertContent('/');
    const slash = slashPluginKey.getState(editor.state);
    expect(slash?.active).toBe(true);
    expect(slash?.items.length).toBeGreaterThan(0);
  });

  it('filters items by query', () => {
    editor.commands.setContent('<p></p>');
    editor.commands.setTextSelection(1);
    editor.commands.insertContent('/表格');
    const slash = slashPluginKey.getState(editor.state);
    expect(slash?.active).toBe(true);
    expect(slash?.items.some((i) => i.action === 'insertTable')).toBe(true);
    expect(slash?.items.every((i) =>
      [i.title, i.id, i.action, ...(i.keywords ?? [])]
        .join(' ')
        .toLowerCase()
        .includes('表格') ||
      i.action === 'insertTable' ||
      (i.keywords ?? []).some((k) => k.includes('table') || k.includes('表格')),
    )).toBe(true);
  });

  it('Enter executes selected item and removes slash query', () => {
    editor.commands.setContent('<p></p>');
    editor.commands.setTextSelection(1);
    editor.commands.insertContent('/hr');
    // move activeIndex to horizontal rule if needed
    const slash = slashPluginKey.getState(editor.state);
    const hrIndex = slash?.items.findIndex((i) => i.action === 'setHorizontalRule') ?? -1;
    expect(hrIndex).toBeGreaterThanOrEqual(0);
    editor.view.dispatch(
      editor.state.tr.setMeta(slashPluginKey, { activeIndex: hrIndex }),
    );

    const handled = editor.view.someProp('handleKeyDown', (f) =>
      f(
        editor.view,
        new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    expect(handled).toBe(true);
    expect(editor.getHTML()).toContain('<hr');
    expect(editor.getText()).not.toContain('/hr');
  });

  it('ArrowDown and Enter in a list stay with the slash menu', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: '/' }] }],
            },
          ],
        },
      ],
    });
    let slashPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (slashPos < 0 && node.isText && node.text === '/') {
        slashPos = pos + 1;
      }
    });
    editor.commands.setTextSelection(slashPos);
    const before = slashPluginKey.getState(editor.state);
    expect(before?.active).toBe(true);
    const moved = pressKey(editor, 'ArrowDown');
    expect(moved).toBe(true);
    expect(slashPluginKey.getState(editor.state)?.activeIndex).toBe(
      ((before?.activeIndex ?? 0) + 1) % (before?.items.length ?? 1),
    );
    expect(editor.state.doc.firstChild?.childCount).toBe(1);

    const slash = slashPluginKey.getState(editor.state);
    const orderedIndex = slash?.items.findIndex((item) => item.action === 'toggleOrderedList') ?? -1;
    expect(orderedIndex).toBeGreaterThanOrEqual(0);
    editor.view.dispatch(editor.state.tr.setMeta(slashPluginKey, { activeIndex: orderedIndex }));
    expect(pressKey(editor, 'Enter')).toBe(true);
    const item = editor.state.doc.firstChild?.firstChild;
    expect(item?.childCount).toBe(2);
    expect(item?.child(1).type.name).toBe('orderedList');
    expect(editor.getText()).not.toContain('/');
  });

  it('mobile beforeinput Enter in a list confirms the slash item', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: '/' }] }],
            },
          ],
        },
      ],
    });
    let slashPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (slashPos < 0 && node.isText && node.text === '/') {
        slashPos = pos + 1;
      }
    });
    editor.commands.setTextSelection(slashPos);
    const slash = slashPluginKey.getState(editor.state);
    const orderedIndex = slash?.items.findIndex((item) => item.action === 'toggleOrderedList') ?? -1;
    editor.view.dispatch(editor.state.tr.setMeta(slashPluginKey, { activeIndex: orderedIndex }));
    const event = new InputEvent('beforeinput', {
      inputType: 'insertParagraph',
      cancelable: true,
      bubbles: true,
    });
    const handled =
      editor.view.someProp('handleDOMEvents', (handlers) =>
        handlers.beforeinput?.(editor.view, event),
      ) ?? false;
    expect(handled).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(editor.state.doc.firstChild?.firstChild?.child(1).type.name).toBe('orderedList');
  });

  it('Enter on the same list nests it and ignores the following paragraph input', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: '外层' }] },
                { type: 'paragraph', content: [{ type: 'text', text: '/' }] },
              ],
            },
          ],
        },
      ],
    });
    let slashPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (slashPos < 0 && node.isText && node.text === '/') {
        slashPos = pos + 1;
      }
    });
    editor.commands.setTextSelection(slashPos);
    const slash = slashPluginKey.getState(editor.state);
    const bulletIndex = slash?.items.findIndex((item) => item.action === 'toggleBulletList') ?? -1;
    expect(bulletIndex).toBeGreaterThanOrEqual(0);
    editor.view.dispatch(editor.state.tr.setMeta(slashPluginKey, { activeIndex: bulletIndex }));
    expect(pressKey(editor, 'Enter')).toBe(true);
    const host = editor.state.doc.firstChild?.firstChild;
    expect(host?.childCount).toBe(2);
    expect(host?.child(0).textContent).toBe('外层');
    expect(host?.child(1).type.name).toBe('bulletList');
    const afterEnter = editor.getJSON();
    const event = new InputEvent('beforeinput', {
      inputType: 'insertParagraph',
      cancelable: true,
      bubbles: true,
    });
    const handled =
      editor.view.someProp('handleDOMEvents', (handlers) =>
        handlers.beforeinput?.(editor.view, event),
      ) ?? false;
    expect(handled).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(editor.getJSON()).toEqual(afterEnter);
    expect(editor.state.selection.$from.node(-2).type.name).toBe('bulletList');
  });

  it('ArrowUp and ArrowDown in a table stay with the slash menu', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                cell('tableHeader', '/'),
                cell('tableHeader', ''),
              ],
            },
            {
              type: 'tableRow',
              content: [cell('tableCell', '下'), cell('tableCell', '')],
            },
          ],
        },
      ],
    });
    let slashPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (slashPos < 0 && node.isText && node.text === '/') {
        slashPos = pos + 1;
      }
    });
    editor.commands.setTextSelection(slashPos);
    const before = slashPluginKey.getState(editor.state);
    expect(before?.active).toBe(true);
    const cellBefore = editor.state.selection.$from.before(editor.state.selection.$from.depth - 1);
    expect(pressKey(editor, 'ArrowDown')).toBe(true);
    expect(pressKey(editor, 'ArrowUp')).toBe(true);
    expect(slashPluginKey.getState(editor.state)?.activeIndex).toBe(before?.activeIndex);
    expect(editor.state.selection.$from.before(editor.state.selection.$from.depth - 1)).toBe(
      cellBefore,
    );
    expect(editor.state.doc.textContent).toContain('/');
  });

  it('renders DOM menu while active', () => {
    editor.commands.setContent('<p></p>');
    editor.commands.setTextSelection(1);
    editor.commands.insertContent('/');
    const menu = document.querySelector('.umean-slash') as HTMLElement | null;
    expect(menu).toBeTruthy();
    expect(menu!.style.display).not.toBe('none');
    expect(menu!.querySelectorAll('.umean-slash-item').length).toBeGreaterThan(0);
    expect(menu!.parentElement).toBe(document.body);
  });
});

describe('getDefaultSlashItems headingPolicy', () => {
  it('hides h1 in document mode', () => {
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

    const ids = getDefaultSlashItems(editor).map((item) => item.id);
    expect(ids).not.toContain('toggleHeading1');
    expect(ids).toContain('toggleHeading2');

    editor.destroy();
    element.remove();
  });

  it('hides h1 in chunk mode', () => {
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

    const ids = getDefaultSlashItems(editor).map((item) => item.id);
    expect(ids).not.toContain('toggleHeading1');
    expect(ids).toContain('toggleHeading2');

    editor.destroy();
    element.remove();
  });
});

describe('computeSlashMenuPosition', () => {
  it('opens below when there is enough space', async () => {
    const { computeSlashMenuPosition } = await import('./slashCommand');
    const pos = computeSlashMenuPosition({
      caret: { top: 40, bottom: 56, left: 20 },
      menu: { width: 220, height: 200 },
      viewport: { width: 800, height: 600 },
    });
    expect(pos.preferAbove).toBe(false);
    expect(pos.top).toBe(62);
  });

  it('flips above when near viewport bottom', async () => {
    const { computeSlashMenuPosition } = await import('./slashCommand');
    const pos = computeSlashMenuPosition({
      caret: { top: 170, bottom: 186, left: 20 },
      menu: { width: 220, height: 200 },
      viewport: { width: 800, height: 200 },
    });
    expect(pos.preferAbove).toBe(true);
    expect(pos.top).toBeLessThan(170);
  });
});
