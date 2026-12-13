export type TenTapDocumentTheme = 'light' | 'dark';

const HTML_OPEN = '<html lang="en">';

/** 把主题写进 `<html>`。必须在 WebView 加载前完成，否则表格会先按亮色画出来。 */
export function applyTenTapDocumentTheme(
  html: string,
  theme: TenTapDocumentTheme = 'light',
): string {
  const mode = theme === 'dark' ? 'dark' : 'light';
  const open = `<html lang="en" data-theme="${mode}">`;
  if (html.includes(open)) {
    return html;
  }
  if (!html.includes(HTML_OPEN)) {
    throw new Error('umean editor HTML has no <html lang="en">');
  }
  return html.replace(HTML_OPEN, open);
}
