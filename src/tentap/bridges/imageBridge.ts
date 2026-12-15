import { BridgeExtension } from '@10play/tentap-editor';
import type { Editor } from '@tiptap/core';
import Image from '@tiptap/extension-image';

import { insertImageWithCaret } from '../../core/utils/insertImageWithCaret';

export enum ImageEditorActionType {
  SetImage = 'set-image',
}

type ImageBridgeMessage = {
  type: ImageEditorActionType.SetImage;
  payload: string;
};

const imageBridgeCSS = `
  img {
    display: block;
    width: 100%;
    max-width: 100%;
    aspect-ratio: 16 / 9;
    object-fit: cover;
    object-position: center;
    background-color: var(--umean-image-bg, #e2e8f0);
    background-image: var(--umean-image-icon, url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3.5' y='5' width='17' height='14' rx='2'/%3E%3Ccircle cx='9' cy='10' r='1.25'/%3E%3Cpath d='M20.5 16.2 16 11.8a1.2 1.2 0 0 0-1.7 0L7.5 18.5'/%3E%3C/svg%3E"));
    background-repeat: no-repeat;
    background-position: center;
    background-size: 2.75rem 2.75rem;
  }

  img.ProseMirror-selectednode {
    outline: 3px solid #68cef8;
  }
`;

/**
 * 替换 TenTap ImageBridge：插图后补空段落，光标落在图下，方便继续输入。
 */
export const ImageBridge = new BridgeExtension({
  forceName: 'imageBridge',
  tiptapExtension: Image.configure({
    allowBase64: true,
  }),
  onBridgeMessage: (editor: Editor, message: ImageBridgeMessage) => {
    if (message.type === ImageEditorActionType.SetImage) {
      insertImageWithCaret(editor, message.payload);
    }

    return false;
  },
  extendEditorInstance: (
    sendBridgeMessage: (message: ImageBridgeMessage) => void,
  ) => ({
    setImage: (src: string) =>
      sendBridgeMessage({
        type: ImageEditorActionType.SetImage,
        payload: src,
      }),
  }),
  extendEditorState: (editor: Editor) => ({
    isImageActive: editor.isActive('image'),
  }),
  extendCSS: imageBridgeCSS,
});
