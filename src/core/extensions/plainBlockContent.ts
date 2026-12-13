import { Blockquote } from '@tiptap/extension-blockquote';
import { ListItem, TaskItem } from '@tiptap/extension-list';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';

/**
 * 表格单元格、引用、提示块的直接子节点：段落，或 `group` 含 `list` 的列表。
 * 无序、有序、任务列表都是 `block list`。
 */
export const PLAIN_BLOCK_CONTENT = '(paragraph | list)+';

/**
 * 列表项：第一项必须是段落，后面只能再跟段落或嵌套列表。
 * 用来替换 TipTap 默认的 `paragraph block*`，避免列表里再套代码块、表格等。
 */
export const LIST_ITEM_CONTENT = 'paragraph (paragraph | list)*';

export const PlainBlockquote = Blockquote.extend({
  content: PLAIN_BLOCK_CONTENT,
});

/**
 * 对齐沿用 TipTap `TableCell` / `TableHeader` 的 `align` 属性，渲染为 `text-align`。
 * 这里只收紧 content，避免格子里再套代码块、表格等。
 */
export const PlainTableCell = TableCell.extend({
  content: PLAIN_BLOCK_CONTENT,
});

export const PlainTableHeader = TableHeader.extend({
  content: PLAIN_BLOCK_CONTENT,
});

export const PlainListItem = ListItem.extend({
  content: LIST_ITEM_CONTENT,
});

export const PlainTaskItem = TaskItem.extend({
  content() {
    return this.options.nested ? LIST_ITEM_CONTENT : 'paragraph+';
  },
});
