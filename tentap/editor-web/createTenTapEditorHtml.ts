import { editorHtml } from './build/editorHtml';
import {
  applyTenTapDocumentTheme,
  type TenTapDocumentTheme,
} from './applyTenTapDocumentTheme';

export type { TenTapDocumentTheme };

/** 带首帧主题的 WebView 页面。`theme` 省略时为亮色。 */
export function createTenTapEditorHtml(options?: {
  theme?: TenTapDocumentTheme;
}): string {
  return applyTenTapDocumentTheme(editorHtml, options?.theme ?? 'light');
}
