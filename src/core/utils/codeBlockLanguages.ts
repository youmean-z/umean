import type { LanguageFn } from 'highlight.js';
import arduino from 'highlight.js/lib/languages/arduino';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import diff from 'highlight.js/lib/languages/diff';
import go from 'highlight.js/lib/languages/go';
import graphql from 'highlight.js/lib/languages/graphql';
import ini from 'highlight.js/lib/languages/ini';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import kotlin from 'highlight.js/lib/languages/kotlin';
import less from 'highlight.js/lib/languages/less';
import lua from 'highlight.js/lib/languages/lua';
import makefile from 'highlight.js/lib/languages/makefile';
import markdown from 'highlight.js/lib/languages/markdown';
import objectivec from 'highlight.js/lib/languages/objectivec';
import perl from 'highlight.js/lib/languages/perl';
import php from 'highlight.js/lib/languages/php';
import phpTemplate from 'highlight.js/lib/languages/php-template';
import python from 'highlight.js/lib/languages/python';
import pythonRepl from 'highlight.js/lib/languages/python-repl';
import r from 'highlight.js/lib/languages/r';
import ruby from 'highlight.js/lib/languages/ruby';
import rust from 'highlight.js/lib/languages/rust';
import scss from 'highlight.js/lib/languages/scss';
import shell from 'highlight.js/lib/languages/shell';
import sql from 'highlight.js/lib/languages/sql';
import swift from 'highlight.js/lib/languages/swift';
import typescript from 'highlight.js/lib/languages/typescript';
import vbnet from 'highlight.js/lib/languages/vbnet';
import wasm from 'highlight.js/lib/languages/wasm';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';
import { createLowlight } from 'lowlight';

/** 单个代码块语言定义（外部可注入 grammar） */
export interface CodeBlockLanguageDefinition {
  /** 存入 codeBlock.attrs.language 的规范 id */
  id: string;
  /** highlight.js grammar，由调用方 import；库内默认预设也会提供 */
  grammar?: LanguageFn;
  /** 简写/别名，如 js、ts、html */
  aliases?: string[];
  /** 下拉显示名称 */
  label?: string;
  /** 是否启用语法高亮，默认在提供 grammar 时为 true */
  highlight?: boolean;
}

/** 解析后的语言配置 */
export interface ResolvedCodeBlockLanguage {
  id: string;
  label: string;
  aliases: string[];
  highlight: boolean;
}

export interface CodeBlockLanguageConfig {
  languages: ResolvedCodeBlockLanguage[];
  lowlight: ReturnType<typeof createLowlight>;
  aliasToId: ReadonlyMap<string, string>;
  defaultLanguageId: string;
}

/** 宿主设置 UI 用的轻量语言项（无 grammar） */
export interface CodeBlockLanguageChoice {
  id: string;
  label: string;
  aliases: string[];
}

export type CodeBlockLanguageInput =
  | string
  | CodeBlockLanguageDefinition;

type BuiltinPreset = Pick<
  CodeBlockLanguageDefinition,
  'id' | 'aliases' | 'label'
>;

/**
 * 与 lowlight/lib/common 对齐的 grammar 注册表（不含 plaintext；
 * 纯文本继续用 attrs.language = text）。
 */
export const COMMON_CODE_BLOCK_LANGUAGES: CodeBlockLanguageDefinition[] = [
  {
    id: 'arduino',
    grammar: arduino,
    label: 'Arduino',
  },
  {
    id: 'bash',
    grammar: bash,
    aliases: ['sh', 'zsh'],
    label: 'Bash',
  },
  {
    id: 'c',
    grammar: c,
    label: 'C',
  },
  {
    id: 'cpp',
    grammar: cpp,
    aliases: ['c++'],
    label: 'C++',
  },
  {
    id: 'csharp',
    grammar: csharp,
    aliases: ['cs', 'c#'],
    label: 'C#',
  },
  {
    id: 'css',
    grammar: css,
    label: 'CSS',
  },
  {
    id: 'diff',
    grammar: diff,
    aliases: ['patch'],
    label: 'Diff',
  },
  {
    id: 'go',
    grammar: go,
    aliases: ['golang'],
    label: 'Go',
  },
  {
    id: 'graphql',
    grammar: graphql,
    aliases: ['gql'],
    label: 'GraphQL',
  },
  {
    id: 'ini',
    grammar: ini,
    aliases: ['toml'],
    label: 'INI',
  },
  {
    id: 'java',
    grammar: java,
    label: 'Java',
  },
  {
    id: 'javascript',
    grammar: javascript,
    aliases: ['js', 'jsx'],
    label: 'JavaScript',
  },
  {
    id: 'json',
    grammar: json,
    label: 'JSON',
  },
  {
    id: 'kotlin',
    grammar: kotlin,
    aliases: ['kt'],
    label: 'Kotlin',
  },
  {
    id: 'less',
    grammar: less,
    label: 'Less',
  },
  {
    id: 'lua',
    grammar: lua,
    label: 'Lua',
  },
  {
    id: 'makefile',
    grammar: makefile,
    aliases: ['make', 'mk'],
    label: 'Makefile',
  },
  {
    id: 'markdown',
    grammar: markdown,
    aliases: ['md'],
    label: 'Markdown',
  },
  {
    id: 'objectivec',
    grammar: objectivec,
    aliases: ['objc'],
    label: 'Objective-C',
  },
  {
    id: 'perl',
    grammar: perl,
    aliases: ['pl'],
    label: 'Perl',
  },
  {
    id: 'php',
    grammar: php,
    label: 'PHP',
  },
  {
    id: 'php-template',
    grammar: phpTemplate,
    label: 'PHP Template',
  },
  {
    id: 'python',
    grammar: python,
    aliases: ['py'],
    label: 'Python',
  },
  {
    id: 'python-repl',
    grammar: pythonRepl,
    aliases: ['pycon'],
    label: 'Python REPL',
  },
  {
    id: 'r',
    grammar: r,
    label: 'R',
  },
  {
    id: 'ruby',
    grammar: ruby,
    aliases: ['rb'],
    label: 'Ruby',
  },
  {
    id: 'rust',
    grammar: rust,
    aliases: ['rs'],
    label: 'Rust',
  },
  {
    id: 'scss',
    grammar: scss,
    label: 'SCSS',
  },
  {
    id: 'shell',
    grammar: shell,
    aliases: ['console'],
    label: 'Shell Session',
  },
  {
    id: 'sql',
    grammar: sql,
    label: 'SQL',
  },
  {
    id: 'swift',
    grammar: swift,
    label: 'Swift',
  },
  {
    id: 'typescript',
    grammar: typescript,
    aliases: ['ts', 'tsx'],
    label: 'TypeScript',
  },
  {
    id: 'vbnet',
    grammar: vbnet,
    aliases: ['vb'],
    label: 'VB.NET',
  },
  {
    id: 'wasm',
    grammar: wasm,
    label: 'WebAssembly',
  },
  {
    id: 'xml',
    grammar: xml,
    aliases: ['html', 'xhtml', 'rss', 'atom', 'svg'],
    label: 'HTML',
  },
  {
    id: 'yaml',
    grammar: yaml,
    aliases: ['yml'],
    label: 'YAML',
  },
];

/** 供宿主设置 UI：common 语言 id / label / aliases（无 grammar） */
export const COMMON_CODE_BLOCK_LANGUAGE_IDS: CodeBlockLanguageChoice[] =
  COMMON_CODE_BLOCK_LANGUAGES.map((item) => ({
    id: item.id,
    label: item.label ?? item.id,
    aliases: item.aliases ?? [],
  }));

const COMMON_BY_ID = new Map(
  COMMON_CODE_BLOCK_LANGUAGES.map((item) => [item.id, item]),
);

const BUILTIN_LANGUAGE_PRESETS: Record<string, BuiltinPreset> = (() => {
  const presets: Record<string, BuiltinPreset> = {};

  for (const item of COMMON_CODE_BLOCK_LANGUAGES) {
    const meta: BuiltinPreset = {
      id: item.id,
      aliases: item.aliases,
      label: item.label,
    };
    presets[item.id.toLowerCase()] = meta;
    for (const alias of item.aliases ?? []) {
      presets[alias.toLowerCase()] = meta;
    }
  }

  return presets;
})();

/** 未传配置时的默认语言（js / ts / html / css / markdown） */
export const DEFAULT_CODE_BLOCK_LANGUAGES: CodeBlockLanguageDefinition[] = [
  COMMON_BY_ID.get('javascript')!,
  COMMON_BY_ID.get('typescript')!,
  COMMON_BY_ID.get('xml')!,
  COMMON_BY_ID.get('css')!,
  COMMON_BY_ID.get('markdown')!,
];

const FALLBACK_LABELS: Record<string, string> = Object.fromEntries(
  COMMON_CODE_BLOCK_LANGUAGES.map((item) => [
    item.id,
    item.label ?? item.id,
  ]),
);

function formatFallbackLabel(id: string): string {
  return (
    FALLBACK_LABELS[id] ??
    id.charAt(0).toUpperCase() + id.slice(1)
  );
}

function mergeWithBuiltinRegistry(
  definition: CodeBlockLanguageDefinition,
): CodeBlockLanguageDefinition {
  const builtin = COMMON_BY_ID.get(definition.id);

  if (!builtin) {
    return definition;
  }

  return {
    ...builtin,
    ...definition,
    grammar: definition.grammar ?? builtin.grammar,
    aliases: definition.aliases ?? builtin.aliases,
    label: definition.label ?? builtin.label,
  };
}

function normalizeDefinitionInput(
  input: CodeBlockLanguageInput,
): CodeBlockLanguageDefinition {
  if (typeof input === 'string') {
    const key = input.trim().toLowerCase();
    const preset = BUILTIN_LANGUAGE_PRESETS[key];
    if (preset) {
      return mergeWithBuiltinRegistry({ ...preset });
    }

    return mergeWithBuiltinRegistry({ id: key });
  }

  return mergeWithBuiltinRegistry({
    ...input,
    id: input.id.trim(),
    aliases: input.aliases?.map((alias) => alias.trim()).filter(Boolean),
  });
}

function resolveHighlight(
  definition: CodeBlockLanguageDefinition,
): boolean {
  if (definition.highlight === false) {
    return false;
  }

  return definition.grammar != null;
}

function resolveLabel(definition: CodeBlockLanguageDefinition): string {
  if (definition.label?.trim()) {
    return definition.label.trim();
  }

  const preset = BUILTIN_LANGUAGE_PRESETS[definition.id.toLowerCase()];
  if (preset?.label) {
    return preset.label;
  }

  return formatFallbackLabel(definition.id);
}

/**
 * 将外部配置解析为下拉列表、别名映射与 lowlight 实例。
 * `null` / `undefined` → 默认 5 种；`[]` → 不注册任何高亮语言。
 */
export function resolveCodeBlockLanguageConfig(
  input?: CodeBlockLanguageInput[] | null,
): CodeBlockLanguageConfig {
  const source = input == null ? DEFAULT_CODE_BLOCK_LANGUAGES : input;
  const definitions = source.map(normalizeDefinitionInput);
  const languages: ResolvedCodeBlockLanguage[] = [];
  const aliasToId = new Map<string, string>();
  const grammars: Record<string, LanguageFn> = {};
  const aliasGroups: Record<string, string[]> = {};
  const seenIds = new Set<string>();

  for (const definition of definitions) {
    const id = definition.id;
    if (!id || id === 'text' || seenIds.has(id)) {
      continue;
    }

    seenIds.add(id);

    const aliases = new Set<string>();
    for (const alias of definition.aliases ?? []) {
      const normalizedAlias = alias.toLowerCase();
      if (normalizedAlias && normalizedAlias !== id) {
        aliases.add(normalizedAlias);
        aliasToId.set(normalizedAlias, id);
      }
    }

    const highlight = resolveHighlight(definition);
    if (highlight && definition.grammar) {
      grammars[id] = definition.grammar;
    }

    if (aliases.size > 0) {
      aliasGroups[id] = [...aliases];
    }

    aliasToId.set(id, id);

    languages.push({
      id,
      label: resolveLabel(definition),
      aliases: [...aliases],
      highlight,
    });
  }

  const lowlight = createLowlight(
    Object.keys(grammars).length > 0 ? grammars : undefined,
  );

  for (const [id, aliases] of Object.entries(aliasGroups)) {
    if (aliases.length > 0) {
      lowlight.registerAlias({ [id]: aliases });
    }
  }

  return {
    languages,
    lowlight,
    aliasToId,
    defaultLanguageId: languages[0]?.id ?? 'javascript',
  };
}

/** 将别名或 id 规范化为存储用的语言 id */
export function resolveCodeBlockLanguageId(
  config: Pick<CodeBlockLanguageConfig, 'aliasToId'>,
  language: string | null | undefined,
): string {
  const normalized = language?.trim().toLowerCase() || 'text';
  if (normalized === 'text') {
    return 'text';
  }

  return config.aliasToId.get(normalized) ?? normalized;
}

/** 查找已配置语言；未配置时返回 undefined */
export function findResolvedCodeBlockLanguage(
  languages: ResolvedCodeBlockLanguage[],
  language: string | null | undefined,
): ResolvedCodeBlockLanguage | undefined {
  const id = language?.trim();
  if (!id) {
    return undefined;
  }

  return languages.find((item) => item.id === id);
}
