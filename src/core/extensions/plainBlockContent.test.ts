import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Editor } from '@tiptap/core';

import { createDefaultExtensions } from './defaultExtensions';
import { slashPluginKey } from './slashCommand';
import { LIST_ITEM_CONTENT, PLAIN_BLOCK_CONTENT } from './plainBlockContent';

function countType(editor: Editor, type: string): number {
  let count = 0;
  editor.state.doc.descendants((node) => {
    if (node.type.name === type) {
      count += 1;
    }
  });
  return count;
}

const CONTAINERS = ['tableCell', 'tableHeader', 'callout', 'blockquote'] as const;

describe('plain block content', () => {
  let editor: Editor;
  let element: HTMLElement;

  beforeEach(() => {
    element = document.createElement('div');
    document.body.appendChild(element);
    editor = new Editor({
      element,
      extensions: createDefaultExtensions(),
      content: '',
    });
  });

  afterEach(() => {
    editor.destroy();
    element.remove();
  });

  it('restricts table cells, callouts, and blockquotes to paragraphs and lists', () => {
    for (const name of CONTAINERS) {
      expect(editor.schema.nodes[name]?.spec.content).toBe(PLAIN_BLOCK_CONTENT);
    }
    expect(editor.schema.nodes.listItem?.spec.content).toBe(LIST_ITEM_CONTENT);
    expect(editor.schema.nodes.taskItem?.spec.content).toBe(LIST_ITEM_CONTENT);
  });

  it('allows a nested list inside a list item and refuses a code block', () => {
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'a' }] },
                {
                  type: 'bulletList',
                  content: [
                    {
                      type: 'listItem',
                      content: [
                        {
                          type: 'paragraph',
                          content: [{ type: 'text', text: 'b' }],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    const item = editor.state.doc.firstChild?.firstChild;
    expect(item?.type.name).toBe('listItem');
    expect(item?.child(1).type.name).toBe('bulletList');
    editor.commands.setTextSelection(2);
    expect(editor.can().toggleCodeBlock()).toBe(false);
    expect(editor.can().toggleHeading({ level: 2 })).toBe(false);
  });

  it('allows a list inside a table cell and refuses a heading or code block', () => {
    expect(editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true })).toBe(
      true,
    );
    expect(editor.isActive('tableHeader')).toBe(true);
    expect(editor.can().toggleBulletList()).toBe(true);
    expect(editor.can().toggleOrderedList()).toBe(true);
    expect(editor.can().toggleTaskList()).toBe(true);
    expect(editor.can().toggleHeading({ level: 2 })).toBe(false);
    expect(editor.can().toggleCodeBlock()).toBe(false);
    expect(editor.can().toggleBlockquote()).toBe(false);
    expect(editor.commands.toggleBulletList()).toBe(true);
    expect(editor.isActive('bulletList')).toBe(true);
  });

  it('allows a list inside a callout and refuses a heading', () => {
    expect(editor.commands.setCallout({ type: 'info' })).toBe(true);
    expect(editor.isActive('callout')).toBe(true);
    expect(editor.can().toggleBulletList()).toBe(true);
    expect(editor.can().toggleHeading({ level: 2 })).toBe(false);
    expect(editor.can().toggleCodeBlock()).toBe(false);
    expect(editor.commands.toggleTaskList()).toBe(true);
    expect(editor.isActive('taskList')).toBe(true);
  });

  it('allows a list inside a blockquote and refuses a heading', () => {
    expect(editor.commands.toggleBlockquote()).toBe(true);
    expect(editor.isActive('blockquote')).toBe(true);
    expect(editor.can().toggleOrderedList()).toBe(true);
    expect(editor.can().toggleHeading({ level: 2 })).toBe(false);
    expect(editor.can().toggleCodeBlock()).toBe(false);
    expect(editor.commands.toggleOrderedList()).toBe(true);
    expect(editor.isActive('orderedList')).toBe(true);
  });

  it('drops blockquote when starterKit disables it', () => {
    const names = createDefaultExtensions({
      starterKit: { blockquote: false },
    }).map((extension) => extension.name);
    expect(names).not.toContain('blockquote');
  });

  it('refuses blocks inside a table cell without splitting the table', () => {
    expect(editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true })).toBe(
      true,
    );
    expect(countType(editor, 'table')).toBe(1);
    expect(
      editor.commands.insertContent({
        type: 'callout',
        attrs: { type: 'info' },
        content: [{ type: 'paragraph' }],
      }),
    ).toBe(false);
    expect(editor.commands.setImage({ src: 'https://example.com/a.png' })).toBe(false);
    expect(editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true })).toBe(
      false,
    );
    expect(countType(editor, 'table')).toBe(1);
    expect(editor.getHTML()).not.toContain('<img');
    expect(editor.getHTML()).not.toContain('data-callout-type');
  });

  it('still inserts a table in a top-level paragraph', () => {
    editor.commands.setContent('<p>hello</p>');
    editor.commands.setTextSelection(1);
    expect(editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true })).toBe(
      true,
    );
    expect(countType(editor, 'table')).toBe(1);
  });

  it('slash menu in a table cell keeps paragraphs and lists only', () => {
    expect(editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true })).toBe(
      true,
    );
    editor.commands.insertContent('/');
    const actions =
      slashPluginKey.getState(editor.state)?.items.map((item) => item.action) ?? [];
    expect(actions).toEqual(
      expect.arrayContaining([
        'setParagraph',
        'toggleBulletList',
        'toggleOrderedList',
        'toggleTaskList',
        'insertInlineMath',
      ]),
    );
    for (const action of [
      'insertTable',
      'toggleHeading2',
      'toggleCodeBlock',
      'insertCallout',
      'setHorizontalRule',
      'insertImage',
      'insertBlockMath',
      'toggleBlockquote',
    ]) {
      expect(actions).not.toContain(action);
    }
  });

  it('keeps blockquote HTML attributes from starterKit options', () => {
    const blockquote = createDefaultExtensions({
      starterKit: { blockquote: { HTMLAttributes: { class: 'quote' } } },
    }).find((extension) => extension.name === 'blockquote');
    expect(blockquote?.options.HTMLAttributes).toEqual({ class: 'quote' });
  });
});
