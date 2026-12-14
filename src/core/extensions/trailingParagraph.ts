import { Extension } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

import { skipDirtyTracking } from './dirtyState';

export const trailingParagraphPluginKey = new PluginKey('umeanTrailingParagraph');

/** 图 / 分割线等不可内编辑的块：后面没有文本块时既点不进光标，手机换行也经常被吞。 */
export function isBlockAtom(node: PMNode | null | undefined): boolean {
  if (!node?.isBlock || node.isTextblock) {
    return false;
  }

  return node.isAtom || node.childCount === 0;
}

/** 文末不是段落就补一段，桌面和手机都能点到光标。 */
export function needsTrailingParagraph(doc: PMNode): boolean {
  const last = doc.lastChild;
  if (!last) {
    return false;
  }

  return last.type.name !== 'paragraph';
}

function selectionNeedsCaret(state: EditorState): boolean {
  const { selection } = state;
  return (
    selection instanceof NodeSelection || !selection.$from.parent.isTextblock
  );
}

function insertParagraphAt(
  state: EditorState,
  pos: number,
  dispatch?: (tr: Transaction) => void,
  options: { focus?: boolean } = {},
): boolean {
  const type = state.schema.nodes.paragraph;
  if (!type || pos < 0 || pos > state.doc.content.size) {
    return false;
  }

  const $pos = state.doc.resolve(pos);
  if (!$pos.parent.canReplaceWith($pos.index(), $pos.index(), type)) {
    return false;
  }

  if (dispatch) {
    let tr = state.tr.insert(pos, type.create());
    if (options.focus !== false) {
      tr = tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)));
    }
    dispatch(tr.scrollIntoView());
  }

  return true;
}

function focusParagraphAt(view: EditorView, pos: number, atEnd: boolean): boolean {
  const node = view.state.doc.nodeAt(pos);
  if (!node || node.type.name !== 'paragraph') {
    return false;
  }

  const cursor = atEnd ? pos + node.nodeSize - 1 : pos + 1;
  const tr = view.state.tr.setSelection(
    TextSelection.create(view.state.doc, cursor),
  );
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

function focusOrInsertParagraphAt(view: EditorView, pos: number): boolean {
  const next =
    pos < view.state.doc.content.size ? view.state.doc.nodeAt(pos) : null;
  if (next?.type.name === 'paragraph') {
    return focusParagraphAt(view, pos, false);
  }

  const inserted = insertParagraphAt(view.state, pos, view.dispatch, {
    focus: true,
  });
  if (inserted) {
    view.focus();
  }
  return inserted;
}

/**
 * 选中块、缝上、或块后空段时，在该位置插入段落并放光标。
 * 供 Enter / 手机 beforeinput 共用。
 */
export function breakAfterBlockAtom(
  state: EditorState,
  dispatch?: (tr: Transaction) => void,
): boolean {
  const { selection } = state;
  if (!state.schema.nodes.paragraph) {
    return false;
  }

  if (selection instanceof NodeSelection && selection.node.isBlock) {
    return insertParagraphAt(state, selection.to, dispatch);
  }

  const { $from, empty } = selection;
  if (empty && !$from.parent.isTextblock) {
    return insertParagraphAt(state, selection.from, dispatch);
  }

  if (
    !empty ||
    $from.parent.type.name !== 'paragraph' ||
    $from.parent.content.size > 0
  ) {
    return false;
  }

  const index = $from.index($from.depth - 1);
  if (index <= 0) {
    return false;
  }

  const prev = $from.node($from.depth - 1).child(index - 1);
  if (!prev.isBlock || prev.type.name === 'paragraph') {
    return false;
  }

  return insertParagraphAt(state, $from.after(), dispatch);
}

function handleBreakEvent(view: EditorView): boolean {
  const handled = breakAfterBlockAtom(view.state, view.dispatch);
  if (handled) {
    view.focus();
  }
  return handled;
}

function pointerPoint(event: Event): { x: number; y: number } | null {
  if (!('clientX' in event) || !('clientY' in event)) {
    return null;
  }

  const mouse = event as MouseEvent;
  if (typeof mouse.button === 'number' && mouse.button !== 0) {
    return null;
  }

  return { x: mouse.clientX, y: mouse.clientY };
}

/** 点两块之间的缝，或最后一块下方的空白。有段落就聚焦，没有就先插入。 */
function placeCaretFromPointer(view: EditorView, event: Event): boolean {
  const point = pointerPoint(event);
  if (!point) {
    return false;
  }

  const editorRect = view.dom.getBoundingClientRect();
  if (
    point.x < editorRect.left ||
    point.x > editorRect.right ||
    point.y < editorRect.top ||
    point.y > editorRect.bottom
  ) {
    return false;
  }

  const blocks: Array<{ pos: number; node: PMNode; rect: DOMRect }> = [];
  view.state.doc.forEach((node, pos) => {
    const dom = view.nodeDOM(pos);
    if (!(dom instanceof HTMLElement)) {
      return;
    }
    blocks.push({ pos, node, rect: dom.getBoundingClientRect() });
  });

  if (blocks.length === 0) {
    return false;
  }

  for (let i = 0; i < blocks.length - 1; i += 1) {
    const above = blocks[i];
    const below = blocks[i + 1];
    if (point.y >= above.rect.bottom && point.y <= below.rect.top) {
      return focusOrInsertParagraphAt(view, above.pos + above.node.nodeSize);
    }
  }

  const last = blocks[blocks.length - 1];
  if (point.y <= last.rect.bottom) {
    return false;
  }

  if (last.node.type.name === 'paragraph') {
    return focusParagraphAt(view, last.pos, true);
  }

  return focusOrInsertParagraphAt(view, last.pos + last.node.nodeSize);
}

function appendTrailingParagraph(
  transactions: readonly Transaction[],
  newState: EditorState,
): Transaction | null {
  if (!transactions.some((transaction) => transaction.docChanged)) {
    return null;
  }

  if (!needsTrailingParagraph(newState.doc)) {
    return null;
  }

  const type = newState.schema.nodes.paragraph;
  if (!type) {
    return null;
  }

  const stealFocus = selectionNeedsCaret(newState);

  let appended: Transaction | null = null;
  const inserted = insertParagraphAt(
    newState,
    newState.doc.content.size,
    (tr) => {
      appended = tr;
    },
    { focus: stealFocus },
  );

  if (!inserted || !appended) {
    return null;
  }

  skipDirtyTracking(appended);
  return appended;
}

function ensureTrailingParagraph(editorView: EditorView): void {
  if (!needsTrailingParagraph(editorView.state.doc)) {
    return;
  }

  const stealFocus = selectionNeedsCaret(editorView.state);
  const inserted = insertParagraphAt(
    editorView.state,
    editorView.state.doc.content.size,
    (tr) => {
      skipDirtyTracking(tr);
      editorView.dispatch(tr);
    },
    { focus: stealFocus },
  );

  if (inserted && stealFocus) {
    editorView.focus();
  }
}

/**
 * 文末始终留一个段落；块边界回车 / 点缝插入段落（含手机 beforeinput）。
 */
export const TrailingParagraph = Extension.create({
  name: 'trailingParagraph',
  priority: 110,

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: trailingParagraphPluginKey,
        view(editorView) {
          ensureTrailingParagraph(editorView);
          return {
            update: () => {
              ensureTrailingParagraph(editorView);
            },
          };
        },
        appendTransaction: (transactions, _oldState, newState) =>
          appendTrailingParagraph(transactions, newState),
        props: {
          handleClick(view, _pos, event) {
            if (!view.editable) {
              return false;
            }
            return placeCaretFromPointer(view, event);
          },
          handleDOMEvents: {
            beforeinput(view, event) {
              if (!view.editable) {
                return false;
              }
              const inputEvent = event as InputEvent;
              if (
                inputEvent.inputType !== 'insertParagraph' &&
                inputEvent.inputType !== 'insertLineBreak'
              ) {
                return false;
              }

              if (!breakAfterBlockAtom(view.state)) {
                return false;
              }

              event.preventDefault();
              return handleBreakEvent(view);
            },
          },
          handleKeyDown(view, event) {
            if (!view.editable) {
              return false;
            }
            if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented) {
              return false;
            }

            return handleBreakEvent(view);
          },
        },
      }),
    ];
  },
});
