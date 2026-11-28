import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Vite 构建配置：启用 React 与 Tailwind CSS v4 插件，使用相对路径以适配 GitHub Pages 子路径部署
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
});
