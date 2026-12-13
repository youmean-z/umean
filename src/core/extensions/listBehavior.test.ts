import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Editor, type JSONContent } from '@tiptap/core';

import { createDefaultExtensions } from './defaultExtensions';
import { nearestListKind } from './listBehavior';

function dispatchKey(view: Editor['view'], key: 'Enter' | 'Backspace'): boolean {
  const event = new KeyboardEvent('keydown', { key, cancelable: true });
  return view.someProp('handleKeyDown', (handler) => handler(view, event)) ?? false;
}

function dispatchBeforeInput(
  view: Editor['view'],
  inputType: 'insertParagraph' | 'deleteContentBackward',
): boolean {
  const event = new InputEvent('beforeinput', {
    inputType,
    cancelable: true,
    bubbles: true,
  });
  return (
    view.someProp('handleDOMEvents', (handlers) => handlers.beforeinput?.(view, event)) ??
    false
  );
}

function paragraph(text: string): JSONContent {
  return text
    ? { type: 'paragraph', content: [{ type: 'text', text }] }
    : { type: 'paragraph' };
}

function item(type: 'listItem' | 'taskItem', blocks: JSONContent[], checked = false): JSONContent {
  return {
    type,
    attrs: type === 'taskItem' ? { checked } : undefined,
    content: blocks,
  };
}

function selectFirstEmpty(editor: Editor): void {
  let empty = -1;
  editor.state.doc.descendants((node, pos) => {
    if (empty < 0 && node.type.name === 'paragraph' && node.content.size === 0) {
      empty = pos;
    }
  });
  editor.commands.setTextSelection(empty + 1);
}

function selectTextEnd(editor: Editor, text: string): void {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found >= 0) {
      return false;
    }
    if (node.isText && node.text === text) {
      found = pos + text.length;
    }
    return undefined;
  });
  expect(found).toBeGreaterThan(0);
  editor.commands.setTextSelection(found);
}

function selectTextStart(editor: Editor, text: string): void {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found >= 0) {
      return false;
    }
    if (node.isText && node.text === text) {
      found = pos;
    }
    return undefined;
  });
  expect(found).toBeGreaterThan(0);
  editor.commands.setTextSelection(found);
}

describe('list editing', () => {
  let editor: Editor;
  let element: HTMLElement;

  beforeEach(() => {
    element = document.createElement('div');
    document.body.appendChild(element);
    editor = new Editor({
      element,
      extensions: createDefaultExtensions(),
    });
  });

  afterEach(() => {
    editor.destroy();
    element.remove();
  });

  it('Enter creates the next list item', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [item('listItem', [paragraph('买牛奶')])],
        },
      ],
    });
    selectTextEnd(editor, '买牛奶');
    expect(dispatchKey(editor.view, 'Enter')).toBe(true);
    const list = editor.state.doc.firstChild;
    expect(list?.type.name).toBe('bulletList');
    expect(list?.childCount).toBe(2);
    expect(list?.child(0).textContent).toBe('买牛奶');
    expect(list?.child(1).textContent).toBe('');
    expect(editor.state.selection.$from.node(-1)).toBe(list?.child(1));
  });

  it('Enter on an empty item leaves the list', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            item('listItem', [paragraph('买牛奶')]),
            item('listItem', [paragraph('')]),
          ],
        },
      ],
    });
    let empty = -1;
    editor.state.doc.descendants((node, pos) => {
      if (empty < 0 && node.type.name === 'paragraph' && node.content.size === 0) {
        empty = pos;
      }
    });
    editor.commands.setTextSelection(empty + 1);
    expect(dispatchKey(editor.view, 'Enter')).toBe(true);
    expect(editor.state.doc.child(0).type.name).toBe('bulletList');
    expect(editor.state.doc.child(0).childCount).toBe(1);
    expect(editor.state.doc.child(0).firstChild?.textContent).toBe('买牛奶');
    expect(editor.state.doc.child(1).type.name).toBe('paragraph');
    expect(editor.state.selection.$from.node(-1).type.name).toBe('doc');
  });

  it('Enter on an empty nested item becomes the next parent item', async () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'orderedList',
          content: [
            item('listItem', [
              paragraph('撒大的'),
              {
                type: 'bulletList',
                content: [
                  item('listItem', [
                    paragraph('阿斯顿'),
                    {
                      type: 'taskList',
                      content: [
                        item('taskItem', [paragraph('任务一')]),
                        item('taskItem', [paragraph('任务二')]),
                        item('taskItem', [paragraph('')]),
                      ],
                    },
                  ]),
                ],
              },
            ]),
          ],
        },
      ],
    });
    selectFirstEmpty(editor);
    expect(dispatchKey(editor.view, 'Enter')).toBe(true);
    expect(dispatchBeforeInput(editor.view, 'insertParagraph')).toBe(true);

    const ordered = editor.state.doc.firstChild;
    expect(ordered?.type.name).toBe('orderedList');
    expect(ordered?.childCount).toBe(1);
    const bullet = ordered?.firstChild?.child(1);
    expect(bullet?.type.name).toBe('bulletList');
    expect(bullet?.childCount).toBe(2);
    const host = bullet?.child(0);
    expect(host?.child(0).textContent).toBe('阿斯顿');
    expect(host?.child(1).type.name).toBe('taskList');
    expect(host?.child(1).childCount).toBe(2);
    expect(host?.childCount).toBe(2);
    expect(bullet?.child(1).textContent).toBe('');
    expect(editor.state.selection.$from.node(-2).type.name).toBe('bulletList');

    await Promise.resolve();
    expect(dispatchKey(editor.view, 'Enter')).toBe(true);
    const orderedAfter = editor.state.doc.firstChild;
    expect(orderedAfter?.type.name).toBe('orderedList');
    expect(orderedAfter?.childCount).toBe(2);
    expect(orderedAfter?.child(0).textContent).toContain('阿斯顿');
    expect(orderedAfter?.child(1).textContent).toBe('');
    expect(editor.state.selection.$from.node(-2).type.name).toBe('orderedList');
  });

  it('Enter on an empty extra line becomes the next item', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [item('listItem', [paragraph('买牛奶'), paragraph('')])],
        },
      ],
    });
    let empty = -1;
    editor.state.doc.descendants((node, pos) => {
      if (empty < 0 && node.type.name === 'paragraph' && node.content.size === 0) {
        empty = pos;
      }
    });
    editor.commands.setTextSelection(empty + 1);
    expect(dispatchKey(editor.view, 'Enter')).toBe(true);
    const list = editor.state.doc.firstChild;
    expect(list?.type.name).toBe('bulletList');
    expect(list?.childCount).toBe(2);
    expect(list?.child(0).childCount).toBe(1);
    expect(list?.child(0).textContent).toBe('买牛奶');
    expect(list?.child(1).textContent).toBe('');
    expect(editor.state.selection.$from.node(-1)).toBe(list?.child(1));
  });

  it('Enter inside a nested list creates the next nested item', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'taskList',
          content: [
            item('taskItem', [
              paragraph('外层'),
              {
                type: 'bulletList',
                content: [item('listItem', [paragraph('内层'), paragraph('')])],
              },
            ]),
          ],
        },
      ],
    });
    let empty = -1;
    editor.state.doc.descendants((node, pos) => {
      if (empty < 0 && node.type.name === 'paragraph' && node.content.size === 0) {
        empty = pos;
      }
    });
    editor.commands.setTextSelection(empty + 1);
    expect(dispatchKey(editor.view, 'Enter')).toBe(true);
    const taskItem = editor.state.doc.firstChild?.firstChild;
    expect(taskItem?.type.name).toBe('taskItem');
    expect(taskItem?.child(0).textContent).toBe('外层');
    expect(taskItem?.childCount).toBe(2);
    const nested = taskItem?.child(1);
    expect(nested?.type.name).toBe('bulletList');
    expect(nested?.childCount).toBe(2);
    expect(nested?.child(0).textContent).toBe('内层');
    expect(nested?.child(1).textContent).toBe('');
    expect(editor.state.selection.$from.node(-2).type.name).toBe('bulletList');
  });

  it('Backspace at the start of an item appends it as a line of the previous item', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'taskList',
          content: [
            item('taskItem', [paragraph('上一条')]),
            item('taskItem', [paragraph('这一条')]),
          ],
        },
      ],
    });
    selectTextStart(editor, '这一条');
    expect(dispatchKey(editor.view, 'Backspace')).toBe(true);
    const list = editor.state.doc.firstChild;
    expect(list?.childCount).toBe(1);
    const taskItem = list?.firstChild;
    expect(taskItem?.childCount).toBe(2);
    expect(taskItem?.child(0).textContent).toBe('上一条');
    expect(taskItem?.child(1).textContent).toBe('这一条');
    expect(editor.state.selection.$from.parent.textContent).toBe('这一条');
  });

  it('Backspace at the start of the first item leaves the list', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            item('listItem', [paragraph('第一条')]),
            item('listItem', [paragraph('第二条')]),
          ],
        },
      ],
    });
    selectTextStart(editor, '第一条');
    expect(dispatchKey(editor.view, 'Backspace')).toBe(true);
    expect(editor.state.doc.child(0).type.name).toBe('paragraph');
    expect(editor.state.doc.child(0).textContent).toBe('第一条');
    expect(editor.state.doc.child(1).type.name).toBe('bulletList');
    expect(editor.state.doc.child(1).firstChild?.textContent).toBe('第二条');
  });

  it('mobile beforeinput Enter creates the next item', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'orderedList',
          content: [item('listItem', [paragraph('一')])],
        },
      ],
    });
    selectTextEnd(editor, '一');
    expect(dispatchBeforeInput(editor.view, 'insertParagraph')).toBe(true);
    const list = editor.state.doc.firstChild;
    expect(list?.childCount).toBe(2);
    expect(list?.child(0).textContent).toBe('一');
    expect(list?.child(1).textContent).toBe('');
  });

  it('toggling another list nests it and leaves the outer list', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [item('listItem', [paragraph('外层')])],
        },
      ],
    });
    selectTextEnd(editor, '外层');
    expect(editor.commands.toggleTaskList()).toBe(true);
    const bullet = editor.state.doc.firstChild;
    expect(bullet?.type.name).toBe('bulletList');
    expect(bullet?.childCount).toBe(1);
    const listItem = bullet?.firstChild;
    expect(listItem?.child(0).textContent).toBe('外层');
    expect(listItem?.child(1).type.name).toBe('taskList');
    expect(editor.state.selection.$from.node(-2).type.name).toBe('taskList');
    expect(nearestListKind(editor.state.selection)).toBe('taskList');
  });

  it('toggling the same list nests it under the current item', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [item('listItem', [paragraph('外层')])],
        },
      ],
    });
    selectTextEnd(editor, '外层');
    expect(editor.commands.toggleBulletList()).toBe(true);
    const list = editor.state.doc.firstChild;
    expect(list?.type.name).toBe('bulletList');
    expect(list?.childCount).toBe(1);
    const host = list?.firstChild;
    expect(host?.child(0).textContent).toBe('外层');
    expect(host?.child(1).type.name).toBe('bulletList');
    expect(host?.childCount).toBe(2);
    expect(editor.state.selection.$from.parent.textContent).toBe('');
    expect(editor.state.selection.$from.node(-2).type.name).toBe('bulletList');
    expect(nearestListKind(editor.state.selection)).toBe('bulletList');
  });

  it('toggling the same list on an empty extra line replaces that line', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [item('listItem', [paragraph('外层'), paragraph('')])],
        },
      ],
    });
    selectFirstEmpty(editor);
    expect(editor.commands.toggleBulletList()).toBe(true);
    const host = editor.state.doc.firstChild?.firstChild;
    expect(host?.childCount).toBe(2);
    expect(host?.child(0).textContent).toBe('外层');
    expect(host?.child(1).type.name).toBe('bulletList');
    expect(editor.state.selection.$from.node(-2).type.name).toBe('bulletList');
    expect(editor.state.selection.$from.parent.textContent).toBe('');
  });

  it('toggling a list outside a list wraps the paragraph', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [paragraph('正文')],
    });
    selectTextEnd(editor, '正文');
    expect(editor.commands.toggleOrderedList()).toBe(true);
    expect(editor.state.doc.firstChild?.type.name).toBe('orderedList');
    expect(editor.state.doc.firstChild?.firstChild?.textContent).toBe('正文');
  });
});
