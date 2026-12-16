import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { buildProxy, resolvePorts } from './src/dev/proxy.ts';

const repoRoot = resolve(import.meta.dirname, '../..');

export default defineConfig(({ mode }) => {
  // `.env` est à la racine du dépôt ; absent en CI/Docker : valeurs par défaut.
  const env = loadEnv(mode, repoRoot, '');
  const { webPort } = resolvePorts(env);
  return {
    plugins: [react(), tailwindcss()],
    server: { port: webPort, strictPort: true, proxy: buildProxy(env) },
    preview: { port: webPort, strictPort: true, proxy: buildProxy(env) },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: true,
      include: ['src/**/*.test.{ts,tsx}'],
    },
  };
});
