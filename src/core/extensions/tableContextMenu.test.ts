import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Editor } from '@tiptap/core';

import { createDefaultExtensions } from './defaultExtensions';

function countNodes(editor: Editor, type: string): number {
  let count = 0;
  editor.state.doc.descendants((node) => {
    if (node.type.name === type) {
      count += 1;
    }
  });
  return count;
}

const tableDoc = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'outside' }],
    },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            {
              type: 'tableHeader',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'H1' }] },
              ],
            },
            {
              type: 'tableHeader',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'H2' }] },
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
                { type: 'paragraph', content: [{ type: 'text', text: 'A' }] },
              ],
            },
            {
              type: 'tableCell',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'B' }] },
              ],
            },
          ],
        },
      ],
    },
  ],
};

describe('TableContextMenu', () => {
  let editor: Editor;
  let element: HTMLElement;

  beforeEach(() => {
    element = document.createElement('div');
    document.body.appendChild(element);
    editor = new Editor({
      element,
      extensions: createDefaultExtensions(),
      content: tableDoc,
    });
    editor.commands.setTextSelection(1);
  });

  afterEach(() => {
    editor.destroy();
    document.body.replaceChildren();
  });

  function cellByText(text: string): HTMLElement {
    const cell = Array.from(element.querySelectorAll('td, th')).find(
      (node) => node.textContent === text,
    );
    if (!(cell instanceof HTMLElement)) {
      throw new Error(`missing cell ${text}`);
    }
    return cell;
  }

  function openMenu(cell: HTMLElement): MouseEvent {
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 20,
      clientY: 20,
    });
    cell.dispatchEvent(event);
    return event;
  }

  it('moves the selection into the clicked cell and inserts a row below', () => {
    const rowsBefore = countNodes(editor, 'tableRow');
    const event = openMenu(cellByText('B'));

    expect(event.defaultPrevented).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe('B');

    const item = document.body.querySelector<HTMLButtonElement>(
      '.umean-table-menu [data-action="addRowAfter"]',
    );
    expect(item?.textContent).toBe('下方插入行');
    item?.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, cancelable: true }),
    );

    expect(countNodes(editor, 'tableRow')).toBe(rowsBefore + 1);
    expect(document.querySelector('.umean-table-menu')?.textContent).toBe('');
  });

  it('does not intercept a right-click outside a table', () => {
    const paragraph = element.querySelector('p');
    expect(paragraph?.textContent).toBe('outside');
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
    });
    paragraph?.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(document.querySelector('.umean-table-menu')?.textContent ?? '').toBe(
      '',
    );
  });

  it('does not open while the editor is read-only', () => {
    editor.setEditable(false);
    const event = openMenu(cellByText('A'));

    expect(event.defaultPrevented).toBe(false);
    expect(document.querySelector('.umean-table-menu')?.textContent ?? '').toBe(
      '',
    );
  });
});
