import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// Hardened Martsa! Production Build Configuration:
// - sourcemap: false ensures browsers NEVER receive readable TypeScript source maps
// - minify enabled for compact, obfuscated production bundles
// - vendor chunk splitting keeps Three.js & Supabase cached separately from app code
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    sourcemap: false,
    minify: true,
    cssMinify: true,
    reportCompressedSize: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three-vendor';
          if (id.includes('node_modules/@supabase')) return 'supabase-vendor';
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/lucide-react')) return 'icons-vendor';
        },
      },
    },
  },
});
