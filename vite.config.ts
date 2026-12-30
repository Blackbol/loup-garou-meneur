import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // GitHub Pages sert le site depuis /loup-garou-meneur/
  base: '/loup-garou-meneur/',
  build: {
    target: 'es2020',
    outDir: 'dist',
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Compteur Loup-Garou',
        short_name: 'Compteur LG',
        description:
          'Compteur autonome : blasons distribués en secret, nuit menée tout seul, annonces à voix haute.',
        lang: 'fr',
        start_url: '/loup-garou-meneur/',
        scope: '/loup-garou-meneur/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b0d12',
        theme_color: '#0b0d12',
        icons: [
          { src: '/loup-garou-meneur/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/loup-garou-meneur/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/loup-garou-meneur/icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        navigateFallback: '/loup-garou-meneur/index.html',
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
});