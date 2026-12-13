import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type KeyboardEvent,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { RichText, useEditorBridge, type EditorBridge } from '@10play/tentap-editor';

import { createTenTapBridges } from '../../src/tentap/createTenTapBridges';
import {
  UmeanTenTapToolbar,
  buildToolbarTheme,
} from '../../src/tentap/toolbar';
import { editorHtml } from '../../tentap/editor-web/build/editorHtml';
import {
  pickLibraryImageAsDataUri,
  takeCameraImageAsDataUri,
} from './pickLibraryImage';

const TOOLBAR_HEIGHT = 44;
const CARET_GAP = 48;

const initialContent = `
  <h1>无标题笔记</h1>
  <p>点这里开始写。键盘上方可以加粗、改标题、拍照或选图；点 + 插入链接、列表、提示块、公式、流程图、分割线、表格和代码块。</p>
`;

type EditorWithScroll = EditorBridge & {
  updateScrollThresholdAndMargin?: (bottom: number) => void;
};

type ImageCapableEditor = EditorBridge & {
  setImage?: (src: string) => void;
};

type KeyboardLiftState = {
  height: number;
  durationMs: number;
};

/** 与 umean-note editorKeyboardScroll 一致 */
function useKeyboardHeight(): KeyboardLiftState {
  const [state, setState] = useState<KeyboardLiftState>({
    height: 0,
    durationMs: 250,
  });

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const show = Keyboard.addListener(showEvent, (event: KeyboardEvent) => {
      setState({
        height: Math.max(0, Math.round(event.endCoordinates.height)),
        durationMs:
          event.duration && event.duration > 0 ? event.duration : 250,
      });
    });
    const hide = Keyboard.addListener(hideEvent, (event: KeyboardEvent) => {
      setState({
        height: 0,
        durationMs:
          event.duration && event.duration > 0 ? event.duration : 250,
      });
    });

    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return state;
}

/** 与 note 相同：iOS 贴键盘顶，Android 窗口已抬则贴底 */
function toolbarBottomOffset(keyboardHeight: number): number {
  if (keyboardHeight <= 0) {
    return 0;
  }
  return Platform.OS === 'ios' ? keyboardHeight : 0;
}

function overlayInset(keyboardHeight: number): number {
  return Platform.OS === 'ios'
    ? keyboardHeight + TOOLBAR_HEIGHT + CARET_GAP
    : TOOLBAR_HEIGHT + CARET_GAP;
}

/** 与 note hardRevealCaretSmooth 相同思路 */
function hardRevealCaretSmooth(
  editor: EditorBridge,
  keyboardHeight: number,
  keyboardUp: boolean,
  durationMs = 250,
) {
  const scrollEditor = editor as EditorWithScroll;
  if (!keyboardUp) {
    scrollEditor.updateScrollThresholdAndMargin?.(0);
    return;
  }

  const gap = overlayInset(keyboardHeight);
  const duration = Math.max(180, Math.min(durationMs, 400));
  scrollEditor.updateScrollThresholdAndMargin?.(gap);

  scrollEditor.webviewRef.current?.injectJavaScript(`
    (function () {
      var gap = ${gap};
      var duration = ${duration};
      var scroller = document.querySelector('#root > div');
      var sel = window.getSelection && window.getSelection();
      if (!scroller || !sel || sel.rangeCount === 0) return;

      function caretBottom(range) {
        var rects = range.getClientRects();
        if (rects && rects.length > 0) {
          var last = rects[rects.length - 1];
          if (last && last.height > 0) return last.bottom;
        }
        var box = range.getBoundingClientRect();
        if (box && box.height > 0) return box.bottom;
        try {
          var marker = document.createElement('span');
          marker.textContent = '\\u200b';
          marker.style.cssText =
            'display:inline-block;width:0;height:1em;padding:0;margin:0;border:0;';
          var clone = range.cloneRange();
          clone.collapse(true);
          clone.insertNode(marker);
          var m = marker.getBoundingClientRect();
          var bottom = m.bottom;
          var parent = marker.parentNode;
          if (parent) {
            parent.removeChild(marker);
            if (parent.normalize) parent.normalize();
          }
          if (bottom > 0) return bottom;
        } catch (e) {}
        return null;
      }

      var bottom = caretBottom(sel.getRangeAt(0));
      if (bottom == null) return;

      var scRect = scroller.getBoundingClientRect();
      var limit = scRect.bottom - gap;
      var delta = bottom - limit;
      if (delta <= 1) return;

      var from = scroller.scrollTop;
      var to = from + delta;

      if (typeof scroller.scrollTo === 'function') {
        try {
          scroller.scrollTo({ top: to, behavior: 'smooth' });
          return;
        } catch (e) {}
      }

      var start = performance.now();
      function easeOutCubic(t) {
        return 1 - Math.pow(1 - t, 3);
      }
      function frame(now) {
        var t = Math.min(1, (now - start) / duration);
        scroller.scrollTop = from + (to - from) * easeOutCubic(t);
        if (t < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    })();
    true;
  `);
}

const DEMO_TOOLBAR_COLORS = {
  panel: '#FFFCF7',
  muted: '#78716C',
  line: '#E7E5E4',
  accent: '#0F766E',
  accentSoft: '#CCFBF1',
};

function EditorScreen() {
  const { height: keyboardHeight, durationMs: keyboardDurationMs } =
    useKeyboardHeight();
  const keyboardUp = keyboardHeight > 0;
  const [imageSheetOpen, setImageSheetOpen] = useState(false);
  const bridgeExtensions = useMemo(
    () => createTenTapBridges({ headingPolicy: { mode: 'document' } }),
    [],
  );
  const toolbarTheme = useMemo(
    () => buildToolbarTheme(DEMO_TOOLBAR_COLORS),
    [],
  );

  const editor = useEditorBridge({
    autofocus: false,
    avoidIosKeyboard: false,
    customSource: editorHtml,
    bridgeExtensions,
    theme: toolbarTheme as never,
    initialContent,
  });

  useEffect(() => {
    if (!keyboardUp) {
      hardRevealCaretSmooth(editor, 0, false);
      return;
    }
    const run = () =>
      hardRevealCaretSmooth(editor, keyboardHeight, true, keyboardDurationMs);
    run();
    const t = setTimeout(run, 120);
    return () => clearTimeout(t);
  }, [editor, keyboardUp, keyboardHeight, keyboardDurationMs]);

  const insertImageSrc = useCallback(
    async (src: string) => {
      const bridge = editor as ImageCapableEditor;
      let sent = false;
      for (let i = 0; i < 20; i += 1) {
        const ready = Boolean(
          editor.webviewRef.current &&
            (editor.getEditorState() as { isReady?: boolean }).isReady,
        );
        if (ready && typeof bridge.setImage === 'function') {
          bridge.setImage(src);
          sent = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      if (!sent && typeof bridge.setImage === 'function') {
        bridge.setImage(src);
      }
      editor.focus();
    },
    [editor],
  );

  const handlePickImageSource = async (source: 'camera' | 'library') => {
    setImageSheetOpen(false);
    const picked =
      source === 'camera'
        ? await takeCameraImageAsDataUri()
        : await pickLibraryImageAsDataUri();
    if (!picked) {
      return;
    }
    await insertImageSrc(picked);
  };

  const toolbarBottom = toolbarBottomOffset(keyboardHeight);

  return (
    <SafeAreaView
      style={styles.safe}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <View style={styles.header}>
        <Text style={styles.title}>笔记</Text>
      </View>
      <View style={styles.editorColumn}>
        <View style={styles.editor}>
          <RichText editor={editor} />
        </View>

        {keyboardUp ? (
          <UmeanTenTapToolbar
            editor={editor}
            colors={DEMO_TOOLBAR_COLORS}
            headingMode="document"
            bottom={toolbarBottom}
            onRequestImage={() => setImageSheetOpen(true)}
          />
        ) : null}
      </View>

      <Modal
        visible={imageSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setImageSheetOpen(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setImageSheetOpen(false)}
        >
          <Pressable
            style={styles.sheet}
            onPress={(event) => event.stopPropagation()}
          >
            <Text style={styles.sheetTitle}>插入图片</Text>
            <Pressable
              style={styles.sheetItem}
              onPress={() => void handlePickImageSource('camera')}
            >
              <Text style={styles.sheetItemText}>拍照</Text>
            </Pressable>
            <Pressable
              style={styles.sheetItem}
              onPress={() => void handlePickImageSource('library')}
            >
              <Text style={styles.sheetItemText}>从相册选择</Text>
            </Pressable>
            <Pressable
              style={styles.sheetItem}
              onPress={() => setImageSheetOpen(false)}
            >
              <Text style={[styles.sheetItemText, styles.sheetCancel]}>
                取消
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <EditorScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#f7f7f5',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd',
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  editorColumn: {
    flex: 1,
    minHeight: 0,
  },
  editor: {
    flex: 1,
    minHeight: 0,
    backgroundColor: '#fff',
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(28, 25, 23, 0.35)',
  },
  sheet: {
    maxHeight: '60%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 24,
    backgroundColor: DEMO_TOOLBAR_COLORS.panel,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: '#1C1917',
  },
  sheetItem: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: DEMO_TOOLBAR_COLORS.line,
  },
  sheetItemText: {
    fontSize: 15,
    color: '#1C1917',
  },
  sheetCancel: {
    color: DEMO_TOOLBAR_COLORS.muted,
  },
});
