import katex from 'katex';

import { resolveMessages } from '../core/i18n';
import {
  COMMON_CODE_BLOCK_LANGUAGES,
  resolveCodeBlockLanguageConfig,
  resolveCodeBlockLanguageId,
  type CodeBlockLanguageConfig,
} from '../core/utils/codeBlockLanguages';

/**
 * 只读 HTML。
 * 不挂编辑器：按节点拼出 `rich.css` 认识的标签，公式用 KaTeX，代码用内置语法表。
 * Mermaid 只输出源码面板。要画图时在浏览器里调用 `hydrateMermaid`。
 */

export interface DocumentMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface DocumentJSON {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocumentJSON[];
  marks?: DocumentMark[];
  text?: string;
}

export interface RenderDocumentOptions {
  /** 提示块 `data-callout-label`。默认简体中文。 */
  locale?: 'zh-CN' | 'en';
}

const CALLOUT_TYPES = ['info', 'tip', 'warning', 'danger'] as const;
type CalloutType = (typeof CALLOUT_TYPES)[number];

const ALIGN = new Set(['left', 'center', 'right', 'justify']);

let languages: CodeBlockLanguageConfig | undefined;

function codeLanguages(): CodeBlockLanguageConfig {
  if (!languages) {
    languages = resolveCodeBlockLanguageConfig(
      COMMON_CODE_BLOCK_LANGUAGES.map((item) => item.id),
    );
  }
  return languages;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function attrString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function safeUrl(value: unknown, allowDataImage: boolean): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:')
  ) {
    if (allowDataImage && lower.startsWith('data:image/')) {
      return trimmed;
    }
    return null;
  }
  if (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('tel:')
  ) {
    return trimmed;
  }
  if (
    trimmed.startsWith('#') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//'))
  ) {
    return trimmed;
  }
  return null;
}

function renderChildren(
  node: DocumentJSON,
  messages: ReturnType<typeof resolveMessages>,
): string {
  return (node.content ?? []).map((child) => renderNode(child, messages)).join('');
}

function plainText(node: DocumentJSON): string {
  if (typeof node.text === 'string') {
    return node.text;
  }
  if (node.type === 'hardBreak') {
    return '\n';
  }
  return (node.content ?? []).map(plainText).join('');
}

function renderMarks(marks: DocumentMark[] | undefined, inner: string): string {
  if (!marks?.length) {
    return inner;
  }
  let html = inner;
  for (let i = marks.length - 1; i >= 0; i -= 1) {
    const mark = marks[i];
    if (mark) {
      html = wrapMark(mark, html);
    }
  }
  return html;
}

function wrapMark(mark: DocumentMark, inner: string): string {
  switch (mark.type) {
    case 'bold':
      return `<strong>${inner}</strong>`;
    case 'italic':
      return `<em>${inner}</em>`;
    case 'strike':
      return `<s>${inner}</s>`;
    case 'code':
      return `<code>${inner}</code>`;
    case 'underline':
      return `<u>${inner}</u>`;
    case 'highlight':
      return `<mark class="umean-highlight">${inner}</mark>`;
    case 'link':
      return wrapLink(mark.attrs, inner);
    default:
      return inner;
  }
}

function wrapLink(attrs: Record<string, unknown> | undefined, inner: string): string {
  const href = safeUrl(attrs?.href, false);
  if (!href) {
    return inner;
  }
  const target = attrString(attrs?.target) || '_blank';
  const rel = attrString(attrs?.rel) || 'noopener noreferrer';
  const className = attrString(attrs?.class) || 'umean-link';
  return `<a href="${escapeHtml(href)}" target="${escapeHtml(target)}" rel="${escapeHtml(rel)}" class="${escapeHtml(className)}">${inner}</a>`;
}

function headingLevel(value: unknown): number {
  const level = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(level) || level < 1 || level > 6) {
    return 1;
  }
  return level;
}

function calloutType(value: unknown): CalloutType {
  return CALLOUT_TYPES.includes(value as CalloutType)
    ? (value as CalloutType)
    : 'info';
}

function calloutLabel(
  type: CalloutType,
  messages: ReturnType<typeof resolveMessages>,
): string {
  switch (type) {
    case 'tip':
      return messages.calloutTip;
    case 'warning':
      return messages.calloutWarning;
    case 'danger':
      return messages.calloutDanger;
    default:
      return messages.calloutInfo;
  }
}

function spanCount(value: unknown): number | null {
  const count = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(count) || count < 2) {
    return null;
  }
  return count;
}

function cellAttrs(attrs: Record<string, unknown> | undefined): string {
  const parts: string[] = [];
  const colspan = spanCount(attrs?.colspan);
  const rowspan = spanCount(attrs?.rowspan);
  const align = attrString(attrs?.align);
  if (colspan) {
    parts.push(`colspan="${colspan}"`);
  }
  if (rowspan) {
    parts.push(`rowspan="${rowspan}"`);
  }
  if (ALIGN.has(align)) {
    parts.push(`style="text-align: ${align}"`);
  }
  return parts.length ? ` ${parts.join(' ')}` : '';
}

function checkedValue(value: unknown): boolean {
  return value === true || value === 'true';
}

interface HastNode {
  type: string;
  value?: string;
  properties?: { className?: string[] };
  children?: HastNode[];
}

function hastToHtml(nodes: HastNode[]): string {
  return nodes.map(renderHast).join('');
}

function renderHast(node: HastNode): string {
  if (node.type === 'text' || node.value != null) {
    return escapeHtml(node.value ?? '');
  }
  const classes = (node.properties?.className ?? []).filter((name) =>
    /^[A-Za-z0-9_-]+$/.test(name),
  );
  const inner = hastToHtml(node.children ?? []);
  if (!classes.length) {
    return inner;
  }
  return `<span class="${classes.join(' ')}">${inner}</span>`;
}

function languageId(value: unknown): string {
  const id = resolveCodeBlockLanguageId(codeLanguages(), attrString(value) || null);
  return /^[a-z0-9_+-]+$/.test(id) ? id : 'text';
}

function highlightCode(language: string, source: string): string {
  const { lowlight } = codeLanguages();
  if (language === 'text' || !lowlight.registered(language)) {
    return escapeHtml(source);
  }
  try {
    const tree = lowlight.highlight(language, source) as HastNode;
    return hastToHtml(tree.children ?? []);
  } catch {
    return escapeHtml(source);
  }
}

function renderCodeBlock(node: DocumentJSON): string {
  const language = languageId(node.attrs?.language);
  const source = plainText(node);
  if (language === 'mermaid') {
    return `<div class="mermaid-nodeview mermaid-nodeview--code"><pre class="mermaid-source"><code class="language-mermaid">${escapeHtml(source)}</code></pre><div class="mermaid-preview"></div></div>`;
  }
  const code = highlightCode(language, source);
  const className =
    language === 'text' ? '' : ` class="language-${escapeHtml(language)}"`;
  return `<div class="code-block-nodeview"><pre class="code-block-source"><code${className}>${code}</code></pre></div>`;
}

function renderMath(latex: string, display: boolean): string {
  if (!latex) {
    return '';
  }
  return katex.renderToString(latex, {
    throwOnError: false,
    displayMode: display,
  });
}

function renderNode(
  node: DocumentJSON,
  messages: ReturnType<typeof resolveMessages>,
): string {
  if (node.type === 'text' || (node.text != null && node.type == null)) {
    return renderMarks(node.marks, escapeHtml(node.text ?? ''));
  }

  switch (node.type) {
    case 'doc':
      return renderChildren(node, messages);
    case 'paragraph':
      return `<p>${renderChildren(node, messages)}</p>`;
    case 'heading': {
      const level = headingLevel(node.attrs?.level);
      return `<h${level}>${renderChildren(node, messages)}</h${level}>`;
    }
    case 'blockquote':
      return `<blockquote>${renderChildren(node, messages)}</blockquote>`;
    case 'bulletList':
      return `<ul>${renderChildren(node, messages)}</ul>`;
    case 'orderedList': {
      const start = spanCount(node.attrs?.start);
      const startAttr = start ? ` start="${start}"` : '';
      return `<ol${startAttr}>${renderChildren(node, messages)}</ol>`;
    }
    case 'listItem':
      return `<li>${renderChildren(node, messages)}</li>`;
    case 'taskList':
      return `<ul data-type="taskList">${renderChildren(node, messages)}</ul>`;
    case 'taskItem': {
      const checked = checkedValue(node.attrs?.checked);
      const input = checked
        ? '<input type="checkbox" checked="checked" disabled>'
        : '<input type="checkbox" disabled>';
      return `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}"><label>${input}<span></span></label><div>${renderChildren(node, messages)}</div></li>`;
    }
    case 'callout': {
      const type = calloutType(node.attrs?.type);
      const label = escapeHtml(calloutLabel(type, messages));
      return `<aside class="umean-callout umean-callout--${type}" data-callout-type="${type}" data-callout-label="${label}">${renderChildren(node, messages)}</aside>`;
    }
    case 'codeBlock':
      return renderCodeBlock(node);
    case 'horizontalRule':
      return '<hr>';
    case 'hardBreak':
      return '<br>';
    case 'image': {
      const src = safeUrl(node.attrs?.src, true);
      if (!src) {
        return '';
      }
      const alt = escapeHtml(attrString(node.attrs?.alt));
      const title = attrString(node.attrs?.title);
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      return `<img src="${escapeHtml(src)}" alt="${alt}"${titleAttr}>`;
    }
    case 'table':
      return `<table><tbody>${renderChildren(node, messages)}</tbody></table>`;
    case 'tableRow':
      return `<tr>${renderChildren(node, messages)}</tr>`;
    case 'tableHeader':
      return `<th${cellAttrs(node.attrs)}>${renderChildren(node, messages)}</th>`;
    case 'tableCell':
      return `<td${cellAttrs(node.attrs)}>${renderChildren(node, messages)}</td>`;
    case 'inlineMath': {
      const latex = attrString(node.attrs?.latex);
      return `<span data-type="inline-math" data-latex="${escapeHtml(latex)}">${renderMath(latex, false)}</span>`;
    }
    case 'blockMath': {
      const latex = attrString(node.attrs?.latex);
      return `<div class="block-math-nodeview block-math-nodeview--preview"><div class="block-math-preview">${renderMath(latex, true)}</div></div>`;
    }
    default:
      return renderChildren(node, messages);
  }
}

/** 把一篇编辑器 JSON 渲染成只读 HTML，外层带上 `rich.css` 需要的容器。 */
export function renderDocument(
  doc: DocumentJSON | null | undefined,
  options: RenderDocumentOptions = {},
): string {
  if (!doc || typeof doc !== 'object') {
    return '';
  }
  const messages = resolveMessages(options.locale);
  const inner = renderNode(doc, messages);
  return `<div class="umean-editor"><div class="ProseMirror" contenteditable="false">${inner}</div></div>`;
}
