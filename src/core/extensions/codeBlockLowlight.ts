import CodeBlockLowlightBase from '@tiptap/extension-code-block-lowlight';

/**
 * 代码块（含 Mermaid）Backspace 与块公式对齐：
 * - 源码已空 → clearNodes（拆掉代码块）
 * - 有内容且在块首 → 不拆块（避免 joinBackward / TipTap 清外壳）
 */
export const CodeBlockLowlight = CodeBlockLowlightBase.extend({
  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      Backspace: () => {
        const { empty, $anchor } = this.editor.state.selection;
        if (!empty || $anchor.parent.type.name !== this.name) {
          return false;
        }

        if (!$anchor.parent.textContent.length) {
          return this.editor.commands.clearNodes();
        }

        if ($anchor.parentOffset === 0) {
          return true;
        }

        return false;
      },
    };
  },
});
