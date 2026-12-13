import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'rolldown';

const root = fileURLToPath(new URL('.', import.meta.url));
const srcDir = join(root, 'src');

function collectTsEntries(dir: string): Record<string, string> {
  const entries: Record<string, string> = {};

  function walk(current: string) {
    for (const name of readdirSync(current)) {
      const fullPath = join(current, name);
      if (statSync(fullPath).isDirectory()) {
        walk(fullPath);
      } else if (
        (name.endsWith('.ts') || name.endsWith('.tsx')) &&
        !name.endsWith('.test.ts') &&
        !name.endsWith('.test.tsx')
      ) {
        // RN toolbar 以源码形式经 umean/tentap/toolbar 导出，不进 dist
        if (fullPath.includes(`${join('tentap', 'toolbar')}`)) {
          continue;
        }
        const key = relative(srcDir, fullPath)
          .replace(/\\/g, '/')
          .replace(/\.tsx?$/, '');
        entries[key] = fullPath;
      }
    }
  }

  walk(dir);
  return entries;
}

function isExternal(id: string): boolean {
  return !id.startsWith('.') && !id.startsWith('/') && !id.startsWith('\0');
}

export default defineConfig({
  input: collectTsEntries(srcDir),
  external: isExternal,
  output: {
    dir: 'dist',
    format: 'esm',
    entryFileNames: '[name].js',
    preserveModules: true,
    preserveModulesRoot: 'src',
    sourcemap: true,
  },
});
