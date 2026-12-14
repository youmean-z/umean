import { describe, it, expect } from 'vitest';
import javascript from 'highlight.js/lib/languages/javascript';
import python from 'highlight.js/lib/languages/python';

import {
  COMMON_CODE_BLOCK_LANGUAGE_IDS,
  COMMON_CODE_BLOCK_LANGUAGES,
  DEFAULT_CODE_BLOCK_LANGUAGES,
  resolveCodeBlockLanguageConfig,
  resolveCodeBlockLanguageId,
} from './codeBlockLanguages';

describe('resolveCodeBlockLanguageConfig', () => {
  it('uses default languages when input is nullish', () => {
    const config = resolveCodeBlockLanguageConfig();

    expect(config.languages.map((item) => item.id)).toEqual([
      'javascript',
      'typescript',
      'xml',
      'css',
      'markdown',
    ]);
    expect(config.defaultLanguageId).toBe('javascript');
    expect(config.lowlight.listLanguages()).toContain('javascript');
    expect(config.lowlight.listLanguages()).not.toContain('python');
  });

  it('treats empty array as no highlight languages', () => {
    const config = resolveCodeBlockLanguageConfig([]);

    expect(config.languages).toEqual([]);
    expect(config.lowlight.listLanguages()).toEqual([]);
    expect(config.defaultLanguageId).toBe('javascript');
  });

  it('matches DEFAULT_CODE_BLOCK_LANGUAGES preset length', () => {
    expect(DEFAULT_CODE_BLOCK_LANGUAGES).toHaveLength(5);
  });

  it('exposes common language catalog without plaintext', () => {
    expect(COMMON_CODE_BLOCK_LANGUAGES.length).toBeGreaterThan(30);
    expect(COMMON_CODE_BLOCK_LANGUAGE_IDS).toHaveLength(
      COMMON_CODE_BLOCK_LANGUAGES.length,
    );
    expect(
      COMMON_CODE_BLOCK_LANGUAGES.some((item) => item.id === 'plaintext'),
    ).toBe(false);
    expect(
      COMMON_CODE_BLOCK_LANGUAGE_IDS.find((item) => item.id === 'python'),
    ).toMatchObject({ id: 'python', label: 'Python' });
  });

  it('resolves shorthand strings', () => {
    const config = resolveCodeBlockLanguageConfig(['js', 'ts', 'html']);

    expect(config.languages.map((item) => item.id)).toEqual([
      'javascript',
      'typescript',
      'xml',
    ]);
    expect(config.languages.find((item) => item.id === 'xml')?.label).toBe(
      'HTML',
    );
  });

  it('resolves common string ids with builtin grammar', () => {
    const config = resolveCodeBlockLanguageConfig(['python', 'go', 'py']);

    expect(config.languages.map((item) => item.id)).toEqual([
      'python',
      'go',
    ]);
    expect(config.languages[0]?.highlight).toBe(true);
    expect(config.lowlight.listLanguages()).toEqual(
      expect.arrayContaining(['python', 'go']),
    );
    expect(resolveCodeBlockLanguageId(config, 'py')).toBe('python');
    expect(resolveCodeBlockLanguageId(config, 'golang')).toBe('go');
  });

  it('registers custom grammars and aliases', () => {
    const config = resolveCodeBlockLanguageConfig([
      {
        id: 'python',
        grammar: python,
        aliases: ['py'],
        label: 'Python',
      },
    ]);

    expect(config.languages).toEqual([
      {
        id: 'python',
        label: 'Python',
        aliases: ['py'],
        highlight: true,
      },
    ]);
    expect(config.lowlight.listLanguages()).toEqual(['python']);
    expect(resolveCodeBlockLanguageId(config, 'py')).toBe('python');
  });

  it('supports highlight: false without registering grammar', () => {
    const config = resolveCodeBlockLanguageConfig([
      {
        id: 'markdown',
        grammar: javascript,
        highlight: false,
        label: 'Markdown',
      },
    ]);

    expect(config.languages[0]?.highlight).toBe(false);
    expect(config.lowlight.listLanguages()).toEqual([]);
  });

  it('merges external grammar injection with metadata', () => {
    const config = resolveCodeBlockLanguageConfig([
      {
        id: 'javascript',
        grammar: javascript,
        aliases: ['js'],
        label: 'JS',
      },
    ]);

    expect(config.languages[0]).toMatchObject({
      id: 'javascript',
      label: 'JS',
      aliases: ['js'],
      highlight: true,
    });
    expect(config.lowlight.listLanguages()).toEqual(['javascript']);
  });
});
