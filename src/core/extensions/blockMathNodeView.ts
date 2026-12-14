import { BlockMath } from '@tiptap/extension-mathematics';
import { InputRule } from '@tiptap/core';
import type { KatexOptions } from 'katex';
import katex from 'katex';
import { NodeSelection, Plugin, TextSelection } from '@tiptap/pm/state';
import type { EditorView, NodeView, ViewMutationRecord } from '@tiptap/pm/view';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';

import { ZH_CN, type UmeanMessages } from '../i18n';
import { adjacentBlockInArrowDirection, plainArrowDirection } from './adjacentBlock';
import { copyToClipboard } from '../utils/clipboard';
import { placeCaretAfterNodePos } from '../utils/placeCaretAfterBlock';

export interface BlockMathNodeViewOptions {
  katexOptions?: KatexOptions;
  /** 国际化文案，默认 zh-CN */
  messages?: UmeanMessages;
}

const activeBlockMathNodeViews = new Set<BlockMathNodeView>();

/** 根据内容自动调整块级公式源码 textarea 高度，避免内部滚动条 */
export function resizeBlockMathSourceArea(sourceArea: HTMLTextAreaElement): void {
  sourceArea.style.height = 'auto';

  let nextHeight = sourceArea.scrollHeight;
  if (nextHeight <= 0) {
    const styles = getComputedStyle(sourceArea);
    const lineHeight = Number.parseFloat(styles.lineHeight) || 21;
    const paddingY =
      (Number.parseFloat(styles.paddingTop) || 0) +
      (Number.parseFloat(styles.paddingBottom) || 0);
    const lineCount = Math.max(1, sourceArea.value.split('\n').length);
    nextHeight = lineCount * lineHeight + paddingY;
  }

  sourceArea.style.height = `${nextHeight}px`;
}

/**
 * 块级公式 NodeView：工具栏「公式 / 源码」切换预览与源码编辑，右侧复制按钮。
 * 空块默认源码编辑；源码为空且光标在开头时 Backspace 删除整块（与代码块一致）。
 */
class BlockMathNodeView implements NodeView {
  dom: HTMLElement;

  private toolbar: HTMLElement;
  private tabs: HTMLElement;
  private previewButton: HTMLButtonElement;
  private sourceButton: HTMLButtonElement;
  private copyButton: HTMLButtonElement;
  private sourceArea: HTMLTextAreaElement;
  private previewDom: HTMLElement;
  private node: ProseMirrorNode;
  private view: EditorView;
  private getPos: () => number | undefined;
  private katexOptions: KatexOptions | undefined;
  private messages: UmeanMessages;
  private isPreview = false;
  /** 正在把焦点送进源码，这段时间的 blur 不算光标丢失。 */
  private holdingEdit = false;
  destroyed = false;
  private copyResetTimer: { current: ReturnType<typeof setTimeout> | undefined } = { current: undefined };

  constructor(
    node: ProseMirrorNode,
    view: EditorView,
    getPos: () => number | undefined,
    katexOptions?: KatexOptions,
    messages?: UmeanMessages,
  ) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;
    this.katexOptions = katexOptions;
    this.messages = messages ?? ZH_CN;

    this.dom = document.createElement('div');
    this.dom.className = 'block-math-nodeview';
    this.dom.draggable = false;

    this.toolbar = document.createElement('div');
    this.toolbar.className = 'block-math-toolbar';
    this.toolbar.setAttribute('contenteditable', 'false');

    this.tabs = document.createElement('div');
    this.tabs.className = 'block-math-toolbar__tabs';

    this.previewButton = document.createElement('button');
    this.previewButton.type = 'button';
    this.previewButton.className = 'block-math-toolbar__button';
    this.previewButton.textContent = this.messages.blockMathPreview;
    this.previewButton.addEventListener('mousedown', (event) => {
      event.preventDefault();
      this.enterPreviewMode();
    });

    this.sourceButton = document.createElement('button');
    this.sourceButton.type = 'button';
    this.sourceButton.className = 'block-math-toolbar__button';
    this.sourceButton.textContent = this.messages.source;
    this.sourceButton.addEventListener('mousedown', (event) => {
      event.preventDefault();
      this.enterEditMode();
    });

    this.copyButton = document.createElement('button');
    this.copyButton.type = 'button';
    this.copyButton.className = 'block-math-toolbar__button block-math-toolbar__copy';
    this.copyButton.textContent = this.messages.copy;
    this.copyButton.addEventListener('mousedown', (event) => {
      event.preventDefault();
      void this.copySource();
    });

    this.tabs.append(this.previewButton, this.sourceButton);
    this.toolbar.append(this.tabs, this.copyButton);
    this.dom.appendChild(this.toolbar);

    this.sourceArea = document.createElement('textarea');
    this.sourceArea.className = 'block-math-source';
    this.sourceArea.spellcheck = false;
    this.sourceArea.placeholder = this.messages.blockMathPlaceholder;
    this.sourceArea.value = node.attrs.latex ?? '';
    this.sourceArea.addEventListener('input', () => {
      if (!this.view.editable) return;
      this.resizeSourceArea();
      this.commitLatex(this.sourceArea.value);
    });
    this.sourceArea.addEventListener('keydown', (event) => {
      this.handleSourceKeyDown(event);
    });
    this.sourceArea.addEventListener('beforeinput', (event) => {
      this.handleSourceBeforeInput(event);
    });
    this.sourceArea.addEventListener('blur', () => {
      this.previewWhenCaretLeaves();
    });
    this.dom.appendChild(this.sourceArea);
    this.resizeSourceArea();

    this.previewDom = document.createElement('div');
    this.previewDom.className = 'block-math-preview';
    this.previewDom.setAttribute('contenteditable', 'false');
    this.dom.appendChild(this.previewDom);

    activeBlockMathNodeViews.add(this);
    this.syncMode();
    this.syncEditable();

    queueMicrotask(() => {
      if (this.destroyed || !this.dom.isConnected) return;
      if (String(this.node.attrs.latex ?? '').trim()) {
        this.enterPreviewMode();
      } else {
        this.enterEditMode();
      }
    });
  }

  update(node: ProseMirrorNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;

    if (!this.isPreview && document.activeElement !== this.sourceArea) {
      this.sourceArea.value = String(node.attrs.latex ?? '');
      this.resizeSourceArea();
    }

    if (this.isPreview) {
      this.renderPreview();
    }

    return true;
  }

  ignoreMutation(_mutation: ViewMutationRecord): boolean {
    return true;
  }

  stopEvent(event: Event): boolean {
    // 禁止从公式块本体发起原生拖拽（改用左侧手柄）
    if (
      event.type === 'dragstart' ||
      event.type === 'drag' ||
      event.type === 'dragend' ||
      event.type === 'drop'
    ) {
      return true;
    }

    const target = event.target as Node;
    if (this.toolbar.contains(target)) return true;
    if (!this.isPreview && this.sourceArea.contains(target)) return true;
    if (this.isPreview && this.previewDom.contains(target)) return true;
    return false;
  }

  destroy(): void {
    this.destroyed = true;
    activeBlockMathNodeViews.delete(this);
    if (this.copyResetTimer.current) {
      clearTimeout(this.copyResetTimer.current);
    }
  }

  syncEditable(): void {
    this.sourceArea.readOnly = !this.view.editable;
  }

  enterEditMode(): void {
    this.syncEditable();
    if (!this.view.editable) {
      this.holdingEdit = false;
      if (this.isPreview) {
        this.isPreview = false;
        this.sourceArea.value = String(this.node.attrs.latex ?? '');
        this.syncMode();
        this.resizeSourceArea();
      }
      return;
    }

    this.holdingEdit = true;
    const focus = () => {
      if (this.destroyed || this.isPreview || !this.dom.isConnected) return;
      this.resizeSourceArea();
      this.sourceArea.focus();
    };

    if (!this.isPreview) {
      focus();
      this.holdingEdit = false;
      return;
    }

    this.isPreview = false;
    this.sourceArea.value = String(this.node.attrs.latex ?? '');
    this.syncMode();
    focus();
    // textarea 刚从 display:none 显示出来，同一帧里 focus 选区有效但画不出光标
    requestAnimationFrame(() => {
      this.holdingEdit = false;
      if (this.destroyed || this.isPreview) return;
      if (this.caretInSource()) {
        focus();
        return;
      }
      this.enterPreviewMode(false);
    });
  }

  private enterPreviewMode(placeCaret = true): void {
    if (this.isPreview) return;

    if (this.view.editable) {
      this.commitLatex(this.sourceArea.value);
    }
    this.isPreview = true;
    this.syncMode();
    this.renderPreview();
    if (!placeCaret) return;
    const pos = this.getPos();
    if (typeof pos === 'number') {
      placeCaretAfterNodePos(this.view, pos);
    }
  }

  /** 源码框失焦且焦点不在本块工具栏上时切回图形，不把光标拉回编辑器。 */
  private previewWhenCaretLeaves(): void {
    if (!this.view.editable) return;
    queueMicrotask(() => {
      if (this.destroyed || this.isPreview || this.holdingEdit) return;
      if (this.caretInSource()) return;
      this.enterPreviewMode(false);
    });
  }

  private caretInSource(): boolean {
    const active = document.activeElement;
    return active === this.sourceArea || (!!active && this.dom.contains(active));
  }

  private syncMode(): void {
    this.dom.classList.toggle('block-math-nodeview--preview', this.isPreview);
    this.dom.classList.toggle('block-math-nodeview--edit', !this.isPreview);
    this.previewButton.setAttribute('aria-pressed', String(this.isPreview));
    this.sourceButton.setAttribute('aria-pressed', String(!this.isPreview));
  }

  private commitLatex(latex: string): void {
    if (!this.view.editable) return;
    if (latex === this.node.attrs.latex) return;

    const pos = this.getPos();
    if (pos == null) return;

    this.view.dispatch(
      this.view.state.tr.setNodeMarkup(pos, undefined, { latex }),
    );
  }

  private renderPreview(): void {
    const latex = String(this.node.attrs.latex ?? '');
    this.previewDom.innerHTML = '';

    if (!latex.trim()) {
      this.previewDom.textContent = this.messages.blockMathEmpty;
      return;
    }

    try {
      katex.render(latex, this.previewDom, {
        displayMode: true,
        throwOnError: false,
        ...this.katexOptions,
      });
    } catch {
      this.previewDom.textContent = `${this.messages.blockMathError}\n${latex}`;
    }
  }

  /** 上下键从相邻块进入源码；测试与键盘插件使用。 */
  focusSourceEdge(edge: 'start' | 'end'): void {
    this.enterEditMode();
    if (!this.view.editable) return;
    const offset = edge === 'start' ? 0 : this.sourceArea.value.length;
    const place = () => {
      if (this.destroyed || this.isPreview || !this.dom.isConnected) return;
      this.sourceArea.focus();
      this.sourceArea.setSelectionRange(offset, offset);
    };
    place();
    requestAnimationFrame(place);
  }

  position(): number | undefined {
    return this.getPos();
  }

  private caretAtStart(): boolean {
    return (
      this.sourceArea.selectionStart === 0 && this.sourceArea.selectionEnd === 0
    );
  }

  private caretAtEnd(): boolean {
    const end = this.sourceArea.value.length;
    return (
      this.sourceArea.selectionStart === end &&
      this.sourceArea.selectionEnd === end
    );
  }

  private handleSourceBeforeInput(event: Event): void {
    if (!this.view.editable) return;
    const inputEvent = event as InputEvent;
    if (
      inputEvent.inputType !== 'insertParagraph' &&
      inputEvent.inputType !== 'insertLineBreak'
    ) {
      return;
    }
    if (!this.exitSourceOnTripleEnter()) {
      return;
    }
    event.preventDefault();
  }

  private handleSourceKeyDown(event: KeyboardEvent): void {
    if (!this.view.editable) return;
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }

    if (event.key === 'ArrowUp' && !event.shiftKey && this.caretAtStart()) {
      event.preventDefault();
      this.moveCaretBefore();
      return;
    }

    if (event.key === 'ArrowDown' && !event.shiftKey && this.caretAtEnd()) {
      event.preventDefault();
      this.moveCaretAfter();
      return;
    }

    if (event.key === 'Enter' && !event.shiftKey && this.exitSourceOnTripleEnter()) {
      event.preventDefault();
      return;
    }

    if (event.key !== 'Backspace') {
      return;
    }
    if (this.sourceArea.value.length > 0 || !this.caretAtStart()) {
      return;
    }

    event.preventDefault();
    this.deleteSelf();
  }

  /** 源码末尾已有两个换行时，第三次回车在公式下插入段落。 */
  private exitSourceOnTripleEnter(): boolean {
    if (!this.caretAtEnd() || !this.sourceArea.value.endsWith('\n\n')) {
      return false;
    }

    const latex = this.sourceArea.value.slice(0, -2);
    this.sourceArea.value = latex;
    this.commitLatex(latex);
    this.resizeSourceArea();

    const pos = this.getPos();
    if (typeof pos !== 'number') {
      return false;
    }
    const node = this.view.state.doc.nodeAt(pos);
    const paragraph = this.view.state.schema.nodes.paragraph;
    if (!node || !paragraph) {
      return false;
    }

    const after = pos + node.nodeSize;
    let tr = this.view.state.tr.insert(after, paragraph.create());
    tr = tr.setSelection(TextSelection.near(tr.doc.resolve(after + 1)));
    this.view.dispatch(tr.scrollIntoView());
    this.view.focus();
    return true;
  }

  private moveCaretBefore(): void {
    const pos = this.getPos();
    if (typeof pos !== 'number') {
      return;
    }

    const { state, dispatch } = this.view;
    const $pos = state.doc.resolve(pos);
    const index = $pos.index();
    if (index > 0) {
      const prev = $pos.parent.child(index - 1);
      if (prev.isTextblock) {
        const prevPos = pos - prev.nodeSize;
        const caret = prevPos + prev.nodeSize - 1;
        dispatch(
          state.tr
            .setSelection(TextSelection.create(state.doc, caret))
            .scrollIntoView(),
        );
        this.view.focus();
        return;
      }
    }

    dispatch(
      state.tr
        .setSelection(TextSelection.near(state.doc.resolve(pos), -1))
        .scrollIntoView(),
    );
    this.view.focus();
  }

  private moveCaretAfter(): void {
    const pos = this.getPos();
    if (typeof pos !== 'number') {
      return;
    }

    const { state, dispatch } = this.view;
    const node = state.doc.nodeAt(pos);
    if (!node) {
      return;
    }

    const after = pos + node.nodeSize;
    const next = after < state.doc.content.size ? state.doc.nodeAt(after) : null;
    if (next?.isTextblock) {
      dispatch(
        state.tr
          .setSelection(TextSelection.create(state.doc, after + 1))
          .scrollIntoView(),
      );
      this.view.focus();
      return;
    }

    placeCaretAfterNodePos(this.view, pos);
  }

  private deleteSelf(): void {
    const pos = this.getPos();
    if (typeof pos !== 'number') {
      return;
    }

    const { state } = this.view;
    const paragraphType = state.schema.nodes.paragraph;
    if (!paragraphType) {
      return;
    }

    // 换成空段落并把光标放进去，避免直接跳到下一行已有内容
    const tr = state.tr.replaceWith(
      pos,
      pos + this.node.nodeSize,
      paragraphType.create(),
    );
    tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)));
    this.view.dispatch(tr.scrollIntoView());
    this.view.focus();
  }

  private focusSource(): void {
    if (!this.view.editable) return;
    if (this.isPreview) {
      this.enterEditMode();
      return;
    }

    this.sourceArea.focus();
    const end = this.sourceArea.value.length;
    this.sourceArea.setSelectionRange(end, end);
  }

  private async copySource(): Promise<void> {
    await copyToClipboard(
      String(this.node.attrs.latex ?? ''),
      this.copyButton,
      this.messages,
      this.copyResetTimer,
      () => this.focusSource(),
    );
  }

  private resizeSourceArea(): void {
    resizeBlockMathSourceArea(this.sourceArea);
  }
}

function blockMathViewAt(pos: number): BlockMathNodeView | undefined {
  for (const nodeView of activeBlockMathNodeViews) {
    if (nodeView.destroyed) {
      continue;
    }
    if (nodeView.position() === pos) {
      return nodeView;
    }
  }
  return undefined;
}

function enterBlockMathFromKey(view: EditorView, event: KeyboardEvent): boolean {
  const direction = plainArrowDirection(event);
  if (!direction) {
    return false;
  }

  const { selection } = view.state;
  if (selection instanceof NodeSelection && selection.node.type.name === 'blockMath') {
    blockMathViewAt(selection.from)?.focusSourceEdge(
      direction === 'up' ? 'end' : 'start',
    );
    event.preventDefault();
    return true;
  }

  const adjacent = adjacentBlockInArrowDirection(selection, direction, view);
  if (adjacent?.node.type.name !== 'blockMath') {
    return false;
  }

  const nodeView = blockMathViewAt(adjacent.pos);
  if (!nodeView) {
    return false;
  }

  nodeView.focusSourceEdge(direction === 'down' ? 'start' : 'end');
  event.preventDefault();
  return true;
}

/** 覆盖默认 BlockMath NodeView，并追加 $$$ + 空格快捷输入 */
export const BlockMathWithNodeView = BlockMath.extend<BlockMathNodeViewOptions>({
  // 高于表格（默认 100），上下键先于 prosemirror-tables，避免离开格子时选区掉进 atom
  priority: 110,
  draggable: false,

  addProseMirrorPlugins() {
    const parent = this.parent?.() ?? [];
    return [
      ...parent,
      new Plugin({
        view() {
          const sync = () => {
            for (const nodeView of activeBlockMathNodeViews) {
              if (!nodeView.destroyed) {
                nodeView.syncEditable();
              }
            }
          };
          return { update: sync };
        },
        props: {
          handleKeyDown(view, event) {
            return enterBlockMathFromKey(view, event);
          },
        },
      }),
    ];
  },

  addNodeView() {
    const { katexOptions, messages } = this.options;

    return ({ node, view, getPos }) =>
      new BlockMathNodeView(node, view, getPos, katexOptions, messages);
  },

  addInputRules() {
    const parentRules = this.parent?.() ?? [];

    return [
      ...parentRules,
      new InputRule({
        find: /^\$\$\$\s$/,
        handler: ({ state, range }) => {
          const { schema, tr } = state;
          const blockMath = schema.nodes.blockMath;
          if (!blockMath) return;

          const $from = tr.doc.resolve(range.from);
          const blockStart = $from.before();
          const block = tr.doc.nodeAt(blockStart);
          const node = blockMath.create({ latex: '' });

          if (block?.isTextblock && block.textContent.trim() === '$$$') {
            tr.replaceWith(blockStart, blockStart + block.nodeSize, node);
            tr.setSelection(NodeSelection.create(tr.doc, blockStart));
          } else {
            tr.delete(range.from, range.to);
            const pos = tr.mapping.map(range.from);
            tr.insert(pos, node);
            tr.setSelection(NodeSelection.create(tr.doc, pos));
          }
        },
      }),
    ];
  },
});

/** @deprecated 使用 BlockMathWithNodeView；保留别名以兼容旧导出 */
export const BlockMathNodeViewExtension = BlockMathWithNodeView;

/** @internal 测试用：清空活跃 NodeView 追踪 */
export function resetBlockMathNodeViewsForTests(): void {
  activeBlockMathNodeViews.clear();
}
