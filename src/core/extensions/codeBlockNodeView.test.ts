import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import python from 'highlight.js/lib/languages/python';

import { ZH_CN } from '../i18n';
import { createCodeBlockLowlight } from '../utils/lowlight';
import { CodeBlockLowlight } from './codeBlockLowlight';
import { CodeBlockEnter, CodeBlockToolbar } from './codeBlockNodeView';

function createToolbarEditorExtensions(
  languages?: Parameters<typeof createCodeBlockLowlight>[0],
) {
  const codeBlockLanguageConfig = createCodeBlockLowlight(languages);

  return [
    StarterKit.configure({ codeBlock: false }),
    CodeBlockLowlight.configure({
      lowlight: codeBlockLanguageConfig.lowlight,
      defaultLanguage: codeBlockLanguageConfig.defaultLanguageId,
    }),
    CodeBlockEnter,
    CodeBlockToolbar.configure({
      toolbar: { enabled: true },
      mermaid: { enabled: false },
      languages: codeBlockLanguageConfig.languages,
      aliasToId: codeBlockLanguageConfig.aliasToId,
    }),
  ];
}

describe('CodeBlockToolbar extension', () => {
  it('extension has correct name', () => {
    expect(CodeBlockToolbar.name).toBe('codeBlockToolbar');
  });

  it('can disable toolbar via options', () => {
    const ext = CodeBlockToolbar.configure({
      toolbar: { enabled: false },
      mermaid: { enabled: false },
    });
    expect(ext.options.toolbar?.enabled).toBe(false);
  });
});

describe('CodeBlockToolbar NodeView in editor', () => {
  let writeText: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders toolbar for non-mermaid code blocks', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: "console.log('hi')" }],
          },
        ],
      },
    });

    const nodeview = div.querySelector('.code-block-nodeview');
    expect(nodeview).not.toBeNull();
    expect(div.querySelector('.code-block-toolbar__lang-trigger')).not.toBeNull();
    expect(div.querySelector('.code-block-toolbar__button')?.textContent).toBe(ZH_CN.copy);

    editor.destroy();
    div.remove();
  });

  it('copies code block source', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: "console.log('copy-me')" }],
          },
        ],
      },
    });

    const copyButton = div.querySelector('.code-block-toolbar__button') as HTMLButtonElement;
    copyButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    await vi.waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("console.log('copy-me')");
    });
    expect(copyButton.textContent).toBe(ZH_CN.copied);
    expect(editor.state.selection.$from.parent.type.name).toBe('codeBlock');

    editor.destroy();
    div.remove();
  });

  it('only shows configured languages in toolbar select', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(['js', 'css']),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: 'const x = 1' }],
          },
        ],
      },
    });

    const options = div.querySelectorAll('.code-block-toolbar__lang-option');
    const optionValues = [...options].map(
      (option) => (option as HTMLElement).dataset.value,
    );
    expect(optionValues).toEqual(['text', 'javascript', 'css']);

    editor.destroy();
    div.remove();
  });

  it('portals language menu to body when opened', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(['js', 'ts', 'css']),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: 'const x = 1' }],
          },
        ],
      },
    });

    const trigger = div.querySelector(
      '.code-block-toolbar__lang-trigger',
    ) as HTMLButtonElement;
    trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    const menu = document.body.querySelector(
      '.code-block-toolbar__lang-menu.is-portal',
    ) as HTMLElement | null;
    expect(menu).toBeTruthy();
    expect(menu!.parentElement).toBe(document.body);
    expect(menu!.hidden).toBe(false);
    expect(menu!.style.position).toBe('fixed');

    editor.destroy();
    div.remove();
    document
      .querySelectorAll('.code-block-toolbar__lang-menu.is-portal')
      .forEach((node) => node.remove());
  });

  it('changes code block language from toolbar select', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions([
        'javascript',
        { id: 'python', grammar: python, label: 'Python' },
      ]),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: 'const x = 1' }],
          },
        ],
      },
    });

    const pythonOption = div.querySelector(
      '.code-block-toolbar__lang-option[data-value="python"]',
    ) as HTMLElement;
    pythonOption.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    const json = editor.getJSON();
    const codeBlock = json.content?.[0];
    expect(codeBlock?.type).toBe('codeBlock');
    expect(codeBlock?.attrs?.language).toBe('python');

    const code = div.querySelector('.code-block-source code');
    expect(code?.className).toBe('language-python');

    editor.destroy();
    div.remove();
  });

  it('does not edit code or change language while readonly, but copy still works', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions([
        'javascript',
        { id: 'python', grammar: python, label: 'Python' },
      ]),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: 'const x = 1' }],
          },
        ],
      },
    });

    editor.setEditable(false);

    const code = div.querySelector('.code-block-source code') as HTMLElement;
    expect(code.getAttribute('contenteditable')).toBe('false');

    const trigger = div.querySelector(
      '.code-block-toolbar__lang-trigger',
    ) as HTMLButtonElement;
    trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(document.body.querySelector('.code-block-toolbar__lang-menu.is-portal')).toBeNull();

    const pythonOption = div.querySelector(
      '.code-block-toolbar__lang-option[data-value="python"]',
    ) as HTMLElement;
    pythonOption.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(editor.getJSON().content?.[0]?.attrs?.language).toBe('javascript');

    const copyButton = div.querySelector('.code-block-toolbar__button') as HTMLButtonElement;
    copyButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await vi.waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('const x = 1');
    });

    editor.setEditable(true);
    expect(code.getAttribute('contenteditable')).not.toBe('false');

    editor.destroy();
    div.remove();
  });

  it('uses plain text label when language is empty', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: null },
            content: [{ type: 'text', text: 'plain text' }],
          },
        ],
      },
    });

    const trigger = div.querySelector(
      '.code-block-toolbar__lang-trigger',
    ) as HTMLButtonElement;
    expect(trigger.textContent).toBe('纯文本');

    editor.destroy();
    div.remove();
  });

  it('omits highlight class when highlight is disabled', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions([
        {
          id: 'markdown',
          grammar: python,
          highlight: false,
          label: 'Markdown',
        },
      ]),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'markdown' },
            content: [{ type: 'text', text: '# title' }],
          },
        ],
      },
    });

    const code = div.querySelector('.code-block-source code');
    expect(code?.className).toBe('');

    editor.destroy();
    div.remove();
  });

  it('inserts newline after <html> via Enter in xml code block', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(['html']),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'xml' },
            content: [{ type: 'text', text: '<html>' }],
          },
        ],
      },
    });

    editor.commands.focus('end');

    const handled = editor.view.someProp(
      'handleKeyDown',
      (handler) =>
        handler(
          editor.view,
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
        ) ?? false,
    );
    expect(handled).toBe(true);

    const codeBlock = editor.getJSON().content?.[0];
    expect(codeBlock?.content?.[0]).toMatchObject({
      type: 'text',
      text: '<html>\n',
    });

    editor.destroy();
    div.remove();
  });

  it('exits the code block on the third enter via beforeinput', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: 'const a = 1\n\n' }],
          },
        ],
      },
    });

    editor.commands.focus('end');
    const event = new InputEvent('beforeinput', {
      inputType: 'insertParagraph',
      cancelable: true,
      bubbles: true,
    });
    const handled =
      editor.view.someProp('handleDOMEvents', (handlers) =>
        handlers.beforeinput?.(editor.view, event),
      ) ?? false;

    expect(handled).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(editor.state.doc.firstChild?.type.name).toBe('codeBlock');
    expect(editor.state.doc.firstChild?.textContent).toBe('const a = 1');
    expect(editor.state.doc.lastChild?.type.name).toBe('paragraph');
    expect(editor.state.selection.$from.parent.type.name).toBe('paragraph');

    editor.destroy();
    div.remove();
  });
});

describe('CodeBlockEnter Backspace', () => {
  function dispatchBackspace(view: Editor['view']): boolean {
    return (
      view.someProp('handleKeyDown', (handler) =>
        handler(
          view,
          new KeyboardEvent('keydown', {
            key: 'Backspace',
            bubbles: true,
            cancelable: true,
          }),
        ),
      ) ?? false
    );
  }

  it('clears empty code block into a paragraph', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
          },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'after' }],
          },
        ],
      },
    });

    editor.commands.setTextSelection(1);
    expect(dispatchBackspace(editor.view)).toBe(true);
    expect(editor.state.doc.firstChild?.type.name).toBe('paragraph');
    expect(editor.state.doc.textContent).toBe('after');

    editor.destroy();
    div.remove();
  });

  it('does not clear code block with content at document start', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(),
      content: {
        type: 'doc',
        content: [
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: 'const x = 1' }],
          },
        ],
      },
    });

    editor.commands.setTextSelection(1);
    expect(dispatchBackspace(editor.view)).toBe(true);
    expect(editor.state.doc.firstChild?.type.name).toBe('codeBlock');
    expect(editor.state.doc.firstChild?.textContent).toBe('const x = 1');

    editor.destroy();
    div.remove();
  });

  it('does not unwrap code block with content at block start after a paragraph', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(),
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'before' }],
          },
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: 'const x = 1' }],
          },
        ],
      },
    });

    let codeBlockPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'codeBlock') {
        codeBlockPos = pos;
        return false;
      }
      return true;
    });
    editor.commands.setTextSelection(codeBlockPos + 1);
    expect(dispatchBackspace(editor.view)).toBe(true);

    const codeBlock = editor.state.doc.child(1);
    expect(codeBlock.type.name).toBe('codeBlock');
    expect(codeBlock.textContent).toBe('const x = 1');
    expect(editor.state.doc.firstChild?.textContent).toBe('before');

    editor.destroy();
    div.remove();
  });
});

describe('CodeBlockEnter Mod-a', () => {
  it('selects only the current codeBlock contents', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    const editor = new Editor({
      element: div,
      extensions: createToolbarEditorExtensions(),
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'before' }],
          },
          {
            type: 'codeBlock',
            attrs: { language: 'javascript' },
            content: [{ type: 'text', text: 'const x = 1' }],
          },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'after' }],
          },
        ],
      },
    });

    let codeBlockPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'codeBlock') {
        codeBlockPos = pos;
        return false;
      }
      return true;
    });
    expect(codeBlockPos).toBeGreaterThanOrEqual(0);

    const codeBlock = editor.state.doc.nodeAt(codeBlockPos)!;
    editor.commands.setTextSelection(codeBlockPos + 1);

    const handled = editor.view.someProp(
      'handleKeyDown',
      (handler) =>
        handler(
          editor.view,
          new KeyboardEvent('keydown', {
            key: 'a',
            metaKey: true,
            bubbles: true,
            cancelable: true,
          }),
        ) ?? false,
    );
    expect(handled).toBe(true);

    const { from, to } = editor.state.selection;
    expect(from).toBe(codeBlockPos + 1);
    expect(to).toBe(codeBlockPos + codeBlock.nodeSize - 1);
    expect(from).toBeGreaterThan(0);
    expect(to).toBeLessThan(editor.state.doc.content.size);
    expect(editor.state.doc.textBetween(from, to)).toBe('const x = 1');

    editor.destroy();
    div.remove();
  });
});
