import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const basePath = process.env.ATSIFY_BASE || '/';

const ACCEPTED_FILE_MAP: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
  'application/x-ipynb+json': ['.ipynb'],
  'application/json': ['.json', '.ipynb'],
  'application/zip': ['.zip'],
  'text/html': ['.html', '.htm'],
  'text/markdown': ['.md'],
  'text/plain': ['.txt', '.yaml', '.yml'],
  'text/csv': ['.csv'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'image/svg+xml': ['.svg'],
  'image/bmp': ['.bmp'],
  'image/tiff': ['.tiff', '.tif'],
  'image/gif': ['.gif'],
};

const SHARE_ACCEPT_LIST = [
  'application/pdf',
  'image/*',
  'text/*',
  'application/json',
  'application/zip',
  '.pdf',
  '.docx',
  '.xlsx',
  '.pptx',
  '.ipynb',
  '.html',
  '.htm',
  '.md',
  '.txt',
  '.csv',
  '.json',
  '.yaml',
  '.yml',
  '.zip',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.bmp',
  '.tiff',
];

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Atsify',
        short_name: 'Atsify',
        description: 'Tanda tangan digital dan konversi berkas langsung di perangkat Anda.',
        start_url: basePath,
        scope: basePath,
        theme_color: '#D94F2A',
        background_color: '#FBF7F0',
        display: 'standalone',
        icons: [
          {
            src: `${basePath}brand/icon-192.png`,
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: `${basePath}brand/icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: `${basePath}brand/maskable-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'E-Sign Dokumen',
            short_name: 'E-Sign',
            description: 'Buka dan tandatangani dokumen',
            url: `${basePath}?mode=esign`,
            icons: [{ src: `${basePath}brand/icon-192.png`, sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Convert File',
            short_name: 'Convert',
            description: 'Deteksi dan konversi format berkas',
            url: `${basePath}?mode=convert`,
            icons: [{ src: `${basePath}brand/icon-192.png`, sizes: '192x192', type: 'image/png' }],
          },
        ],
        file_handlers: [
          {
            action: `${basePath}?mode=open`,
            name: 'Buka dengan Atsify',
            accept: ACCEPTED_FILE_MAP,
            launch_type: 'single-client',
          },
          {
            action: `${basePath}?mode=esign`,
            name: 'Atsify — E-Sign',
            accept: ACCEPTED_FILE_MAP,
            launch_type: 'single-client',
          },
          {
            action: `${basePath}?mode=convert`,
            name: 'Atsify — Convert File',
            accept: ACCEPTED_FILE_MAP,
            launch_type: 'single-client',
          },
        ] as unknown as Array<{ action: string; accept: Record<string, string[]> }>,
        share_target: {
          action: `${basePath}?share-target=1`,
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
            files: [
              {
                name: 'files',
                accept: SHARE_ACCEPT_LIST,
              },
            ],
          },
        },
      },
      workbox: {
        importScripts: ['sw-share-target.js'],
        globPatterns: ['**/*.{js,css,html,wasm,svg,png,jpg,ico,woff2,mjs}'],
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
      },
    }),
  ],
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    exclude: ['pdfjs-dist'],
  },
});
