import { defineConfig } from 'vitest/config';

function resolveBuildVersion(): string {
  const now = new Date();
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

// サブパス配信（GitHub Pages 等）でもそのまま動作するよう相対パスを基準にする
export default defineConfig({
  base: './',
  define: {
    __BUILD_VERSION__: JSON.stringify(resolveBuildVersion()),
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
  },
});
