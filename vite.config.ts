import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-maskable.svg'],
      manifest: {
        name: 'LocalKit — Offline Utility Suite',
        short_name: 'LocalKit',
        description: '100% private, offline-first workbench for PDFs, files, images, data, and developer utilities.',
        theme_color: '#11141B',
        background_color: '#F8F8F7',
        display: 'standalone',
        start_url: './',
        icons: [
          {
            src: './icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: './icon-maskable.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,mjs,wasm}'],
        globIgnores: ['**/*ffmpeg-core*', '**/ort-wasm*'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /ffmpeg-core/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ffmpeg-core-cache',
              expiration: {
                maxEntries: 6,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            // Speech model (~80 MB) and its runtime, stored on first use of a transcription tool.
            urlPattern: /\/models\/whisper-|\/ort-wasm/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'speech-model-cache',
              expiration: { maxEntries: 12 },
            },
          },
        ],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  resolve: {
    alias: {
      // Speech-to-text runs on the CPU build only; the WebGPU build would ship another 27 MB.
      'onnxruntime-web/webgpu': 'onnxruntime-web/wasm',
    },
  },
  worker: { format: 'es' },
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/core'],
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/pdf-lib')) return 'engine-pdf-lib';
          if (id.includes('node_modules/pdfjs-dist')) return 'engine-pdfjs';
          if (id.includes('node_modules/jszip')) return 'engine-jszip';
          if (id.includes('node_modules/mammoth')) return 'engine-mammoth';
          if (id.includes('node_modules/marked')) return 'engine-marked';
          return undefined;
        },
      },
    },
  },
});
