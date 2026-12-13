import type { Editor } from '@tiptap/core';
import type { EditorState } from '@tiptap/pm/state';

import { findMermaidNodeViewAt } from '../extensions/mermaidCodeBlock';

export function findCodeBlockPos(state: EditorState): number | null {
  const selection = state?.selection;
  if (!selection) {
    return null;
  }

  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.name === 'codeBlock') {
      return $from.before(depth);
    }
  }

  return null;
}

/**
 * 选区在 mermaid 块内，或在紧随其后的段落（预览落点）时返回块起点。
 */
export function findMermaidCodeBlockPos(state: EditorState): number | null {
  if (!state?.selection || !state.doc) {
    return null;
  }

  const insidePos = findCodeBlockPos(state);
  if (insidePos != null) {
    const node = state.doc.nodeAt(insidePos);
    if (node?.type.name === 'codeBlock' && node.attrs.language === 'mermaid') {
      return insidePos;
    }
    return null;
  }

  const { selection } = state;
  const { $from } = selection;
  if (
    !selection.empty ||
    $from.parent.type.name !== 'paragraph' ||
    $from.depth < 1
  ) {
    return null;
  }

  const indexInParent = $from.index($from.depth - 1);
  if (indexInParent <= 0) {
    return null;
  }

  const prev = $from.node($from.depth - 1).child(indexInParent - 1);
  if (prev.type.name !== 'codeBlock' || prev.attrs.language !== 'mermaid') {
    return null;
  }

  return $from.before($from.depth) - prev.nodeSize;
}

export function isMermaidCodeBlockActive(editor: Editor): boolean {
  if (findMermaidCodeBlockPos(editor.state) != null) {
    return true;
  }

  // Bridge 单测等 mock editor 可能没有完整 selection
  return (
    editor.isActive('codeBlock') &&
    editor.getAttributes('codeBlock').language === 'mermaid'
  );
}

/** 当前 Mermaid 块切图表预览或源码。无 NodeView 时仍返回是否在 mermaid 块内。 */
export function setMermaidPreview(editor: Editor, preview: boolean): boolean {
  const pos = findMermaidCodeBlockPos(editor.state);
  if (pos == null) {
    return false;
  }

  const nodeView = findMermaidNodeViewAt(pos);
  if (!nodeView) {
    return true;
  }

  if (preview) {
    nodeView.enterPreviewMode();
  } else {
    nodeView.enterEditMode();
  }

  return true;
}

export function isMermaidPreviewActive(editor: Editor): boolean {
  const pos = findMermaidCodeBlockPos(editor.state);
  if (pos == null) {
    return false;
  }

  return findMermaidNodeViewAt(pos)?.isPreviewMode ?? true;
}
