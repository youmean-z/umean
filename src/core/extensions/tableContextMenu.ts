import { Extension, type Editor } from '@tiptap/core';
import { Plugin, TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

import { canRunEditorAction, runEditorAction } from '../commands/runAction';
import type { EditorActionId } from '../commands/types';
import { ZH_CN, type UmeanMessages } from '../i18n';
import { positionFloatingMenu } from '../utils/floatingMenuPosition';
import {
  findCellAtPos,
  normalizeTableAlign,
  type TableAlign,
} from '../utils/tableUtils';

export interface TableContextMenuOptions {
  messages?: UmeanMessages;
}

type MenuItem = {
  id: string;
  label: string;
  danger?: boolean;
  active?: boolean;
  enabled: boolean;
  run: () => void;
};

function eventTargetElement(event: Event): Element | null {
  const target = event.target;
  if (target instanceof Element) {
    return target;
  }
  if (target instanceof Node) {
    return target.parentElement;
  }
  return null;
}

function cellFromContextMenu(
  view: EditorView,
  event: MouseEvent,
): { pos: number } | null {
  const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
  if (coords) {
    const fromCoords = findCellAtPos(view.state.doc.resolve(coords.pos));
    if (fromCoords) {
      return fromCoords;
    }
  }

  const domCell = eventTargetElement(event)?.closest('td, th');
  if (!domCell || !view.dom.contains(domCell)) {
    return null;
  }

  try {
    const pos = view.posAtDOM(domCell, 0);
    return findCellAtPos(view.state.doc.resolve(pos));
  } catch {
    return null;
  }
}

function selectCell(view: EditorView, cellPos: number): void {
  const selection = TextSelection.near(view.state.doc.resolve(cellPos + 1), 1);
  if (selection.eq(view.state.selection)) {
    return;
  }
  view.dispatch(view.state.tr.setSelection(selection));
}

function readCellAlign(editor: Editor): TableAlign | null {
  if (editor.isActive('tableHeader')) {
    return normalizeTableAlign(editor.getAttributes('tableHeader').align);
  }
  if (editor.isActive('tableCell')) {
    return normalizeTableAlign(editor.getAttributes('tableCell').align);
  }
  return null;
}

function commandItem(
  editor: Editor,
  id: string,
  label: string,
  action: EditorActionId,
  danger = false,
): MenuItem {
  return {
    id,
    label,
    danger,
    enabled: canRunEditorAction(editor, action),
    run: () => {
      runEditorAction(editor, action);
    },
  };
}

function alignItem(
  editor: Editor,
  id: string,
  label: string,
  align: TableAlign,
  current: TableAlign | null,
): MenuItem {
  return {
    id,
    label,
    active: current === align,
    enabled: canRunEditorAction(editor, 'setCellAlign', { align }),
    run: () => {
      runEditorAction(editor, 'setCellAlign', { align });
    },
  };
}

function axisItem(
  editor: Editor,
  id: string,
  label: string,
  action: 'setRowAlign' | 'setColumnAlign',
): MenuItem {
  return {
    id,
    label,
    enabled: canRunEditorAction(editor, action, { align: 'center' }),
    run: () => {
      runEditorAction(editor, action, { align: 'center' });
    },
  };
}

function menuItems(editor: Editor, messages: UmeanMessages): MenuItem[] {
  const align = readCellAlign(editor);
  return [
    commandItem(editor, 'addRowBefore', messages.actionAddRowBefore, 'addRowBefore'),
    commandItem(editor, 'addRowAfter', messages.actionAddRowAfter, 'addRowAfter'),
    commandItem(
      editor,
      'addColumnBefore',
      messages.actionAddColumnBefore,
      'addColumnBefore',
    ),
    commandItem(
      editor,
      'addColumnAfter',
      messages.actionAddColumnAfter,
      'addColumnAfter',
    ),
    commandItem(editor, 'deleteRow', messages.actionDeleteRow, 'deleteRow'),
    commandItem(editor, 'deleteColumn', messages.actionDeleteColumn, 'deleteColumn'),
    alignItem(editor, 'alignLeft', messages.tableAlignLeft, 'left', align),
    alignItem(editor, 'alignCenter', messages.tableAlignCenter, 'center', align),
    alignItem(editor, 'alignRight', messages.tableAlignRight, 'right', align),
    axisItem(editor, 'alignRowCenter', messages.tableAlignRowCenter, 'setRowAlign'),
    axisItem(
      editor,
      'alignColumnCenter',
      messages.tableAlignColumnCenter,
      'setColumnAlign',
    ),
    commandItem(
      editor,
      'deleteTable',
      messages.actionDeleteTable,
      'deleteTable',
      true,
    ),
  ];
}

function renderMenu(
  root: HTMLElement,
  items: MenuItem[],
  onPick: (item: MenuItem) => void,
): void {
  root.replaceChildren();
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'umean-table-menu-item';
    button.dataset.action = item.id;
    button.setAttribute('role', 'menuitem');
    button.textContent = item.label;
    if (item.danger) {
      button.classList.add('is-danger');
    }
    if (item.active) {
      button.classList.add('is-active');
    }
    if (!item.enabled) {
      button.disabled = true;
    }
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!item.enabled) {
        return;
      }
      onPick(item);
    });
    root.appendChild(button);
  }
}

export const TableContextMenu = Extension.create<TableContextMenuOptions>({
  name: 'tableContextMenu',

  addOptions() {
    return {
      messages: ZH_CN,
    };
  },

  addProseMirrorPlugins() {
    const editor = this.editor;
    const messages = this.options.messages ?? ZH_CN;
    let openMenu: ((x: number, y: number) => void) | null = null;

    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            contextmenu(view, event) {
              if (!view.editable) {
                return false;
              }

              const mouse = event as MouseEvent;
              const cell = cellFromContextMenu(view, mouse);
              if (!cell) {
                return false;
              }

              mouse.preventDefault();
              mouse.stopPropagation();
              selectCell(view, cell.pos);
              openMenu?.(mouse.clientX, mouse.clientY);
              return true;
            },
          },
        },
        view() {
          const root = document.createElement('div');
          root.className = 'umean-table-menu';
          root.setAttribute('role', 'menu');
          root.style.display = 'none';
          document.body.appendChild(root);

          let open = false;

          const close = () => {
            if (!open && root.style.display === 'none') {
              return;
            }
            open = false;
            root.style.display = 'none';
            root.replaceChildren();
            window.removeEventListener('pointerdown', onPointerDown, true);
            window.removeEventListener('keydown', onKeyDown, true);
            document.removeEventListener('scroll', onScroll, true);
          };

          const onPointerDown = (event: PointerEvent) => {
            if (!root.contains(event.target as Node)) {
              close();
            }
          };

          const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            close();
          };

          const onScroll = () => {
            close();
          };

          openMenu = (x, y) => {
            renderMenu(root, menuItems(editor, messages), (item) => {
              item.run();
              close();
            });
            root.style.display = 'block';
            positionFloatingMenu(root, { top: y, bottom: y, left: x });
            if (!open) {
              window.addEventListener('pointerdown', onPointerDown, true);
              window.addEventListener('keydown', onKeyDown, true);
              document.addEventListener('scroll', onScroll, true);
            }
            open = true;
          };

          return {
            update(updatedView) {
              if (!updatedView.editable) {
                close();
              }
            },
            destroy() {
              openMenu = null;
              close();
              root.remove();
            },
          };
        },
      }),
    ];
  },
});
