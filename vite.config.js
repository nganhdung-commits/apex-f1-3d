import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname);
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

export default defineConfig({
  root: path.join(rootDir, 'src'),
  base: './',
  publicDir: false,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version || '16.1.1'),
  },
  build: {
    outDir: rootDir,
    emptyOutDir: false,
    assetsDir: 'assets',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'three';
          }
          if (id.includes('node_modules/peerjs')) {
            return 'peerjs';
          }
        },
      },
    },
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      outDir: rootDir,
      manifest: {
        name: 'APEX F1 3D — Multi-Track PBR Sim',
        short_name: 'APEX F1 3D',
        description: '3D Formula 1 WebGL Racing Simulator with Hanoi Street Circuit & Online P2P',
        start_url: './',
        display: 'fullscreen',
        background_color: '#07090e',
        theme_color: '#07090e',
        lang: 'en',
        scope: './',
        orientation: 'landscape',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globDirectory: rootDir,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        globPatterns: [
          'index.html',
          'registerSW.js',
          'models/*.glb',
          'assets/*.{js,css,json}',
          'assets/draco/draco_decoder.wasm',
          'assets/draco/draco_wasm_wrapper.js',
        ],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'apex-html-nav',
              networkTimeoutSeconds: 3,
            },
          },
        ],
      },
    }),
  ],
});
