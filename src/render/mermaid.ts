/**
 * 浏览器里把只读 HTML 中的 Mermaid 源码画成 SVG。
 * `renderDocument` 不加载 mermaid；这个函数第一次调用时才动态引入。
 */

let ready: Promise<typeof import('mermaid')['default']> | undefined;

function loadMermaid(): Promise<typeof import('mermaid')['default']> {
  if (!ready) {
    ready = import('mermaid').then(({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false,
        theme: 'dark',
        suppressErrorRendering: true,
      });
      return mermaid;
    });
  }
  return ready;
}

/** 找到 `.mermaid-nodeview`，画出流程图后切到预览。失败时仍显示源码。 */
export async function hydrateMermaid(root: ParentNode): Promise<void> {
  const blocks = [...root.querySelectorAll('.mermaid-nodeview')];
  if (!blocks.length) {
    return;
  }

  const mermaid = await loadMermaid();

  for (const block of blocks) {
    if (!(block instanceof HTMLElement)) {
      continue;
    }
    const source = block.querySelector('code')?.textContent ?? '';
    const preview = block.querySelector('.mermaid-preview');
    if (!preview || !source.trim()) {
      continue;
    }

    try {
      const id = `mermaid-${Math.random().toString(36).slice(2, 8)}`;
      const { svg } = await mermaid.render(id, source);
      preview.innerHTML = svg;
      block.classList.remove('mermaid-nodeview--code');
      block.classList.add('mermaid-nodeview--preview');
    } catch {
      block.classList.add('mermaid-nodeview--code');
      block.classList.remove('mermaid-nodeview--preview');
    }
  }
}
