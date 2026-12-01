// Builds the game as an installable web app (PWA) for iPhone and Android, without Base44 login.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import path from 'node:path';
import tailwind from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const repo = path.resolve(import.meta.dirname, '..');
export default defineConfig({
  root: path.join(repo, 'pwa/web'),
  base: './',
  plugins: [react()],
  resolve: { alias: { '@': path.join(repo, 'src') } },
  css: { postcss: { plugins: [tailwind({ config: path.join(repo, 'tailwind.config.js') }), autoprefixer()] } },
  build: {
    outDir: process.env.PWA_OUT || path.join(repo, 'pwa/dist'),
    emptyOutDir: true,
    modulePreload: false,
    chunkSizeWarningLimit: 8000,
    // fixed file names: sw.js precaches them by name
    rollupOptions: { output: { entryFileNames: 'assets/main.js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } },
  },
});
