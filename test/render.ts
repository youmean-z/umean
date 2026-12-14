import { hydrateMermaid } from '../src/render/mermaid.ts';
import { renderDocument, type DocumentJSON, type DocumentMark } from '../src/render/index.ts';

function text(value: string, ...marks: DocumentMark[]): DocumentJSON {
  return marks.length ? { type: 'text', text: value, marks } : { type: 'text', text: value };
}

function p(...content: DocumentJSON[]): DocumentJSON {
  return { type: 'paragraph', content };
}

const link = (href: string): DocumentMark => ({
  type: 'link',
  attrs: { href },
});

const doc: DocumentJSON = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [text('只读渲染')],
    },
    p(
      text('这一页由 '),
      text('renderDocument', { type: 'code' }),
      text(' 生成，没有挂编辑器。'),
      text('重点', { type: 'highlight' }),
      text('、'),
      text('粗体', { type: 'bold' }),
      text('、'),
      text('斜体', { type: 'italic' }),
      text('，以及'),
      text('链接', link('https://example.com')),
      text('。'),
    ),
    {
      type: 'blockquote',
      content: [p(text('引用保持和编辑器里一样的左边线。'))],
    },
    {
      type: 'callout',
      attrs: { type: 'warning' },
      content: [p(text('提示块用同一套 class，标签来自文案。'))],
    },
    {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [p(text('无序列表'))] },
        { type: 'listItem', content: [p(text('第二项'))] },
      ],
    },
    {
      type: 'taskList',
      content: [
        {
          type: 'taskItem',
          attrs: { checked: true },
          content: [p(text('已完成'))],
        },
        {
          type: 'taskItem',
          attrs: { checked: false },
          content: [p(text('未完成'))],
        },
      ],
    },
    p(text('行内公式 '), { type: 'inlineMath', attrs: { latex: 'E=mc^2' } }, text('。')),
    { type: 'blockMath', attrs: { latex: '\\frac{n(n+1)}{2}' } },
    {
      type: 'codeBlock',
      attrs: { language: 'js' },
      content: [text("const message = 'hello umean';\nconsole.log(message);")],
    },
    {
      type: 'codeBlock',
      attrs: { language: 'mermaid' },
      content: [text('graph TD\n    A[开始] --> B{判断}')],
    },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableHeader', content: [p(text('列'))] },
            {
              type: 'tableHeader',
              attrs: { align: 'right' },
              content: [p(text('对齐'))],
            },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [p(text('甲'))] },
            {
              type: 'tableCell',
              attrs: { align: 'right' },
              content: [p(text('右'))],
            },
          ],
        },
      ],
    },
    {
      type: 'image',
      attrs: {
        src: 'data:image/svg+xml,' + encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="80"><rect width="480" height="80" rx="8" fill="#e2e8f0"/><text x="24" y="48" font-family="sans-serif" font-size="18" fill="#334155">图片</text></svg>',
        ),
        alt: '图片',
      },
    },
  ],
};

const article = document.querySelector('#article');
if (article) {
  article.innerHTML = renderDocument(doc);
  void hydrateMermaid(article);
}

const themeButton = document.querySelector('#btn-toggle-theme');
const themeKey = 'umean-theme';

function currentTheme(): 'light' | 'dark' {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function syncThemeButton(): void {
  if (!themeButton) {
    return;
  }
  const theme = currentTheme();
  themeButton.textContent = theme === 'dark' ? '亮色' : '暗色';
}

function applyTheme(theme: 'light' | 'dark'): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(themeKey, theme);
  } catch {
    /* ignore quota / private mode */
  }
  syncThemeButton();
}

syncThemeButton();
themeButton?.addEventListener('click', () => {
  applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
});
