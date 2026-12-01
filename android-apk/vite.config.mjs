// Builds the game as a standalone web bundle for the Android app (no Base44 login).
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import path from 'node:path';
import tailwind from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const repo = path.resolve(import.meta.dirname, '..');
export default defineConfig({
  root: path.join(repo, 'android-apk/web'),
  base: './',
  plugins: [react()],
  resolve: { alias: { '@': path.join(repo, 'src') } },
  css: { postcss: { plugins: [tailwind({ config: path.join(repo, 'tailwind.config.js') }), autoprefixer()] } },
  build: {
    outDir: process.env.APK_WORK ? path.join(process.env.APK_WORK, 'www') : path.join(repo, 'android-apk/build/www'),
    emptyOutDir: true,
    modulePreload: false,
    assetsInlineLimit: (file) => (/\.(wasm|glb)$/.test(file) ? false : undefined),
    chunkSizeWarningLimit: 8000,
    rollupOptions: { output: { entryFileNames: 'assets/main.js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } },
  },
});
