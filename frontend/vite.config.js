import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifestEstaticoPath = path.resolve(__dirname, 'public/manifest.webmanifest');

function semManifestPlugin() {
  const servirManifest = (req, res, next) => {
    const pathname = String(req.url || '').split('?')[0];
    if (pathname !== '/manifest.webmanifest') {
      return next();
    }
    if (fs.existsSync(manifestEstaticoPath)) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(fs.readFileSync(manifestEstaticoPath, 'utf8'));
      return undefined;
    }
    return next();
  };

  return {
    name: 'sem-manifest-webmanifest',
    configureServer(server) {
      server.middlewares.use(servirManifest);
    },
    configurePreviewServer(server) {
      server.middlewares.use(servirManifest);
    },
  };
}

const proxyConfig = {
  '^/g/[^/]+/manifest\\.webmanifest$': {
    target: 'http://localhost:4000',
    changeOrigin: true,
    configure: (proxy) => {
      proxy.on('proxyReq', (proxyReq) => {
        proxyReq.setHeader('origin', 'http://localhost:5173');
      });
    },
  },
  '/api': {
    target: 'http://localhost:4000',
    changeOrigin: true,
    configure: (proxy) => {
      proxy.on('proxyReq', (proxyReq) => {
        proxyReq.setHeader('origin', 'http://localhost:5173');
      });
    },
  },
  '/socket.io': {
    target: 'http://localhost:4000',
    changeOrigin: true,
    ws: true,
    configure: (proxy) => {
      proxy.on('proxyReq', (proxyReq) => {
        proxyReq.setHeader('origin', 'http://localhost:5173');
      });
      proxy.on('proxyReqWs', (proxyReq) => {
        proxyReq.setHeader('origin', 'http://localhost:5173');
      });
    },
  },
};

export default defineConfig({
  plugins: [
    semManifestPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'prompt',
      devOptions: {
        enabled: true,
        type: 'module',
      },
      manifest: {
        id: '/',
        name: 'SEM · Tu proceso, con propósito',
        short_name: 'SEM',
        description: 'Plataforma biomecánica inteligente y gestión operativa para entrenamiento.',
        lang: 'es',
        start_url: '/login',
        scope: '/',
        display: 'standalone',
        theme_color: '#F2F1ED',
        background_color: '#F2F1ED',
        icons: [
          {
            src: '/icons/sem-icon-192.png?v=20261216-3',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/sem-icon-maskable-192.png?v=20261216-3',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/sem-icon-512.png?v=20261216-3',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/sem-icon-maskable-512.png?v=20261216-3',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        globIgnores: ['**/manifest.webmanifest'],
      },
    }),
  ],
  build: {
    sourcemap: false,
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: true,
    proxy: proxyConfig,
  },
  preview: {
    port: 4173,
    host: true,
    allowedHosts: true,
    proxy: proxyConfig,
  },
});
