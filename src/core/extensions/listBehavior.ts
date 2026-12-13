import { Extension, type CommandProps } from '@tiptap/core';
import { BulletList } from '@tiptap/extension-list';
import { OrderedList } from '@tiptap/extension-list';
import { TaskList } from '@tiptap/extension-list';
import { joinBackward } from '@tiptap/pm/commands';
import { Fragment, type Node as PMNode } from '@tiptap/pm/model';
import {
  Plugin,
  PluginKey,
  TextSelection,
  type Selection,
  type Transaction,
} from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

export type ListKind = 'bulletList' | 'orderedList' | 'taskList';

const LIST_ITEM_NAME: Record<ListKind, string> = {
  bulletList: 'listItem',
  orderedList: 'listItem',
  taskList: 'taskItem',
};

const listEditingKey = new PluginKey('listEditing');

function isListKind(name: string): name is ListKind {
  return name === 'bulletList' || name === 'orderedList' || name === 'taskList';
}

function isListItemName(name: string): boolean {
  return name === 'listItem' || name === 'taskItem';
}

/** 离光标最近的一层列表。外层不算。 */
export function nearestListKind(selection: Selection): ListKind | null {
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name;
    if (isListKind(name)) {
      return name;
    }
  }
  return null;
}

interface ListContext {
  item: PMNode;
  itemDepth: number;
  itemPos: number;
  indexInItem: number;
  indexInList: number;
  listNode: PMNode;
  listPos: number;
}

function listContext(selection: Selection): ListContext | null {
  const { $from } = selection;
  if (!$from.sameParent(selection.$to) || !$from.parent.isTextblock || $from.depth < 2) {
    return null;
  }
  const item = $from.node(-1);
  const listNode = $from.node(-2);
  if (!isListItemName(item.type.name) || !isListKind(listNode.type.name)) {
    return null;
  }
  if (item.type.name !== LIST_ITEM_NAME[listNode.type.name]) {
    return null;
  }
  return {
    item,
    itemDepth: $from.depth - 1,
    itemPos: $from.before($from.depth - 1),
    indexInItem: $from.index($from.depth - 1),
    indexInList: $from.index($from.depth - 2),
    listNode,
    listPos: $from.before($from.depth - 2),
  };
}

function nodesBetween(list: PMNode, start: number, end: number): PMNode[] {
  const nodes: PMNode[] = [];
  list.forEach((child, _offset, index) => {
    if (index >= start && index < end) {
      nodes.push(child);
    }
  });
  return nodes;
}

function placeCursor(tr: Transaction, pos: number) {
  tr.setSelection(TextSelection.create(tr.doc, pos));
}

function itemWithoutLastChild(item: PMNode): PMNode {
  const last = item.lastChild;
  if (!last) {
    return item;
  }
  return item.type.create(item.attrs, item.content.cut(0, item.content.size - last.nodeSize));
}

/**
 * 顶层空项离开列表，变成后面的段落。
 */
function leaveListLevel(
  state: CommandProps['state'],
  dispatch: CommandProps['dispatch'],
  ctx: ListContext,
  keptItem: PMNode | null,
): boolean {
  const before = nodesBetween(ctx.listNode, 0, ctx.indexInList);
  if (keptItem) {
    before.push(keptItem);
  }
  const after = nodesBetween(ctx.listNode, ctx.indexInList + 1, ctx.listNode.childCount);
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph) {
    return false;
  }
  const pieces: PMNode[] = [];
  if (before.length > 0) {
    pieces.push(ctx.listNode.type.create(ctx.listNode.attrs, before));
  }
  const paragraphNode = paragraph.create();
  pieces.push(paragraphNode);
  if (after.length > 0) {
    pieces.push(ctx.listNode.type.create(ctx.listNode.attrs, after));
  }

  let cursor = ctx.listPos;
  if (before.length > 0) {
    cursor += pieces[0].nodeSize;
  }
  cursor += 1;

  if (!dispatch) {
    return true;
  }
  const tr = state.tr.replaceWith(ctx.listPos, ctx.listPos + ctx.listNode.nodeSize, pieces);
  placeCursor(tr, cursor);
  dispatch(tr.scrollIntoView());
  return true;
}

function promoteEmptyTail(
  state: CommandProps['state'],
  dispatch: CommandProps['dispatch'],
  ctx: ListContext,
): boolean {
  const kind = ctx.listNode.type.name;
  if (!isListKind(kind)) {
    return false;
  }
  const blank = emptyItem(state.schema, kind);
  if (!blank) {
    return false;
  }
  const kept = itemWithoutLastChild(ctx.item);
  const items = [
    ...nodesBetween(ctx.listNode, 0, ctx.indexInList),
    kept,
    blank,
    ...nodesBetween(ctx.listNode, ctx.indexInList + 1, ctx.listNode.childCount),
  ];
  let cursor = ctx.listPos + 1;
  for (const node of items) {
    if (node === blank) {
      break;
    }
    cursor += node.nodeSize;
  }
  cursor += 2;
  if (!dispatch) {
    return true;
  }
  const tr = state.tr.replaceWith(
    ctx.listPos,
    ctx.listPos + ctx.listNode.nodeSize,
    ctx.listNode.type.create(ctx.listNode.attrs, items),
  );
  placeCursor(tr, cursor);
  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * 空的嵌套项升一层，变成外层列表的下一项。后面的块跟着这条走。
 * 已经在最外层时，变成正文段落。
 */
function liftEmptyItemToParent(
  state: CommandProps['state'],
  dispatch: CommandProps['dispatch'],
  ctx: ListContext,
): boolean {
  const $list = state.doc.resolve(ctx.listPos);
  const parentItem = $list.parent;
  const parentList = $list.depth > 0 ? $list.node($list.depth - 1) : null;
  if (
    !isListItemName(parentItem.type.name) ||
    !parentList ||
    !isListKind(parentList.type.name)
  ) {
    return leaveListLevel(state, dispatch, ctx, null);
  }

  const paragraph = state.schema.nodes.paragraph;
  const parentItemType = state.schema.nodes[LIST_ITEM_NAME[parentList.type.name]];
  if (!paragraph || !parentItemType) {
    return false;
  }

  const nestedIndex = $list.index();
  const parentItemPos = $list.before($list.depth);
  const itemsBefore = nodesBetween(ctx.listNode, 0, ctx.indexInList);
  const itemsAfter = nodesBetween(ctx.listNode, ctx.indexInList + 1, ctx.listNode.childCount);
  const keptBefore: PMNode[] = [];
  const movedAfter: PMNode[] = [];
  parentItem.forEach((child, _offset, index) => {
    if (index < nestedIndex) {
      keptBefore.push(child);
    } else if (index > nestedIndex) {
      movedAfter.push(child);
    }
  });

  const keptContent = [...keptBefore];
  if (itemsBefore.length > 0) {
    keptContent.push(ctx.listNode.type.create(ctx.listNode.attrs, itemsBefore));
  }
  if (keptContent.length === 0 || !keptContent[0].isTextblock) {
    keptContent.unshift(paragraph.create());
  }

  const newItemContent: PMNode[] = [paragraph.create()];
  if (itemsAfter.length > 0) {
    newItemContent.push(ctx.listNode.type.create(ctx.listNode.attrs, itemsAfter));
  }
  newItemContent.push(...movedAfter);

  const updatedParent = parentItem.type.create(parentItem.attrs, keptContent);
  const newItem = parentItemType.create(
    parentItemType.name === 'taskItem' ? { checked: false } : null,
    newItemContent,
  );
  if (!dispatch) {
    return true;
  }
  const tr = state.tr.replaceWith(
    parentItemPos,
    parentItemPos + parentItem.nodeSize,
    Fragment.from([updatedParent, newItem]),
  );
  placeCursor(tr, parentItemPos + updatedParent.nodeSize + 2);
  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * 有内容时回车新开同级列表项。只有这一项是空的，再按一次才升一层。
 */
export function enterInList(
  state: CommandProps['state'],
  dispatch: CommandProps['dispatch'],
  splitItem: (itemTypeName: string) => boolean,
): boolean {
  const ctx = listContext(state.selection);
  if (!ctx) {
    return false;
  }
  const { $from } = state.selection;
  const emptyBlock = $from.parent.content.size === 0;
  if (emptyBlock && ctx.item.childCount === 1) {
    return liftEmptyItemToParent(state, dispatch, ctx);
  }
  if (splitItem(ctx.item.type.name)) {
    return true;
  }
  if (emptyBlock && ctx.indexInItem === ctx.item.childCount - 1) {
    return promoteEmptyTail(state, dispatch, ctx);
  }
  return false;
}

function liftFirstItem(
  state: CommandProps['state'],
  dispatch: CommandProps['dispatch'],
  ctx: ListContext,
): boolean {
  const content: PMNode[] = [];
  ctx.item.forEach((child) => {
    content.push(child);
  });
  const after = nodesBetween(ctx.listNode, ctx.indexInList + 1, ctx.listNode.childCount);
  const pieces = [...content];
  if (after.length > 0) {
    pieces.push(ctx.listNode.type.create(ctx.listNode.attrs, after));
  }
  if (!dispatch) {
    return pieces.length > 0;
  }
  const tr = state.tr.replaceWith(ctx.listPos, ctx.listPos + ctx.listNode.nodeSize, pieces);
  placeCursor(tr, ctx.listPos + 1);
  dispatch(tr.scrollIntoView());
  return true;
}

function appendItemToPrevious(
  state: CommandProps['state'],
  dispatch: CommandProps['dispatch'],
  ctx: ListContext,
): boolean {
  const previous = ctx.listNode.child(ctx.indexInList - 1);
  if (!isListItemName(previous.type.name)) {
    return false;
  }
  const merged = previous.type.create(
    previous.attrs,
    previous.content.append(ctx.item.content),
  );
  const items = [
    ...nodesBetween(ctx.listNode, 0, ctx.indexInList - 1),
    merged,
    ...nodesBetween(ctx.listNode, ctx.indexInList + 1, ctx.listNode.childCount),
  ];
  let cursor = ctx.listPos + 1;
  for (const node of items) {
    if (node === merged) {
      break;
    }
    cursor += node.nodeSize;
  }
  cursor += 1 + previous.content.size + 1;
  if (!dispatch) {
    return true;
  }
  const tr = state.tr.replaceWith(
    ctx.listPos,
    ctx.listPos + ctx.listNode.nodeSize,
    ctx.listNode.type.create(ctx.listNode.attrs, items),
  );
  placeCursor(tr, cursor);
  dispatch(tr.scrollIntoView());
  return true;
}

function appendBlockIntoPreviousList(
  state: CommandProps['state'],
  dispatch: CommandProps['dispatch'],
  ctx: ListContext,
): boolean {
  const previous = ctx.item.child(ctx.indexInItem - 1);
  if (!isListKind(previous.type.name) || !previous.lastChild) {
    return false;
  }
  const lastItem = previous.lastChild;
  if (!isListItemName(lastItem.type.name)) {
    return false;
  }
  const { $from } = state.selection;
  const block = $from.parent;
  let offset = 1;
  for (let index = 0; index < ctx.indexInItem - 1; index += 1) {
    offset += ctx.item.child(index).nodeSize;
  }
  const previousListStart = ctx.itemPos + offset;
  const listContentEnd = previousListStart + previous.nodeSize - 1;
  const lastItemStart = listContentEnd - lastItem.nodeSize;
  const insertAt = lastItemStart + lastItem.nodeSize - 1;
  if (!dispatch) {
    return true;
  }
  const tr = state.tr.insert(insertAt, block);
  const start = tr.mapping.map($from.before());
  const end = tr.mapping.map($from.after());
  tr.delete(start, end);
  placeCursor(tr, insertAt + 1);
  dispatch(tr.scrollIntoView());
  return true;
}

export function backspaceInList(
  state: CommandProps['state'],
  dispatch: CommandProps['dispatch'],
): boolean {
  if (!state.selection.empty) {
    return false;
  }
  const ctx = listContext(state.selection);
  if (!ctx || state.selection.$from.parentOffset !== 0) {
    return false;
  }
  if (ctx.indexInItem > 0) {
    const previous = ctx.item.child(ctx.indexInItem - 1);
    if (previous.isTextblock) {
      return joinBackward(state, dispatch);
    }
    return appendBlockIntoPreviousList(state, dispatch, ctx);
  }
  if (ctx.indexInList > 0) {
    return appendItemToPrevious(state, dispatch, ctx);
  }
  return liftFirstItem(state, dispatch, ctx);
}

function emptyItem(schema: CommandProps['state']['schema'], kind: ListKind): PMNode | null {
  const itemType = schema.nodes[LIST_ITEM_NAME[kind]];
  const paragraph = schema.nodes.paragraph;
  const listType = schema.nodes[kind];
  if (!itemType || !paragraph || !listType) {
    return null;
  }
  const item = itemType.create(
    itemType.name === 'taskItem' ? { checked: false } : null,
    paragraph.create(),
  );
  return item;
}

function insertNestedList(
  state: CommandProps['state'],
  dispatch: CommandProps['dispatch'],
  kind: ListKind,
): boolean {
  const { $from } = state.selection;
  if (!$from.parent.isTextblock || $from.depth < 2) {
    return false;
  }
  const parent = $from.node(-1);
  if (!isListItemName(parent.type.name)) {
    return false;
  }
  const listType = state.schema.nodes[kind];
  const item = emptyItem(state.schema, kind);
  if (!listType || !item) {
    return false;
  }
  const nested = listType.create(null, item);
  const emptyFollowUp = $from.parent.content.size === 0 && $from.index($from.depth - 1) > 0;
  const at = emptyFollowUp ? $from.before() : $from.after();
  if (!dispatch) {
    return true;
  }
  const tr = emptyFollowUp
    ? state.tr.replaceWith(at, at + $from.parent.nodeSize, nested)
    : state.tr.insert(at, nested);
  placeCursor(tr, at + 3);
  dispatch(tr.scrollIntoView());
  return true;
}

export function applyList(
  props: CommandProps,
  kind: ListKind,
): boolean {
  const { state, dispatch, commands } = props;
  const nearest = nearestListKind(state.selection);
  if (!nearest) {
    return commands.wrapInList(kind);
  }
  const ctx = listContext(state.selection);
  if (!ctx) {
    return false;
  }
  return insertNestedList(state, dispatch, kind);
}

function listToggle(kind: ListKind) {
  return () => (props: CommandProps) => applyList(props, kind);
}

export const PlainBulletList = BulletList.extend({
  addCommands() {
    return {
      ...this.parent?.(),
      toggleBulletList: listToggle('bulletList'),
    };
  },
});

export const PlainOrderedList = OrderedList.extend({
  addCommands() {
    return {
      ...this.parent?.(),
      toggleOrderedList: listToggle('orderedList'),
    };
  },
});

export const PlainTaskList = TaskList.extend({
  addCommands() {
    return {
      ...this.parent?.(),
      toggleTaskList: listToggle('taskList'),
    };
  },
});

function inListItem(view: EditorView): boolean {
  return listContext(view.state.selection) !== null;
}

/** 同一次回车里 keydown 和 beforeinput 只升一层。 */
let enterAlreadyHandled = false;

function runEnter(view: EditorView, splitItem: (itemTypeName: string) => boolean): boolean {
  if (enterAlreadyHandled) {
    return true;
  }
  const handled = enterInList(view.state, view.dispatch, splitItem);
  if (!handled) {
    return false;
  }
  enterAlreadyHandled = true;
  queueMicrotask(() => {
    enterAlreadyHandled = false;
  });
  return true;
}

/** 手机 beforeinput 和电脑按键走同一套。 */
export const ListEditing = Extension.create({
  name: 'listEditing',
  priority: 1000,

  addProseMirrorPlugins() {
    const editor = this.editor;
    const splitItem = (itemTypeName: string) => editor.commands.splitListItem(itemTypeName);
    return [
      new Plugin({
        key: listEditingKey,
        props: {
          handleKeyDown(view, event) {
            if (event.isComposing) {
              return false;
            }
            if (event.key === 'Enter' && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
              return runEnter(view, splitItem);
            }
            if (event.key === 'Backspace' && !event.altKey) {
              return backspaceInList(view.state, view.dispatch);
            }
            return false;
          },
          handleDOMEvents: {
            beforeinput(view, event) {
              const input = event as InputEvent;
              if (input.isComposing) {
                return false;
              }
              if (input.inputType === 'insertParagraph') {
                const handled = runEnter(view, splitItem);
                if (handled) {
                  event.preventDefault();
                }
                return handled;
              }
              if (input.inputType === 'insertLineBreak') {
                if (!inListItem(view)) {
                  return false;
                }
                const handled = editor.commands.setHardBreak();
                if (handled) {
                  event.preventDefault();
                }
                return handled;
              }
              if (input.inputType === 'deleteContentBackward') {
                const handled = backspaceInList(view.state, view.dispatch);
                if (handled) {
                  event.preventDefault();
                }
                return handled;
              }
              return false;
            },
          },
        },
      }),
    ];
  },
});
