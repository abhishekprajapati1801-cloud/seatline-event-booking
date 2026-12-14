import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiPort = process.env.PORT ?? env.PORT ?? '3000';
  return {
    root: fileURLToPath(new URL('web/', import.meta.url)),
    base: mode === 'demo' ? './' : '/',
    plugins: [react(), tailwindcss()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: { '/api': 'http://127.0.0.1:' + apiPort },
    },
    build: {
      target: 'es2022',
      outDir: fileURLToPath(new URL(mode === 'demo' ? 'dist-demo/' : 'dist/', import.meta.url)),
      emptyOutDir: true,
    },
  };
});
