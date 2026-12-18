import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

// vite build --mode gas       the real site: one page for Google Apps Script (talks to google.script.run)
// vite build --mode preview   a one-file demo with sample animals (no Google needed)
// vite                        the demo on your computer while you work on the screens
export default defineConfig(({ mode }) => {
  const oneFile = mode === 'preview' || mode === 'gas';
  const api = mode === 'gas' ? './src/api.gas.js' : './src/demo.js';
  return {
    plugins: [react(), oneFile && viteSingleFile()],
    resolve: { alias: { '@api': here(api), '@fonts': here(mode === 'gas' ? './src/fonts.none.js' : './src/fonts.js') } },
    build: { outDir: { preview: 'preview', gas: 'gas-build' }[mode] || 'dist' },
  };
});
