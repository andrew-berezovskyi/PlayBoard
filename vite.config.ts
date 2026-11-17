import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
export default defineConfig({
  root: 'apps/web',
  plugins: [react(), vue()],
  // Prebundle icon and primitive barrels to avoid thousands of module requests
  // in local browsers; production still tree-shakes the individual icon imports.
  optimizeDeps: {
    include: ['lucide-react', '@radix-ui/react-select', '@radix-ui/react-dropdown-menu'],
  },
  server: {
    fs: {
      allow: [resolve('apps/web'), resolve('packages'), resolve('node_modules')],
      deny: ['.env', '.env.*', '**/*.{pem,key,p12,dump}', '**/.git/**', '**/apps/server/**'],
    },
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false },
      '/socket.io': { target: 'http://127.0.0.1:3001', ws: true, changeOrigin: false },
    },
  },
  build: { sourcemap: false, outDir: '../../dist/web', emptyOutDir: true },
});
