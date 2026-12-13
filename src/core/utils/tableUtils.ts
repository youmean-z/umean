import type { Transaction } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { ResolvedPos } from '@tiptap/pm/model';
import { TableMap } from '@tiptap/pm/tables';

export type TableAlign = 'left' | 'center' | 'right';

const ALIGN_SUFFIX_MAP: Record<string, TableAlign> = {
  c: 'center',
  l: 'left',
  r: 'right',
};

export function parseAlignSuffix(suffix?: string): TableAlign | null {
  if (!suffix) {
    return null;
  }

  return ALIGN_SUFFIX_MAP[suffix] ?? null;
}

export function normalizeTableAlign(value: unknown): TableAlign | null {
  if (value === 'left' || value === 'center' || value === 'right') {
    return value;
  }

  return null;
}

export function applyAlignToTable(
  tr: Transaction,
  tablePos: number,
  align: TableAlign,
): void {
  const table = tr.doc.nodeAt(tablePos);
  if (!table || table.type.name !== 'table') {
    return;
  }

  table.descendants((node, relativePos) => {
    if (node.type.name === 'tableCell' || node.type.name === 'tableHeader') {
      tr.setNodeMarkup(tablePos + 1 + relativePos, undefined, {
        ...node.attrs,
        align,
      });
    }
  });
}

export type TableAlignAxis = 'row' | 'column';

/**
 * 把当前格所在的整行或整列设成同一对齐。
 * 地图坐标相对表格内容起点，改的是属性，位置不会变。
 */
export function applyAlignToAxis(
  tr: Transaction,
  cellPos: number,
  align: TableAlign,
  axis: TableAlignAxis,
): void {
  const $pos = tr.doc.resolve(cellPos);
  let tableDepth = -1;
  for (let depth = $pos.depth; depth > 0; depth--) {
    if ($pos.node(depth).type.name === 'table') {
      tableDepth = depth;
      break;
    }
  }
  if (tableDepth < 0) {
    return;
  }

  const table = $pos.node(tableDepth);
  const tableStart = $pos.start(tableDepth);
  const map = TableMap.get(table);
  let rect;
  try {
    rect = map.findCell(cellPos - tableStart);
  } catch {
    return;
  }

  const offsets = new Set<number>();
  if (axis === 'row') {
    for (let col = 0; col < map.width; col++) {
      offsets.add(map.map[rect.top * map.width + col]!);
    }
  } else {
    for (let row = 0; row < map.height; row++) {
      offsets.add(map.map[row * map.width + rect.left]!);
    }
  }

  for (const offset of offsets) {
    const pos = tableStart + offset;
    const node = tr.doc.nodeAt(pos);
    if (!node || (node.type.name !== 'tableCell' && node.type.name !== 'tableHeader')) {
      continue;
    }
    tr.setNodeMarkup(pos, undefined, {
      ...node.attrs,
      align,
    });
  }
}

export function findCellAtPos(
  $pos: ResolvedPos,
): { pos: number; node: ProseMirrorNode } | null {
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    if (node.type.name === 'tableCell' || node.type.name === 'tableHeader') {
      return { pos: $pos.before(depth), node };
    }
  }

  return null;
}
