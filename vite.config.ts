import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// Hardened Martsa! Production Build Configuration:
// - sourcemap: false ensures browsers NEVER receive readable TypeScript source maps
// - minify enabled for compact, obfuscated production bundles
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    sourcemap: false,
    minify: true,
    cssMinify: true,
    reportCompressedSize: true,
  },
});
