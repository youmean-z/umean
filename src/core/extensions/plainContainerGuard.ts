import { Extension, commands as coreCommands, createNodeFromContent } from '@tiptap/core';
import type { Node as PMNode, NodeType } from '@tiptap/pm/model';
import { Fragment } from '@tiptap/pm/model';
import type { EditorState } from '@tiptap/pm/state';
import { TextSelection } from '@tiptap/pm/state';
import type { ResolvedPos } from '@tiptap/pm/model';
import { createTable } from '@tiptap/extension-table';

import type { EditorActionId } from '../commands/types';

/**
 * 斜杠里要按当前位置收掉的块。列表和段落、行内公式不在这里。
 */
const SLASH_BLOCK_NODES: Partial<Record<EditorActionId, string>> = {
  toggleHeading1: 'heading',
  toggleHeading2: 'heading',
  toggleHeading3: 'heading',
  toggleHeading4: 'heading',
  toggleHeading5: 'heading',
  toggleHeading6: 'heading',
  toggleBlockquote: 'blockquote',
  insertCallout: 'callout',
  toggleCodeBlock: 'codeBlock',
  insertMermaid: 'codeBlock',
  setHorizontalRule: 'horizontalRule',
  insertTable: 'table',
  insertBlockMath: 'blockMath',
  insertImage: 'image',
};

/**
 * 当前文字块的直接父节点能否换成这种块。
 * 放不下就拒绝，避免插入命令把表格、引用、列表从光标处切开。
 */
export function textblockParentAllows(
  state: EditorState,
  nodeType: NodeType,
  at?: number,
): boolean {
  const max = state.doc.content.size;
  const pos = typeof at === 'number' ? Math.max(0, Math.min(at, max)) : null;
  const $pos = pos === null ? state.selection.$from : state.doc.resolve(pos);
  const container = textblockContainer($pos);
  if (!container) {
    return true;
  }
  const { parent, index } = container;
  return parent.canReplaceWith(index, index + 1, nodeType);
}

export function slashBlockAllowed(
  state: EditorState,
  action: EditorActionId,
): boolean {
  const nodeName = SLASH_BLOCK_NODES[action];
  if (!nodeName) {
    return true;
  }
  const nodeType = state.schema.nodes[nodeName];
  if (!nodeType) {
    return true;
  }
  return textblockParentAllows(state, nodeType);
}

function textblockContainer(
  $pos: ResolvedPos,
): { parent: PMNode; index: number } | null {
  let depth = $pos.depth;
  while (depth > 0 && !$pos.node(depth).isTextblock) {
    depth -= 1;
  }
  if (depth <= 0) {
    return null;
  }
  return {
    parent: $pos.node(depth - 1),
    index: $pos.index(depth - 1),
  };
}

function insertedBlockTypes(
  state: EditorState,
  value: unknown,
): NodeType[] | null {
  let content: PMNode | Fragment;
  try {
    content = createNodeFromContent(value as never, state.schema);
  } catch {
    return null;
  }

  const nodes: PMNode[] = [];
  if (content instanceof Fragment) {
    content.forEach((node) => nodes.push(node));
  } else if (content.type.name === 'doc') {
    content.forEach((node) => nodes.push(node));
  } else {
    nodes.push(content);
  }

  return nodes.filter((node) => node.isBlock).map((node) => node.type);
}

function blocksFit(
  state: EditorState,
  types: NodeType[] | null,
  at?: number,
): boolean {
  if (!types) {
    return true;
  }
  return types.every((nodeType) => textblockParentAllows(state, nodeType, at));
}

/**
 * 包住会把容器切开的插入命令。优先级低于默认扩展，后注册的命令覆盖原实现。
 */
export const PlainContainerGuard = Extension.create({
  name: 'plainContainerGuard',
  priority: 10,

  addCommands() {
    return {
      insertContentAt:
        (position, value, options) =>
        (props) => {
          const at = typeof position === 'number' ? position : position.from;
          const types = insertedBlockTypes(props.state, value);
          if (!blocksFit(props.state, types, at)) {
            return false;
          }
          return coreCommands.insertContentAt(position, value, options)(props);
        },
      insertTable:
        (options) =>
        ({ tr, dispatch, editor }) => {
          const tableType = editor.schema.nodes.table;
          if (tableType && !textblockParentAllows(editor.state, tableType)) {
            return false;
          }

          const rows = options?.rows ?? 3;
          const cols = options?.cols ?? 3;
          const withHeaderRow = options?.withHeaderRow ?? true;
          const node = createTable(editor.schema, rows, cols, withHeaderRow);

          if (dispatch) {
            const offset = tr.selection.from + 1;
            tr.replaceSelectionWith(node)
              .scrollIntoView()
              .setSelection(TextSelection.near(tr.doc.resolve(offset)));
          }

          return true;
        },
    };
  },
});
