/**
 * @deprecated 已并入 CodeBlockToolbar（与 PC 同构 Web 顶栏）。
 * 保留空壳以免旧 import 立刻炸掉；请改用 CodeBlockToolbar。
 */
import { Extension } from '@tiptap/core';

/** @deprecated 使用 CodeBlockToolbar */
export const tentapMermaidPreviewPluginKey = { key: 'tentapMermaidPreview' };

/** @deprecated 使用 CodeBlockToolbar */
export const TenTapMermaidPreview = Extension.create({
  name: 'tentapMermaidPreview',
});
