import { describe, expect, it, vi } from 'vitest';

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn(async () => ({ svg: '<svg class="flowchart"></svg>' })),
  },
}));

import mermaid from 'mermaid';

import { hydrateMermaid } from './mermaid';

describe('hydrateMermaid', () => {
  it('does not load mermaid when the page has no chart', async () => {
    document.body.innerHTML = '<p>无图</p>';
    await hydrateMermaid(document.body);
    expect(mermaid.initialize).not.toHaveBeenCalled();
  });

  it('draws the chart and switches the panel to preview', async () => {
    document.body.innerHTML =
      '<div class="mermaid-nodeview mermaid-nodeview--code"><pre class="mermaid-source"><code class="language-mermaid">graph TD\nA-->B</code></pre><div class="mermaid-preview"></div></div>';
    await hydrateMermaid(document.body);
    const block = document.querySelector('.mermaid-nodeview');
    expect(block?.classList.contains('mermaid-nodeview--preview')).toBe(true);
    expect(block?.classList.contains('mermaid-nodeview--code')).toBe(false);
    expect(block?.querySelector('.mermaid-preview svg.flowchart')).not.toBeNull();
    expect(mermaid.initialize).toHaveBeenCalledWith({
      startOnLoad: false,
      theme: 'dark',
      suppressErrorRendering: true,
    });
  });
});
