// 卡片插件必须打成「单个 HTML」：宿主用 sandbox iframe 只加载一个入口文件
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    assetsInlineLimit: 100000000,
    rollupOptions: { input: 'index.html' },
  },
});
