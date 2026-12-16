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
      css: true,
      projects: [
        {
          // Tests qui lisent le disque (tokens, sources, ESLint) : `new URL(..., import.meta.url)`
          // doit rester l'URL Node (jsdom la remplace par une URL http).
          extends: true,
          test: {
            name: 'node',
            environment: 'node',
            include: [
              'src/theme/**/*.test.{ts,tsx}',
              'src/i18n/**/*.test.{ts,tsx}',
              'src/dev/**/*.test.{ts,tsx}',
            ],
          },
        },
        {
          extends: true,
          test: {
            name: 'jsdom',
            environment: 'jsdom',
            setupFiles: ['./src/test/setup.ts'],
            include: ['src/**/*.test.{ts,tsx}'],
            exclude: ['src/theme/**', 'src/i18n/**', 'src/dev/**'],
          },
        },
      ],
    },
  };
});
