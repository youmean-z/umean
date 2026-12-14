import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { renderDocument } from './document';

describe('renderDocument', () => {
  it('wraps the document for rich.css and escapes text', () => {
    const html = renderDocument({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: '<script>alert(1)</script>' }],
        },
      ],
    });

    expect(html).toContain('class="umean-editor"');
    expect(html).toContain('class="ProseMirror" contenteditable="false"');
    expect(html).toContain('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
    expect(html).not.toContain('<script>');
  });

  it('puts the first mark on the outside', () => {
    const html = renderDocument({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Hi',
              marks: [{ type: 'bold' }, { type: 'italic' }],
            },
          ],
        },
      ],
    });

    expect(html).toContain('<strong><em>Hi</em></strong>');
  });

  it('renders a heading, a callout label, and a task', () => {
    const html = renderDocument({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: '标题' }],
        },
        {
          type: 'callout',
          attrs: { type: 'warning' },
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: '小心' }],
            },
          ],
        },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: true },
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: '完成' }],
                },
              ],
            },
          ],
        },
      ],
    });

    expect(html).toContain('<h2>标题</h2>');
    expect(html).toContain('umean-callout--warning');
    expect(html).toContain('data-callout-label="警告"');
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain('checked="checked" disabled');
  });

  it('uses English callout labels when locale is en', () => {
    const html = renderDocument(
      {
        type: 'doc',
        content: [
          {
            type: 'callout',
            attrs: { type: 'tip' },
            content: [{ type: 'paragraph' }],
          },
        ],
      },
      { locale: 'en' },
    );

    expect(html).toContain('data-callout-label="Tip"');
  });

  it('drops a javascript link and keeps the text', () => {
    const html = renderDocument({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: '点我',
              marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
            },
          ],
        },
      ],
    });

    expect(html).toContain('点我');
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('javascript:');
  });

  it('highlights a code block and leaves mermaid as source', () => {
    const html = renderDocument({
      type: 'doc',
      content: [
        {
          type: 'codeBlock',
          attrs: { language: 'js' },
          content: [{ type: 'text', text: 'const x = 1' }],
        },
        {
          type: 'codeBlock',
          attrs: { language: 'mermaid' },
          content: [{ type: 'text', text: 'graph TD; A-->B' }],
        },
      ],
    });

    expect(html).toContain('class="code-block-nodeview"');
    expect(html).toContain('class="language-javascript"');
    expect(html).toContain('hljs-keyword');
    expect(html).toContain('class="mermaid-nodeview mermaid-nodeview--code"');
    expect(html).toContain('class="mermaid-preview"');
    expect(html).toContain('graph TD; A--&gt;B');
    expect(html).not.toContain('<svg');
  });

  it('renders math with katex and a centered table cell', () => {
    const html = renderDocument({
      type: 'doc',
      content: [
        { type: 'inlineMath', attrs: { latex: 'E=mc^2' } },
        { type: 'blockMath', attrs: { latex: '\\frac{1}{2}' } },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  attrs: { align: 'center', colspan: 2 },
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: '中' }],
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: 'image',
          attrs: { src: '/media/a.png', alt: '图' },
        },
      ],
    });

    expect(html).toContain('data-type="inline-math"');
    expect(html).toContain('data-latex="E=mc^2"');
    expect(html).toContain('class="katex"');
    expect(html).toContain('block-math-nodeview--preview');
    expect(html).toContain('colspan="2"');
    expect(html).toContain('style="text-align: center"');
    expect(html).toContain('<img src="/media/a.png" alt="图">');
  });

  it('returns an empty string for missing input', () => {
    expect(renderDocument(null)).toBe('');
    expect(renderDocument(undefined)).toBe('');
  });

  it('does not import the editor', () => {
    const source = readFileSync(join(process.cwd(), 'src/render/document.ts'), 'utf8');
    expect(source).not.toMatch(/@tiptap|prosemirror|from 'mermaid'|from "mermaid"/);
  });
});
