import type { Node as ProseMirrorNode, ResolvedPos } from '@tiptap/pm/model';
import { NodeSelection, type Selection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

export type ArrowDirection = 'up' | 'down';

export interface AdjacentBlock {
  node: ProseMirrorNode;
  pos: number;
}

/** 无修饰键的上下方向；其余按键交给默认处理。 */
export function plainArrowDirection(event: KeyboardEvent): ArrowDirection | null {
  if (event.shiftKey || event.altKey || event.metaKey || event.ctrlKey || event.isComposing) {
    return null;
  }
  if (event.key === 'ArrowDown') return 'down';
  if (event.key === 'ArrowUp') return 'up';
  return null;
}

/**
 * 光标已经顶到当前块的上沿或下沿时，沿父节点往外找到箭头方向上的下一个块。
 * 表格里上下键按行走：还有上一行或下一行就停在表内，到了首行或末行才看到表外的块。
 * 列表、引用这类容器则在最后一个子块之后才爬出去。
 */
export function adjacentBlockInArrowDirection(
  selection: Selection,
  direction: ArrowDirection,
  view?: EditorView,
): AdjacentBlock | null {
  if (selection instanceof NodeSelection) {
    return adjacentFromSelectedNode(selection.$from, selection.node, direction);
  }

  if (!selection.empty) {
    return null;
  }

  const $from = selection.$from;
  if (!atVerticalEdge($from, direction, view)) {
    return null;
  }

  return siblingWalkingUp($from, $from.depth, direction);
}

/** 文字块末尾，或这一行在视觉上已经不能再往该方向移动。 */
function atVerticalEdge(
  $from: ResolvedPos,
  direction: ArrowDirection,
  view?: EditorView,
): boolean {
  if (!$from.parent.isTextblock) {
    return false;
  }

  const atStoredEdge =
    direction === 'down'
      ? $from.parentOffset === $from.parent.content.size
      : $from.parentOffset === 0;
  if (atStoredEdge) {
    return true;
  }

  return view?.endOfTextblock(direction === 'down' ? 'down' : 'up') ?? false;
}

function adjacentFromSelectedNode(
  $from: ResolvedPos,
  node: ProseMirrorNode,
  direction: ArrowDirection,
): AdjacentBlock | null {
  const parentRole = $from.parent.type.spec.tableRole;
  if (parentRole === 'row' || parentRole === 'table') {
    if ($from.depth === 0) {
      return null;
    }
    return siblingWalkingUp($from, $from.depth, direction);
  }

  const index = $from.index();
  const parent = $from.parent;

  if (direction === 'down' && index < parent.childCount - 1) {
    return { node: parent.child(index + 1), pos: $from.pos + node.nodeSize };
  }

  if (direction === 'up' && index > 0) {
    const prev = parent.child(index - 1);
    return { node: prev, pos: $from.pos - prev.nodeSize };
  }

  if ($from.depth === 0) {
    return null;
  }

  return siblingWalkingUp($from, $from.depth, direction);
}

function siblingWalkingUp(
  $from: ResolvedPos,
  startDepth: number,
  direction: ArrowDirection,
): AdjacentBlock | null {
  for (let depth = startDepth; depth >= 1; depth -= 1) {
    const index = $from.index(depth - 1);
    const parent = $from.node(depth - 1);
    const parentRole = parent.type.spec.tableRole;

    // 同一行里的格子是左右邻居，上下键要离开这一行，而不是进入旁边的格子
    if (parentRole === 'row') {
      continue;
    }

    const hasSibling = direction === 'down' ? index < parent.childCount - 1 : index > 0;
    // 还有上一行或下一行时交给表格自己的方向键
    if (parentRole === 'table' && hasSibling) {
      return null;
    }
    if (parentRole === 'table') {
      continue;
    }

    if (direction === 'down' && hasSibling) {
      return { node: parent.child(index + 1), pos: $from.after(depth) };
    }

    if (direction === 'up' && hasSibling) {
      const node = parent.child(index - 1);
      return { node, pos: $from.before(depth) - node.nodeSize };
    }
  }

  return null;
}
