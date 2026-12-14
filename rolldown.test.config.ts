import { defineConfig } from 'rolldown';

export default defineConfig({
  input: {
    main: 'test/main.ts',
    render: 'test/render.ts',
  },
  output: {
    dir: 'test/dist',
    format: 'esm',
    entryFileNames: '[name].js',
  },
});
